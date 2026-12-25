// 새 타로 테이블의 리딩이 끝까지 남는지 — 뽑기 · 리딩 · 저장 · 되묻는 질문의 답이 모두 진짜 요청
// (tableApi)으로 진짜 라우트를 지나고, 그 줄이 오늘의 기록 화면과 공유 링크 화면에서 그대로 열린다.
//
// 대역은 바깥 끝뿐이다: 로그인, DB, 캐시, 크레딧, 모델.

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => {
  const duplicate = () => Object.assign(new Error('duplicate'), { code: 'P2002' })
  const readings = new Map<string, Record<string, unknown>>()
  const keys = new Map<string, { expiresAt: Date }>()
  const cache = new Map<string, unknown>()
  type Row = Record<string, unknown>
  const prisma = {
    tarotReading: {
      findUnique: async ({ where }: { where: { id: string } }) => readings.get(where.id) ?? null,
      create: async ({ data }: { data: Row }) => {
        const id = String(data.id)
        if (readings.has(id)) throw duplicate()
        readings.set(id, { createdAt: new Date(), ...data })
        return readings.get(id)
      },
      update: async ({ where, data }: { where: { id: string }; data: Row }) =>
        Object.assign(readings.get(where.id) as Row, data),
      findMany: async () => [...readings.values()].map((row) => JSON.parse(JSON.stringify(row))),
      count: async () => readings.size,
    },
    requestIdempotencyLog: {
      upsert: async ({ create }: { create: { scopedKey: string; expiresAt: Date } }) =>
        keys.set(create.scopedKey, create),
      findUnique: async ({ where }: { where: { scopedKey: string } }) =>
        keys.get(where.scopedKey) ?? null,
      create: async ({ data }: { data: { scopedKey: string; expiresAt: Date } }) => {
        if (keys.has(data.scopedKey)) throw duplicate()
        keys.set(data.scopedKey, data)
      },
    },
    // followupTurns 에 이어 붙이는 한 문장(appendTarotFollowupTurns).
    $executeRaw: async (_sql: unknown, turns: string, id: string) => {
      const row = readings.get(id) as Row
      row.followupTurns = [...((row.followupTurns as unknown[]) ?? []), ...JSON.parse(turns)]
      return 1
    },
  }
  const turned = { chance: 0 }
  return { readings, keys, cache, prisma, turned, write: vi.fn(), answer: vi.fn(), log: vi.fn() }
})

vi.mock('@/lib/db/prisma', () => ({ prisma: h.prisma }))
vi.mock('@/lib/cache/redis-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: async (key: string) => h.cache.get(key) ?? null,
  cacheSet: async (key: string, value: unknown) => Boolean(h.cache.set(key, value)),
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: 'user-1', email: 'a@example.com' } }),
}))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/credits/withCredits', () => {
  const allowed = async () => ({ allowed: true, userId: 'user-1', chargedAs: 'reading' })
  return {
    checkCreditsOnly: allowed,
    checkAndConsumeCredits: allowed,
    creditErrorResponse: vi.fn(),
  }
})
vi.mock('@/lib/credits/refundOnce', () => ({ refundCreditsOnce: vi.fn() }))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: async () => 'Sam' }))
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: () => true, callClaude: h.answer }))
vi.mock('@/lib/llm/claudeWithContinuation', () => ({ streamClaudeWithContinuation: h.write }))
vi.mock('@/lib/metrics/shareCounts', () => ({ bumpShareCreated: vi.fn() }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/logger', () => {
  const logger = { error: h.log, warn: h.log, info: h.log, debug: h.log }
  return { logger, tarotLogger: logger, createLogger: () => logger }
})

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => React.createElement('img', { src, alt }),
}))
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href }, children),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ language: 'en', locale: 'en' }) }))
vi.mock('@/components/ui/CosmicBackdrop', () => ({ CosmicBackdrop: () => null }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { name: 'Sam' } } }) }))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
// The cards are really mixed; only how they lie is decided here (TURNS), or a wrong word for a
// reversed card shows up in one run out of three.
vi.mock('@/lib/tarot/reversedProbability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tarot/reversedProbability')>()),
  get TAROT_REVERSED_PROBABILITY() {
    return h.turned.chance
  },
}))
vi.mock('@/lib/tarot/readingPicture', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tarot/readingPicture')>()),
  drawReading: async () => new Blob(['picture']),
}))

