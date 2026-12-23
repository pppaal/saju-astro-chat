import { describe, expect, it } from 'vitest'
import {
  closingFor,
  costOf,
  initialTable,
  isWaiting,
  nextSeat,
  notQuiteFor,
  replyKey,
  tableReducer,
  type RefundState,
  type TableEvent,
  type TableState,
} from '@/lib/tarot/table/machine'
import { fromResume, RESUME_TTL_MS, toResume } from '@/lib/tarot/table/resume'
import { parseTableRequest, toTableBody, typedText } from '@/lib/tarot/table/request'
import type { AskAnswer } from '@/lib/tarot/table/types'
import { DRAWN, QUESTION, READING } from '../../../fixtures/tarotTable'

const go = (events: readonly TableEvent[], from: TableState = initialTable) =>
  events.reduce(tableReducer, from)

const TOLD: AskAnswer = { kind: 'option', askId: 'stayOrGo.lean', optionId: 'go' }
const ASK: TableEvent = { type: 'ASK', question: QUESTION, uiLang: 'en' }
const PLACED: TableEvent[] = [
  ASK,
  { type: 'TELL', answer: TOLD },
  { type: 'CHOOSE', place: 4 },
  { type: 'CHOOSE_REST', places: [4, 9, 60] },
]
const DEALT: TableEvent[] = [
  ...PLACED,
  { type: 'PLACED', signedIn: true },
  { type: 'DEALT', cards: DRAWN, drawKey: 'key' },
]
const card = (index: number): TableEvent => ({
  type: 'STREAM',
  event: { type: 'card', index, card: READING.cards[index] },
})
const DONE: TableEvent = { type: 'STREAM', event: { type: 'done', reading: READING } }
const TURN: TableEvent = { type: 'TURN', turnId: 'turn-1' }
const NEXT: TableEvent = { type: 'NEXT' }
const ANSWERED: TableEvent[] = [...DEALT, TURN, DONE, NEXT, TURN, NEXT, TURN, NEXT]

describe('the whole way through', () => {
  it('goes from the question to a kept page', () => {
    let s = go([ASK])
    expect(s.step).toBe('askBack')
    expect(s.askBack?.id).toBe('stayOrGo.lean')
    s = go([{ type: 'TELL', answer: TOLD }], s)
    expect(s.step).toBe('mix')
    s = go(PLACED)
    expect(s).toMatchObject({ step: 'choose', picks: [4, 9, 60] })
    s = go(DEALT)
    expect(s).toMatchObject({ step: 'turn', turned: 0, drawKey: 'key', turnId: null })
    s = go([TURN], s)
    expect(s).toMatchObject({ step: 'read', at: 0, turned: 1, turnId: 'turn-1' })
    expect(isWaiting(s)).toBe(true)
    s = go([card(0)], s)
    expect(isWaiting(s)).toBe(false)
    s = go([{ type: 'CHECK', said: 'yes' }, NEXT, { type: 'TURN', turnId: 'other' }], s)
    expect(s).toMatchObject({ step: 'read', at: 1, turned: 2, turnId: 'turn-1' })
    s = go([card(1), NEXT, TURN, DONE, NEXT], s)
    expect(s.step).toBe('answer')
    s = go([{ type: 'READING_ID', readingId: 'tr_1' }, { type: 'KEEP' }], s)
    expect(s).toMatchObject({ step: 'keep', kept: null, readingId: 'tr_1' })
    s = go([{ type: 'STAMP', on: '2027-01-06', line: ' I had one  real talk ' }], s)
    expect(s.kept).toEqual({ on: '2027-01-06', line: 'I had one real talk' })
    // 한 번 찍은 도장은 다시 찍히지 않는다.
    expect(go([{ type: 'STAMP', on: null, line: '' }], s)).toBe(s)
    expect(go([{ type: 'START_OVER' }], s)).toBe(initialTable)
  })

  it('asks for sign-in before any card is drawn, and keeps the places', () => {
    const s = go([...PLACED, { type: 'PLACED', signedIn: false }])
    expect(s).toMatchObject({ step: 'signIn', picks: [4, 9, 60], drawn: null })
    expect(go([{ type: 'SIGNED_IN' }], s).step).toBe('deal')
  })

  it('asks which comes first when there are two questions', () => {
    const s = go([{ ...ASK, question: 'Will he text me? Should I quit my job?' }])
    expect(s.step).toBe('split')
    const second = go([{ type: 'FIRST_ONE', index: 1, uiLang: 'en' }], s)
    expect(second).toMatchObject({ step: 'askBack', question: 'Should I quit my job?' })
  })

  it('reads in the language the question was typed in', () => {
    expect(go([{ ...ASK, question: '이 회사 계속 다닐까요?' }]).readerLang).toBe('ko')
    expect(go([ASK]).readerLang).toBe('en')
  })
})

