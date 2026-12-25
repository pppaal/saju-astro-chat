/**
 * 여는 말, 곧 답은 첫 카드의 말보다 먼저 서 있고, 답 화면은 그 말을 되풀이하지 않는다.
 * 여는 말이 없는 예전 리딩도 그대로 열린다.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReadListener, TableApi } from '@/lib/tarot/table/api'
import { initialTable, type TableState } from '@/lib/tarot/table/machine'
import { RESUME_KEY, toResume } from '@/lib/tarot/table/resume'
import { seatsFor } from '@/lib/tarot/table/seats'
import { createReadingParser, parseTableReading } from '@/lib/tarot/table/stream'
import type { TableReading } from '@/lib/tarot/table/types'
import {
  DRAWN,
  fakeApi,
  OLD_READING_TEXT,
  OPENING,
  QUESTION,
  READING,
  READING_JSON,
  SAID,
  READING_TEXT,
} from '../../../fixtures/tarotTable'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'user-1' } }, status: 'authenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => <p>google panel</p> }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import TarotTable from '@/components/tarot/table/TarotTable'

const [FIRST, SECOND] = READING_JSON.overall.split('\n\n')
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const page = () => document.body.textContent ?? ''
const times = (text: string) => page().split(text).length - 1

function at(over: Partial<TableState>, api: TableApi) {
  const count = over.count ?? 3
  const state: TableState = {
    ...initialTable,
    step: 'turn',
    question: QUESTION,
    count,
    seats: seatsFor(QUESTION, count),
    picks: Array.from({ length: count }, (_, i) => i),
    drawn: DRAWN.slice(0, count),
    drawKey: 'draw-key',
    dealtAt: Date.now(),
    ...over,
  }
  window.sessionStorage.setItem(RESUME_KEY, toResume(state, 'user-1', Date.now()) ?? '')
  return render(<TarotTable api={api} />)
}

/** 이미 답까지 와 있던 사람이 새로고침한 자리. */
const answered = (reading: TableReading, count: 1 | 3 = 3) =>
  at(
    { step: 'answer', turnId: 'turn-1', turned: count, at: count - 1, readingId: 'tr_fake', count },
    fakeApi({ recover: async () => reading })
  )

/** 글이 조금씩 오는 서버. upTo 까지 보내고 멈춘다. */
function slowly() {
  const parser = createReadingParser(3)
  let on: ReadListener
  let sent = 0
  let finish: () => void
  const api = fakeApi({
    read: (_, listener) => {
      on = listener
      on.readingId('tr_fake')
      return new Promise((resolve) => (finish = () => resolve({ kind: 'done' })))
    },
  })
  const upTo = (end: number) =>
    act(async () => {
      for (const event of parser.push(READING_TEXT.slice(sent, end))) on.event(event)
      sent = end
      if (end === READING_TEXT.length) finish()
    })
  return { api, upTo }
}

beforeEach(() => {
  window.sessionStorage.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a reader who answers first', () => {
  it('speaks before the first card’s words are there, and never says it again', async () => {
    const { api, upTo } = slowly()
    at({}, api)
    fireEvent.click(await screen.findByRole('button', { name: /^Turn it for me/ }))
    await upTo(READING_TEXT.indexOf('still careful'))
    expect(page()).toContain('Let me look at this one.')
    expect(page()).not.toContain('Start looking')

    await upTo(READING_TEXT.indexOf('"cards"'))
    expect(page()).toContain(OPENING)
    // 아직 카드를 보는 중이라는 것도 그대로 보인다. 다음 카드로 가는 단추는 없다.
    expect(page()).toContain('Let me look at this one.')
    expect(screen.queryByRole('button', { name: 'And if I look?' })).toBeNull()

    await upTo(READING_TEXT.indexOf('"If you look"'))
    expect(times(OPENING)).toBe(1)
    const opening = screen.getByText(OPENING)
    expect(opening.compareDocumentPosition(screen.getByText(SAID[0]))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )

    await upTo(READING_TEXT.length)
    tap('And if I look?')
    fireEvent.click(await screen.findByRole('button', { name: 'Turn it for me' }))
    expect(await screen.findByText(SAID[1])).toBeTruthy()
    expect(page()).not.toContain(OPENING)
    tap('So what tips it?')
    fireEvent.click(await screen.findByRole('button', { name: 'Turn it for me' }))
    expect(await screen.findByText(SAID[2])).toBeTruthy()
    // 답은 이미 들었으므로 "있을까요 움직일까요?"라고 다시 묻지 않는다.
    tap('So, what do I do now?')

    await screen.findByRole('button', { name: 'Keep this page' })
    expect(page()).not.toContain(OPENING)
    expect(page()).not.toContain(READING_JSON.hook)
    for (const said of [FIRST, SECOND]) expect(times(said)).toBe(1)
    tap('Keep this page')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(OPENING)
  })

  it('says it on the answer page to somebody who comes back there', async () => {
    answered(READING)
    await screen.findByRole('button', { name: 'Keep this page' })
    for (const said of [OPENING, FIRST, SECOND]) expect(times(said)).toBe(1)
    // 카드로 돌아가 첫 카드 앞에서 들었으면 다시 하지 않는다.
    tap('If you stay: Ten of Wands. Hear it again.')
    expect(times(OPENING)).toBe(1)
    tap('Back to the answer')
    await screen.findByRole('button', { name: 'Keep this page' })
    expect(page()).not.toContain(OPENING)
    expect(times(FIRST)).toBe(1)
  })

  it('leaves the keyboard on the page when a single card has nothing but its last part', async () => {
    const one = parseTableReading(
      JSON.stringify({ ...READING_JSON, cards: READING_JSON.cards.slice(0, 1) }),
      1
    ) as TableReading
    answered(one, 1)
    await screen.findByRole('button', { name: 'Keep this page' })
    tap('What tips it: Ten of Wands. Hear it again.')
    tap('Back to the answer')
    await screen.findByRole('button', { name: 'Keep this page' })
    expect(document.querySelector('[data-step="answer"] [data-focus]')?.textContent).toContain(
      FIRST
    )
  })

  it('opens a reading from before there was an opening just as it did', async () => {
    answered(parseTableReading(OLD_READING_TEXT, 3) as TableReading)
    await screen.findByRole('button', { name: 'Keep this page' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('One lantern')
    tap(/^If you stay: Ten of Wands/)
    expect(page()).toContain('He carries all ten.')
    expect(page()).not.toContain('undefined')
  })
})