import { POST as deal } from '@/app/api/tarot/route'
import { POST as read } from '@/app/api/tarot/interpret-stream/route'
import { GET as history, POST as save } from '@/app/api/tarot/save/route'
import { POST as reply } from '@/app/api/tarot/followup/route'
import { POST as share } from '@/app/api/tarot/share/route'
import SharedReadingPage from '@/app/r/[token]/page'
import TarotHistoryClient from '@/app/tarot/history/TarotHistoryClient'
import { ToastProvider } from '@/components/ui/Toast'
import { cardPicture } from '@/lib/tarot/cardPicture'
import { tableApi } from '@/lib/tarot/table/client'
import { seatsFor } from '@/lib/tarot/table/seats'
import type { AskAnswer, DrawnCard, TableReading } from '@/lib/tarot/table/types'
import { chunksOf, QUESTION, READING_JSON, READING_TEXT } from '../../../fixtures/tarotTable'

const SECRET = 'My boss Dana made me cry on Monday'
const OWN: AskAnswer = { kind: 'own', askId: 'stayOrGo.lean', text: SECRET }
const SEATS = ['If you stay', 'If you look', 'What tips it']
const TURNS = [
  { way: 'upright', chance: 0 },
  { way: 'reversed', chance: 1 },
]

type Handler = (req: NextRequest, context: never) => Promise<Response>
const ROUTES: Record<string, Handler> = {
  'POST /api/tarot': deal,
  'POST /api/tarot/interpret-stream': read,
  'POST /api/tarot/save': save,
  'GET /api/tarot/save': history,
  'POST /api/tarot/followup': reply,
  'POST /api/tarot/share': share,
}

/** 화면의 fetch 를 진짜 라우트로 바로 잇는다. */
async function throughRoutes(url: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? 'GET'
  const handler = ROUTES[`${method} ${url.split('?')[0]}`]
  if (!handler) throw new Error(`no route for ${method} ${url}`)
  const { body, headers } = init
  const req = new NextRequest(`http://localhost${url}`, {
    method,
    body: body as string | undefined,
    headers: headers as Record<string, string>,
  })
  return handler(req, undefined as never)
}

beforeEach(() => {
  h.turned.chance = 0
  vi.stubEnv('TAROT_TABLE', 'on')
  vi.stubGlobal('fetch', vi.fn(throughRoutes))
  h.write.mockImplementation(
    async () =>
      new ReadableStream<string>({
        start(controller) {
          for (const piece of chunksOf(READING_TEXT, 100)) controller.enqueue(piece)
          controller.close()
        },
      })
  )
  h.answer.mockResolvedValue({ text: 'Start with the people, then.' })
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  for (const store of [h.readings, h.keys, h.cache]) store.clear()
})

/** 화면이 하는 것과 같은 순서: 뽑고, 읽고, 저장한다. */
async function readAndSave() {
  const drawn = await tableApi.deal({ question: QUESTION, count: 3 })
  if (!drawn.ok) throw new Error('no cards')
  let readingId: string | null = null
  let reading = null as TableReading | null
  const common = { question: QUESTION, count: 3, cards: drawn.cards, uiLang: 'en' } as const
  const result = await tableApi.read(
    { ...common, turnId: 'turn-1', drawKey: drawn.drawKey, told: OWN },
    {
      event: (event) => event.type === 'done' && (reading = event.reading),
      readingId: (id) => (readingId = id),
    }
  )
  expect(result).toEqual({ kind: 'done' })
  if (!reading) throw new Error('no reading')
  const id = await tableApi.save({ ...common, readingId, reading })
  expect(id).toBe(readingId)
  return { ...common, readingId: id, reading }
}

const nameOnPage = ({ card, isReversed }: DrawnCard) =>
  `${card.name}${isReversed ? ' (reversed)' : ''}`