describe('swapping a placed card', () => {
  const placed = go(PLACED)
  const swapping = go([{ type: 'SWAP', index: 1 }], placed)

  it('puts the new card on the same place and leaves the others alone', () => {
    expect(nextSeat(placed)).toBeNull()
    expect(nextSeat(swapping)).toBe(1)
    const s = go([{ type: 'CHOOSE', place: 33 }], swapping)
    expect(s).toMatchObject({ picks: [4, 33, 60], swap: null })
    expect(nextSeat(s)).toBeNull()
  })

  it('works before all of them are down, and then goes on with the next place', () => {
    const one = go(PLACED.slice(0, 3))
    expect(nextSeat(one)).toBe(1)
    const s = go(
      [
        { type: 'SWAP', index: 0 },
        { type: 'CHOOSE', place: 5 },
      ],
      one
    )
    expect(s).toMatchObject({ picks: [5], swap: null })
    expect(nextSeat(s)).toBe(1)
  })

  it('can be called off, and "Choose for me" changes only that one', () => {
    expect(go([{ type: 'SWAP', index: null }], swapping)).toMatchObject({ picks: placed.picks })
    const s = go([{ type: 'CHOOSE_REST', places: [4, 9, 12, 13] }], swapping)
    expect(s.picks[0]).toBe(4)
    expect(s.picks[2]).toBe(60)
    expect(s.picks).toHaveLength(3)
    expect(new Set(s.picks).size).toBe(3)
  })

  it('does nothing with an empty place, or with a card that is already down', () => {
    const one = go(PLACED.slice(0, 3))
    expect(tableReducer(one, { type: 'SWAP', index: 2 })).toBe(one)
    expect(tableReducer(swapping, { type: 'CHOOSE', place: 4 })).toBe(swapping)
  })
})

describe('taps that must do nothing', () => {
  const same = (s: TableState, e: TableEvent) => expect(tableReducer(s, e)).toBe(s)

  it('ignores a second tap and anything out of order', () => {
    same(initialTable, TURN)
    same(initialTable, { ...ASK, question: '  a ' })
    same(go(DEALT), { type: 'DEALT', cards: DRAWN, drawKey: 'again' })
    same(go([...DEALT, TURN]), TURN)
    same(go([...DEALT, TURN]), NEXT) // 글이 아직 없다
    same(go([...DEALT, TURN]), { type: 'CHECK', said: 'no' })
    same(go([...PLACED]), { type: 'CHOOSE', place: 11 })
    same(go([ASK, { type: 'TELL', answer: TOLD }, { type: 'CHOOSE', place: 4 }]), {
      type: 'CHOOSE',
      place: 4,
    })
    same(go([ASK]), { type: 'TELL', answer: { ...TOLD, askId: 'open.today' } })
    same(go(ANSWERED), DONE)
  })

  it('never goes back to choosing once the cards are on the table', () => {
    same(go(DEALT), { type: 'BACK' })
    same(go([...DEALT, TURN]), { type: 'BACK' })
  })

  it('takes only as many cards as the server says there are places', () => {
    same(go([...PLACED, { type: 'PLACED', signedIn: true }]), {
      type: 'DEALT',
      cards: DRAWN.slice(0, 2),
      drawKey: 'key',
    })
  })
})

describe('how many cards', () => {
  it('changes the seats, clears the places and shows today’s price', () => {
    const s = go([{ type: 'COUNT', count: 5 }], go(PLACED))
    expect(s).toMatchObject({ step: 'mix', count: 5, picks: [] })
    expect(s.seats).toHaveLength(5)
    expect([1, 3, 5, 7].map(costOf)).toEqual([1, 1, 2, 2])
  })
})

describe('Sounds like me / Not quite', () => {
  it('picks the closing lines without asking anyone', () => {
    const read = [...DEALT, TURN, DONE] as const
    const no = go([...read, { type: 'CHECK', said: 'no' }])
    expect(closingFor(no)).toBe(READING.answer.ifNot)
    expect(notQuiteFor(no)).toBe(READING.cards[0].notQuite)
    const quiet = go([...read])
    expect(closingFor(quiet)).toBe(READING.answer.ifYes)
    expect(notQuiteFor(quiet)).toBe('')
  })

  it('only applies to the first card', () => {
    const later = go([...DEALT, TURN, DONE, NEXT, TURN, { type: 'LOOK_AT', card: 0 }])
    expect(later).toMatchObject({ at: 0, turned: 2 })
    expect(tableReducer(later, { type: 'CHECK', said: 'no' })).toBe(later)
  })
})

