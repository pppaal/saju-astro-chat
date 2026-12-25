import { describe, expect, it } from 'vitest'
import {
  initialTable,
  replyKey,
  tableReducer,
  type RefundState,
  type TableEvent,
  type TableState,
} from '@/lib/tarot/table/machine'
import { DEALT_TTL_MS, fromResume, RESUME_TTL_MS, toResume } from '@/lib/tarot/table/resume'
import type { AskAnswer } from '@/lib/tarot/table/types'
import { DRAWN, QUESTION, READING } from '../../../fixtures/tarotTable'

const now = 1_800_000_000_000
const HOUR = 60 * 60 * 1000
const ME = 'user-1'

const go = (events: readonly TableEvent[], from: TableState = initialTable) =>
  events.reduce(tableReducer, from)

const TOLD: AskAnswer = { kind: 'option', askId: 'stayOrGo.lean', optionId: 'go' }
const ASK: TableEvent = { type: 'ASK', question: QUESTION, uiLang: 'en' }
const PLACED: TableEvent[] = [
  ASK,
  { type: 'TELL', answer: TOLD },
  { type: 'CHOOSE_REST', places: [4, 9, 60] },
]
const DEALT: TableEvent[] = [
  ...PLACED,
  { type: 'PLACED', signedIn: true },
  { type: 'DEALT', cards: DRAWN, drawKey: 'key', at: now },
]
const TURN: TableEvent = { type: 'TURN', turnId: 'turn-1', at: now }
const DONE: TableEvent = { type: 'STREAM', event: { type: 'done', reading: READING } }
const NEXT: TableEvent = { type: 'NEXT' }
const ANSWERED: TableEvent[] = [...DEALT, TURN, DONE, NEXT, TURN, NEXT, TURN, NEXT]

const back = (s: TableState, later = 1000, user: string | null = ME) =>
  fromResume(toResume(s, user, now), now + later)?.state
const raw = (s: TableState, user: string | null = ME) => JSON.parse(toResume(s, user, now) ?? '')

describe('coming back before the cards are drawn', () => {
  it('keeps question, answer and places through sign-in', () => {
    const s = go([...PLACED, { type: 'PLACED', signedIn: false }])
    expect(back(s, 1000, null)).toMatchObject({
      step: 'signIn',
      question: QUESTION,
      told: TOLD,
      picks: [4, 9, 60],
      drawn: null,
    })
  })

  it('keeps the question from the first step on', () => {
    expect(back(go([ASK]))).toMatchObject({ step: 'askBack', question: QUESTION, told: null })
    expect(back(go(PLACED.slice(0, 2)))).toMatchObject({ step: 'mix', told: TOLD, picks: [] })
    const two = go([{ ...ASK, question: 'Will he text me? Should I quit my job?' }])
    expect(back(two)).toMatchObject({ step: 'split', split: two.split })
    // 되묻는 질문에서 뒤로 갔다가 아주 떠난 사람도 질문을 다시 적지 않는다.
    const returned = back(go([ASK, { type: 'BACK' }]))
    expect(returned).toMatchObject({ step: 'ask', question: QUESTION, askBack: null })
    expect(toResume(initialTable, ME, now)).toBeNull()
  })

  it('lasts two hours from the last touch', () => {
    expect(back(go(PLACED), RESUME_TTL_MS)).toBeTruthy()
    expect(back(go(PLACED), RESUME_TTL_MS + 1)).toBeUndefined()
  })
})

describe('words not sent yet', () => {
  const typed = go([...ANSWERED, { type: 'DRAFT', text: 'I’d miss the peo' }])

  it('are still in the box after a reload, and nobody else gets them', () => {
    expect(back(typed)).toMatchObject({ step: 'answer', draft: 'I’d miss the peo', replies: [] })
    expect(back(go([{ type: 'LOOK_AT', card: 0 }], typed))?.draft).toBe('I’d miss the peo')
    expect(toResume(typed, null, now)).toBeNull()
  })

  it('are gone once they are sent, or the table is cleared', () => {
    expect(go([{ type: 'REPLY', text: 'I’d miss the people' }], typed).draft).toBeNull()
    expect(go([{ type: 'START_OVER' }], typed).draft).toBeNull()
  })

  it('are read back only as the box could have written them', () => {
    const read = (draft: unknown) =>
      fromResume(JSON.stringify({ ...raw(typed), draft }), now)?.state.draft
    expect(read('ok')).toBe('ok')
    // 다 지운 것도 손님이 한 일이다: 못 보낸 말이 되돌아오지 않는다.
    expect(read('')).toBe('')
    for (const odd of [undefined, 7, 'x'.repeat(5000)]) expect(read(odd)).toBeNull()
  })
})

describe('whose table it is', () => {
  it('is written down with the cards, and cards never belong to nobody', () => {
    expect(fromResume(toResume(go(DEALT), ME, now), now)?.user).toBe(ME)
    expect(fromResume(toResume(go(PLACED), null, now), now)?.user).toBeNull()
    expect(toResume(go(DEALT), null, now)).toBeNull()
    expect(fromResume(JSON.stringify({ ...raw(go(DEALT)), user: null }), now)).toBeNull()
  })

  it('does not read what an older build left, which had no name on it', () => {
    const { user: _user, dealtAt: _dealtAt, ...old } = raw(go(DEALT))
    expect(fromResume(JSON.stringify({ ...old, v: 1 }), now)).toBeNull()
    expect(fromResume(JSON.stringify({ ...old, v: 2 }), now)).toBeNull()
  })
})