async function openInHistory() {
  render(
    <ToastProvider>
      <TarotHistoryClient locale="en" />
    </ToastProvider>
  )
  fireEvent.click(await screen.findByRole('link', { name: QUESTION }))
  const page = await screen.findByRole('article', { name: QUESTION })
  return { cards: within(page).getAllByRole('listitem').slice(-3), page }
}

describe('a reading from the table, afterwards', () => {
  it('leaves one row, filled in by the save, without the answer that was typed', async () => {
    const { readingId } = await readAndSave()
    expect([...h.readings.keys()]).toEqual([readingId])
    const row = JSON.stringify(h.readings.get(readingId as string))
    expect(row).toContain(READING_JSON.overall.split('\n')[0])
    // 리더에게는 갔지만 어디에도 남지 않는다: 기록 · 캐시 · 로그.
    expect(JSON.stringify(h.write.mock.calls)).toContain(SECRET)
    const left = JSON.stringify([row, [...h.cache], [...h.keys], h.log.mock.calls])
    expect(left).not.toContain(SECRET)
    expect(left).not.toContain('Dana')
  })

  it.each(TURNS)(
    'opens in today’s history, $way: seats, cards, words, answer, question',
    async (turn) => {
      h.turned.chance = turn.chance
      const { cards: drawn } = await readAndSave()
      expect(drawn.every((card) => card.isReversed === (turn.way === 'reversed'))).toBe(true)
      const { cards, page } = await openInHistory()
      expect(cards).toHaveLength(3)
      for (const [i, item] of cards.entries()) {
        expect(item).toHaveTextContent(SEATS[i])
        expect(item).toHaveTextContent(nameOnPage(drawn[i]))
        const words = READING_JSON.cards[i].interpretation.split('\n\n')
        for (const paragraph of words) expect(page).toHaveTextContent(paragraph)
      }
      const { opening, overall, ask } = READING_JSON
      for (const text of [opening, ...overall.split('\n\n'), ask]) {
        expect(page).toHaveTextContent(text)
      }
      expect(page).not.toHaveTextContent(SECRET)
    }
  )

  it('shows the talk that followed under it', async () => {
    const saved = await readAndSave()
    const result = await tableApi.reply(
      {
        ...saved,
        told: OWN,
        seats: seatsFor(QUESTION, 3),
        texts: saved.reading.cards.map((card) => card.interpretation),
        answer: saved.reading.answer,
        before: [],
        said: 'Mostly the people',
      },
      'turn-1:r0'
    )
    expect(result).toEqual({ kind: 'done', answer: 'Start with the people, then.' })
    const { page } = await openInHistory()
    expect(page).toHaveTextContent('Mostly the people')
    expect(page).toHaveTextContent('Start with the people, then.')
    expect(page).not.toHaveTextContent(SECRET)
  })

  it.each(TURNS)(
    'makes a share link that opens, $way: cards and the one line for others',
    async (turn) => {
      h.turned.chance = turn.chance
      // 그림 미리 받기는 언제나 바로 끝난 것으로.
      vi.stubGlobal(
        'Image',
        class {
          onload = () => {}
          set src(_: string) {
            queueMicrotask(() => this.onload())
          }
        }
      )
      const copied = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
      const { cards: drawn } = await readAndSave()
      await openInHistory()
      fireEvent.click(screen.getByRole('button', { name: 'Share' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Share a link' }))
      await waitFor(() => expect(copied).toHaveBeenCalled())
      const token = String(copied.mock.calls[0][0]).split('/r/')[1]

      const params = Promise.resolve({ token })
      const html = renderToStaticMarkup(await SharedReadingPage({ params }))
      expect(html).toContain(READING_JSON.hook)
      for (const { card, isReversed } of drawn) {
        expect(html).toContain(`src="${cardPicture(card.id, 'small', 'ink')?.src}"`)
        expect(html).toContain(card.name.replace(/&/g, '&amp;'))
        if (isReversed) expect(html).toContain('upside down')
      }
      // 여는 말은 그 사람의 사정에 답하는 말이라 남에게 보이지 않는다.
      const own = [READING_JSON.opening, READING_JSON.cards[0].interpretation]
      for (const text of [SECRET, ...own.map((words) => words.slice(0, 30))]) {
        expect(html).not.toContain(text)
      }
    }
  )
})