describe('when the reading breaks', () => {
  const failed = go([
    ...DEALT,
    TURN,
    card(0),
    { type: 'READING_FAILED', refund: 'back', problem: 'error' },
  ])

  it('keeps the cards on the table and lets them try again with the same draw', () => {
    expect(failed).toMatchObject({ step: 'read', drawKey: 'key', turned: 1 })
    expect(failed.reading).toMatchObject({ status: 'failed', refund: 'back' })
    const again = go([{ type: 'TRY_AGAIN', turnId: 'turn-2' }], failed)
    expect(again).toMatchObject({ turnId: 'turn-2', drawKey: 'key' })
    expect(again.reading.status).toBe('asked')
    // 늦게 온 옛 실패는 다시 시작한 리딩을 덮지 않는다 — 화면은 요청마다 따로 듣는다.
    expect(go([card(0), DONE], again).reading.status).toBe('done')
  })

  it('does not take stand-in text for a reading, and says nothing about credits until it knows', () => {
    const standIn: TableEvent = {
      type: 'STREAM',
      event: { type: 'done', reading: { ...READING, degraded: true } },
    }
    const s = go([...DEALT, TURN, standIn])
    expect(s.reading).toMatchObject({ status: 'failed', refund: 'checking', answer: null })
    const told = go([{ type: 'READING_FAILED', refund: 'back', problem: 'error' }], s)
    expect(told.reading.refund).toBe('back')
  })

  it('stays at the deal when credits run out, before anything is used', () => {
    const s = go([
      ...PLACED,
      { type: 'PLACED', signedIn: true },
      { type: 'DEAL_FAILED', problem: 'credits' },
    ])
    expect(s).toMatchObject({ step: 'deal', dealProblem: 'credits', turned: 0 })
    expect(go([{ type: 'DEAL_AGAIN' }], s).dealProblem).toBeNull()
  })
})

describe('answering the reader', () => {
  const answered = go(ANSWERED)
  const REPLY: TableEvent = { type: 'REPLY', text: 'The people' }

  it('sends one at a time', () => {
    const s = go([REPLY], answered)
    expect(s.replies).toHaveLength(1)
    expect(tableReducer(s, REPLY)).toBe(s)
    const done = go([{ type: 'REPLY_DONE', answer: 'Start there.' }], s)
    expect(done.replies[0]).toMatchObject({ status: 'done', answer: 'Start there.' })
  })

  const failed = (lost: boolean): TableEvent => ({
    type: 'REPLY_FAILED',
    refund: lost ? 'checking' : 'back',
    problem: 'error',
    lost,
  })

  it('replaces a failed one instead of piling up', () => {
    const s = go([REPLY, failed(false), REPLY], answered)
    expect(s.replies.map((r) => r.status)).toEqual(['sending'])
  })

  it('names a request so that the same lost words never cost twice', () => {
    const first = go([REPLY], answered)
    // 답을 아예 못 받았다: 같은 말은 같은 이름으로, 다른 말은 새 이름으로.
    const lost = go([failed(true)], first)
    expect(replyKey(go([REPLY], lost))).toBe(replyKey(first))
    expect(replyKey(go([{ type: 'REPLY', text: 'Not much' }], lost))).not.toBe(replyKey(first))
    // 서버가 실패라고 답했다(환불도 이름 하나에 한 번이다): 같은 말이라도 새 이름으로.
    const refunded = go([failed(false), REPLY], first)
    expect(replyKey(refunded)).not.toBe(replyKey(first))
    // 다음 말은 또 다른 이름.
    const second = go([{ type: 'REPLY_DONE', answer: 'Start there.' }, REPLY], first)
    expect(replyKey(second)).not.toBe(replyKey(first))
  })
})

describe('people first', () => {
  const hurt = 'I want to kill myself'

  it('puts the cards down wherever it is typed, and can come back', () => {
    const start = go([{ ...ASK, question: hurt }])
    expect(start).toMatchObject({ step: 'care', careFrom: 'ask', question: '' })
    expect(go([{ type: 'BACK' }], start).step).toBe('ask')
    expect(go([{ ...ASK, question: '죽고 싶어요' }])).toMatchObject({
      step: 'care',
      readerLang: 'ko',
    })
    const own = go([ASK, { type: 'TELL', answer: { kind: 'own', askId: TOLD.askId, text: hurt } }])
    expect(own).toMatchObject({ step: 'care', told: null })
    const reply = go([...ANSWERED, { type: 'REPLY', text: hurt }])
    expect(reply).toMatchObject({ step: 'care', replies: [] })
    const stamp = go([...ANSWERED, { type: 'KEEP' }, { type: 'STAMP', on: null, line: hurt }])
    expect(stamp).toMatchObject({ step: 'care', careFrom: 'keep', kept: null })
  })
})

