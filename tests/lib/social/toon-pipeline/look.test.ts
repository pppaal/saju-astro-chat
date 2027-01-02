// The AI's look at the drawn pictures: what it gets, what counts as an answer, and when it says nothing.
import { createHash } from 'crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  callSocialClaudeJson: vi.fn(),
  getSocialBudget: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/llm', async (orig) => ({
  ...(await orig<typeof import('@/lib/social/llm')>()),
  callSocialClaudeJson: m.callSocialClaudeJson,
}))
vi.mock('@/lib/social/spend', async (orig) => ({
  ...(await orig<typeof import('@/lib/social/spend')>()),
  getSocialBudget: m.getSocialBudget,
}))
vi.mock('@/lib/logger', () => ({ logger: m.logger }))
vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)

import sharp from 'sharp'
import { lookReleases } from '@/lib/social/toon/pipeline/config'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import {
  LOOK_INSTRUCTION,
  LOOK_SIZE,
  lookAtToon,
  lookQuestion,
  mayWriteAgain,
  readLook,
} from '@/lib/social/toon/pipeline/look'
import { STARTER } from '@/lib/social/toon/starter'
import { toonPictureCount } from '@/lib/social/toon/stage'
import { TOON_LOOK_FAULTS, type SocialPostDraft } from '@/lib/social/types'
import type { SocialClaudeRequest } from '@/lib/social/llm'

const draftOf = (i: number, on: 'instagram' | 'threads' = 'instagram'): SocialPostDraft =>
  buildToonDraft({
    date: '2027-01-09',
    on,
    series: STARTER[i].series,
    post: STARTER[i].post,
    pictures: toonPictureCount(STARTER[i].post.script),
    source: 'writer',
    now: new Date(0),
  })
const ok = (faults: number[]) =>
  m.callSocialClaudeJson.mockImplementation(
    async (req: SocialClaudeRequest, parse: (raw: unknown) => unknown) => {
      const data = parse({ read: req.images!.map(() => 'x'), faults })
      return data ? { ok: true, data, usd: 0.1, model: 'm', mode: 'full' } : { ok: false }
    }
  )
const deadline = { deadlineMs: Date.now() + 200_000 }

beforeEach(() => {
  m.callSocialClaudeJson.mockReset()
  m.getSocialBudget.mockReset()
  for (const f of Object.values(m.logger)) f.mockReset()
})

describe('readLook', () => {
  it('numbers of the questions become the codes, in the order of the list', () => {
    expect(readLook({ read: ['a', ''], faults: [] }, 2)).toEqual([])
    expect(readLook({ read: ['a', 'b'], faults: [6, 2, 2] }, 2)).toEqual([
      'cut_off',
      'words_differ',
    ])
    expect(readLook({ read: ['a'], faults: [1, 2, 3, 4, 5, 6, 7] }, 1)).toEqual([
      ...TOON_LOOK_FAULTS,
    ])
  })

  it.each([
    ['nothing', null],
    ['a word', 'fine'],
    ['no list of faults', { read: ['a', 'b'] }],
    ['a picture was not read', { read: ['a'], faults: [] }],
    ['a number that is no question', { read: ['a', 'b'], faults: [8] }],
    ['zero', { read: ['a', 'b'], faults: [0] }],
    ['words instead of numbers', { read: ['a', 'b'], faults: ['none'] }],
    ['a yes instead of a list', { read: ['a', 'b'], faults: false }],
  ])('a damaged answer is no answer: %s', (_name, raw) => {
    expect(readLook(raw, 2)).toBeNull()
  })

  it('every fault has its question in the instruction, and no more', () => {
    const asked = [...LOOK_INSTRUCTION.matchAll(/^(\d)\. /gm)].map((x) => Number(x[1]))
    expect(asked).toEqual(TOON_LOOK_FAULTS.map((_, i) => i + 1))
  })
})