describe('coming back to dealt cards', () => {
  it('goes back to the open card and looks for the same reading', () => {
    const s = go([...DEALT, TURN, DONE, NEXT, TURN])
    expect(back(s)).toMatchObject({
      step: 'read',
      turned: 2,
      at: 1,
      turnId: 'turn-1',
      askedAt: now,
      dealtAt: now,
      drawKey: 'key',
    })
    expect(back(s)?.reading.status).toBe('asked')
    expect(back(go(DEALT))).toMatchObject({ step: 'turn', turned: 0 })
  })

  it('ends before the server forgets the draw, however often the page is reloaded', () => {
    // 한 시간 반마다 새로고침한다. 카드를 받은 때는 그대로다.
    let s: TableState | undefined = go([...DEALT, TURN])
    for (let at = now + 1.5 * HOUR; at <= now + 4.5 * HOUR; at += 1.5 * HOUR) {
      s = s && fromResume(toResume(s, ME, at), at)?.state
      expect(s).toMatchObject({ dealtAt: now, turnId: 'turn-1' })
    }
    expect(DEALT_TTL_MS).toBeLessThan(6 * HOUR)
    const late = now + DEALT_TTL_MS + 1
    expect(s && fromResume(toResume(s, ME, late), late)).toBeNull()
  })

  it('comes back to the answer with what was said and the stamp, and never sends anything again', () => {
    const said: TableEvent = { type: 'REPLY', text: 'The people' }
    const talked = go([...ANSWERED, said, { type: 'REPLY_DONE', answer: 'Start there.' }])
    expect(back(talked)).toMatchObject({
      step: 'answer',
      replies: [{ said: 'The people', answer: 'Start there.', status: 'done' }],
    })
    // 답을 기다리다 새로고침: 못 받은 말로 돌아오고, 그대로 다시 보내면 같은 요청이다.
    const waiting = go([{ type: 'REPLY', text: 'My team' }], talked)
    const again = back(waiting) as TableState
    expect(again.replies.at(-1)).toMatchObject({
      said: 'My team',
      status: 'failed',
      problem: 'error',
      refund: 'checking',
      lost: true,
    })
    const resent = go([DONE, { type: 'REPLY', text: 'My team' }], again)
    expect(replyKey(resent)).toBe(replyKey(waiting))

    const stamp: TableEvent = { type: 'STAMP', on: '2027-01-06', line: 'One real talk' }
    expect(back(go([{ type: 'KEEP' }, stamp], talked))).toMatchObject({
      step: 'answer',
      kept: { on: '2027-01-06', line: 'One real talk' },
    })
  })

  it('drops what does not look like a reply or a stamp', () => {
    const read = (over: object) =>
      fromResume(JSON.stringify({ ...raw(go(ANSWERED)), ...over }), now + 1)?.state
    expect(read({ replies: 'x', kept: 7 })).toMatchObject({ replies: [], kept: null })
    const replies = [
      null,
      { said: 5 },
      { said: 'a', status: 'sending' },
      { said: 'b', status: 'done' },
    ]
    expect(read({ replies })?.replies).toEqual([])
    expect(read({ kept: { on: 'soon', line: 3 } })?.kept).toEqual({ on: null, line: '' })
  })

  it('closes the cards again when the credit came back, so that a reload costs nothing', () => {
    const failed = (refund: RefundState): TableEvent[] => [
      ...DEALT,
      TURN,
      { type: 'STREAM', event: { type: 'card', index: 0, card: READING.cards[0] } },
      { type: 'READING_FAILED', refund, problem: 'error' },
    ]
    for (const refund of ['back', 'notCharged'] as const) {
      const again = back(go(failed(refund)))
      expect(again).toMatchObject({ step: 'turn', turned: 0, turnId: null, drawKey: 'key' })
      expect(again).toMatchObject({ reading: { status: 'idle' }, drawn: DRAWN })
    }
    // 아직 모르면 이미 낸 리딩일 수 있다 — 같은 이름으로 되찾아 본다.
    expect(back(go(failed('checking')))).toMatchObject({ step: 'read', turnId: 'turn-1' })
  })
})

describe('coming back to the help page', () => {
  const HURT = 'I want to kill myself'

  it('keeps an open reading behind it', () => {
    const s = back(go([...ANSWERED, { type: 'REPLY', text: HURT }])) as TableState
    expect(s).toMatchObject({
      step: 'care',
      careFrom: 'answer',
      careKind: 'self',
      turnId: 'turn-1',
    })
    expect(go([{ type: 'BACK' }], s)).toMatchObject({ step: 'answer', careKind: null })
    // 적은 말은 남기지 않는다.
    expect(toResume(go([...ANSWERED, { type: 'REPLY', text: HURT }]), ME, now)).not.toContain(HURT)
  })

  it('keeps nothing before the cards, nor when the server stopped at the question', () => {
    expect(toResume(go([{ ...ASK, question: HURT }]), ME, now)).toBeNull()
    const refused: TableEvent = { type: 'READING_FAILED', refund: 'notCharged', problem: 'error' }
    expect(toResume(go([...DEALT, TURN, refused, { type: 'CARE' }]), ME, now)).toBeNull()
  })
})

describe('what is old or damaged', () => {
  it('is thrown away', () => {
    expect(back(go(DEALT), -5)).toBeUndefined()
    for (const broken of [
      { count: 4 },
      { picks: [99] },
      { drawn: [{ card: {} }] },
      { drawKey: '' },
      { turned: 9 },
      { turned: 1, turnId: null },
      { question: 5 },
      { user: 7 },
      { dealtAt: null },
      { v: 1 },
    ]) {
      expect(fromResume(JSON.stringify({ ...raw(go(DEALT)), ...broken }), now)).toBeNull()
    }
    expect(fromResume('{', now)).toBeNull()
    expect(fromResume(null, now)).toBeNull()
  })
})