describe('coming back to the tab', () => {
  const now = 1_800_000_000_000
  const back = (s: TableState, later = 1000) => fromResume(toResume(s, now), now + later)

  it('keeps question, answer and places through sign-in', () => {
    const s = go([...PLACED, { type: 'PLACED', signedIn: false }])
    expect(back(s)).toMatchObject({
      step: 'signIn',
      question: QUESTION,
      told: TOLD,
      picks: [4, 9, 60],
      drawn: null,
    })
  })

  it('goes back to the open card and asks for the same reading again', () => {
    const s = go([...DEALT, TURN, DONE, { type: 'CHECK', said: 'no' }, NEXT, TURN])
    expect(back(s)).toMatchObject({
      step: 'read',
      turned: 2,
      at: 1,
      turnId: 'turn-1',
      drawKey: 'key',
      check: 'no',
    })
    expect(back(s)?.reading.status).toBe('asked')
    expect(back(go(DEALT))).toMatchObject({ step: 'turn', turned: 0 })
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
    const raw = JSON.parse(toResume(go(ANSWERED), now) as string)
    const read = (over: object) => fromResume(JSON.stringify({ ...raw, ...over }), now + 1)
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
      card(0),
      { type: 'CHECK', said: 'no' },
      { type: 'READING_FAILED', refund, problem: 'error' },
    ]
    for (const refund of ['back', 'notCharged'] as const) {
      const again = back(go(failed(refund)))
      expect(again).toMatchObject({ step: 'turn', turned: 0, turnId: null, drawKey: 'key' })
      expect(again).toMatchObject({ check: null, reading: { status: 'idle' }, drawn: DRAWN })
    }
    // 아직 모르면 이미 낸 리딩일 수 있다 — 같은 이름으로 되찾는다.
    expect(back(go(failed('checking')))).toMatchObject({ step: 'read', turnId: 'turn-1' })
  })

  it('remembers nothing before a card is placed, and nothing when someone needed help', () => {
    expect(toResume(go([ASK]), now)).toBeNull()
    expect(toResume(go([...ANSWERED, { type: 'CARE' }]), now)).toBeNull()
  })

  it('throws away what is old or damaged', () => {
    const s = go(DEALT)
    expect(back(s, RESUME_TTL_MS + 1)).toBeNull()
    expect(back(s, -5)).toBeNull()
    const raw = JSON.parse(toResume(s, now) as string)
    for (const broken of [
      { count: 4 },
      { picks: [99] },
      { drawn: [{ card: {} }] },
      { drawKey: '' },
      { turned: 9 },
      { turned: 1, turnId: null },
      { question: 5 },
      { v: 2 },
    ]) {
      expect(fromResume(JSON.stringify({ ...raw, ...broken }), now)).toBeNull()
    }
    expect(fromResume('{', now)).toBeNull()
    expect(fromResume(null, now)).toBeNull()
  })
})

describe('what the request carries', () => {
  it('sends ids, and only the person’s own words as text', () => {
    expect(toTableBody(TOLD)).toEqual({ v: 1, askId: TOLD.askId, optionId: 'go' })
    expect(toTableBody(null)).toEqual({ v: 1 })
    for (const told of [TOLD, { kind: 'own', askId: TOLD.askId, text: 'hi' }] as AskAnswer[]) {
      expect(parseTableRequest({ table: toTableBody(told) })).toEqual({ told })
    }
  })

  it('is not a table request without the field, and never fails on a strange one', () => {
    for (const body of [null, 'x', {}, { table: true }, { table: { v: 2 } }]) {
      expect(parseTableRequest(body)).toBeNull()
    }
    expect(parseTableRequest({ table: { v: 1, askId: 'x', own: 'hi' } })).toEqual({ told: null })
    const long = parseTableRequest({ table: { v: 1, askId: TOLD.askId, own: 'a'.repeat(999) } })
    expect(long?.told?.kind === 'own' && long.told.text).toHaveLength(200)
    expect(typedText('Q', { kind: 'own', askId: 'a', text: 'mine' })).toBe('Q\nmine')
    expect(typedText('Q', TOLD)).toBe('Q')
  })
})