describe('lookAtToon', () => {
  it('sends every picture in order and small, and the words in front of no script code', async () => {
    ok([])
    const d = draftOf(0)
    const look = await lookAtToon(d, deadline)
    expect(look).toEqual({ ok: true, faults: [], at: expect.stringMatching(/^\d{4}-.*Z$/) })
    const req = m.callSocialClaudeJson.mock.calls[0][0] as SocialClaudeRequest
    expect(req).toMatchObject({ kind: 'look', deadlineMs: deadline.deadlineMs })
    expect(req.bookAs).toBeUndefined()
    expect(req.images).toHaveLength(d.toon!.pictures)
    for (const i of req.images!) {
      const meta = await sharp(Buffer.from(i.data, 'base64')).metadata()
      expect([meta.format, meta.width, meta.height]).toEqual([
        'jpeg',
        LOOK_SIZE.width,
        LOOK_SIZE.height,
      ])
    }
    expect(new Set(req.images!.map((i) => i.data)).size).toBe(d.toon!.pictures)
    expect(req.userPrompt).toContain(d.variants[0].caption)
  }, 60_000)

  it('faults are kept as codes and the comic is not released', async () => {
    ok([3])
    expect(await lookAtToon(draftOf(1), deadline)).toMatchObject({
      ok: false,
      faults: ['wrong_figure'],
    })
  }, 60_000)

  it.each(['budget', 'disabled', 'refusal', 'error', 'invalid_json', 'truncated', 'unavailable'])(
    'no answer (%s) is no release',
    async (reason) => {
      m.callSocialClaudeJson.mockResolvedValue({ ok: false, reason, usd: 0, mode: 'full' })
      expect(await lookAtToon(draftOf(0), deadline)).toBeNull()
    },
    60_000
  )

  it('three paid answers without sense: this comic is never paid for again, another one is', async () => {
    m.callSocialClaudeJson.mockResolvedValue({
      ok: false,
      reason: 'invalid_json',
      usd: 0.03,
      mode: 'full',
    })
    const [one, other] = [draftOf(0), draftOf(1)]
    for (let i = 0; i < 6; i++) await lookAtToon(one, deadline)
    expect(m.callSocialClaudeJson).toHaveBeenCalledTimes(3)
    // nothing was paid: that is no such answer, and a later run may ask
    m.callSocialClaudeJson.mockResolvedValue({ ok: false, reason: 'error', usd: 0, mode: 'full' })
    for (let i = 0; i < 5; i++) await lookAtToon(other, deadline)
    expect(m.callSocialClaudeJson).toHaveBeenCalledTimes(8)
  }, 60_000)

  it('something breaks: no release, and no word or picture of the comic in the log', async () => {
    m.callSocialClaudeJson.mockRejectedValue(new Error('boom with a secret'))
    const d = draftOf(0)
    expect(await lookAtToon(d, deadline)).toBeNull()
    const said = JSON.stringify(m.logger.error.mock.calls)
    expect(said).not.toContain('secret')
    expect(said).not.toContain(d.toon!.post.script.hook)
    expect(said.length).toBeLessThan(300)
  }, 60_000)

  it('a post that is no comic is never looked at', async () => {
    const { toon: _toon, ...plain } = draftOf(0)
    expect(await lookAtToon(plain, deadline)).toBeNull()
    expect(m.callSocialClaudeJson).not.toHaveBeenCalled()
  })
})

describe('lookQuestion', () => {
  it('has one line for each picture of every starter comic, and its big words', async () => {
    for (let i = 0; i < STARTER.length; i++) {
      const d = draftOf(i)
      const text = (await lookQuestion(d))!
      const lines = [...text.matchAll(/^Picture (\d+): /gm)].map((x) => Number(x[1]))
      expect(lines).toEqual(Array.from({ length: d.toon!.pictures }, (_, n) => n + 1))
      expect(text).toContain(JSON.stringify(d.toon!.post.script.hook))
    }
  })

  it('the Threads post is asked with the text of Threads', async () => {
    const text = (await lookQuestion(draftOf(0, 'threads')))!
    expect(text).toContain(STARTER[0].post.threadsText)
  })
})

describe('the trial', () => {
  it('was made with exactly these words and this size; who changes them tries again (LOOK_PROVEN)', () => {
    const sha = createHash('sha256').update(LOOK_INSTRUCTION).digest('hex')
    const tried =
      sha === '0c15b4f2eed58ca39ac7e59f819941c566719bffdc0c9e92a27024c45711eefe' &&
      LOOK_SIZE.width === 810 &&
      LOOK_SIZE.height === 1012
    expect(lookReleases()).toBe(tried)
  })
})

describe('mayWriteAgain', () => {
  const budget = (used: number, mode = 'full', cap = 15) => ({
    mode,
    byKind: { look: used },
    kindCaps: { look: cap },
  })

  it('only while the rest covers a first look for every comic that is left in the month', async () => {
    // 9 January: 23 days x 3 x 0.12 = 8.28
    const now = new Date('2027-01-09T09:00:00Z')
    m.getSocialBudget.mockResolvedValue(budget(6.7))
    expect(await mayWriteAgain(now)).toBe(true)
    m.getSocialBudget.mockResolvedValue(budget(6.73))
    expect(await mayWriteAgain(now)).toBe(false)
    // the last day needs money for one day only; February has 28 days
    m.getSocialBudget.mockResolvedValue(budget(14.6))
    expect(await mayWriteAgain(new Date('2027-01-31T09:00:00Z'))).toBe(true)
    expect(await mayWriteAgain(new Date('2027-02-27T09:00:00Z'))).toBe(false)
    expect(await mayWriteAgain(new Date('2027-02-28T09:00:00Z'))).toBe(true)
  })

  it('no: money used up, the AI is off, the ledger cannot be read', async () => {
    const now = new Date('2027-01-31T09:00:00Z')
    m.getSocialBudget.mockResolvedValue(budget(15))
    expect(await mayWriteAgain(now)).toBe(false)
    m.getSocialBudget.mockResolvedValue(budget(0, 'off'))
    expect(await mayWriteAgain(now)).toBe(false)
    m.getSocialBudget.mockRejectedValue(new Error('no store'))
    expect(await mayWriteAgain(now)).toBe(false)
  })
})
