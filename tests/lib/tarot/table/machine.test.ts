import { describe, expect, it } from 'vitest'
import {
  costOf,
  initialTable,
  isWaiting,
  nextSeat,
  replyKey,
  tableReducer,
  type RefundState,
  type TableEvent,
  type TableState,
} from '@/lib/tarot/table/machine'
import { parseTableRequest, toTableBody, typedText } from '@/lib/tarot/table/request'
import { parseTableReading } from '@/lib/tarot/table/stream'
import type { AskAnswer, TableReading } from '@/lib/tarot/table/types'
import { DRAWN, OLD_READING_TEXT, OPENING, QUESTION, READING } from '../../../fixtures/tarotTable'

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
  { type: 'DEALT', cards: DRAWN, drawKey: 'key', at: 1000 },
]
const card = (index: number): TableEvent => ({
  type: 'STREAM',
  event: { type: 'card', index, card: READING.cards[index] },
})
const DONE: TableEvent = { type: 'STREAM', event: { type: 'done', reading: READING } }
const TURN: TableEvent = { type: 'TURN', turnId: 'turn-1', at: 2000 }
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
    expect(s).toMatchObject({
      step: 'turn',
      turned: 0,
      drawKey: 'key',
      turnId: null,
      dealtAt: 1000,
    })
    s = go([TURN], s)
    expect(s).toMatchObject({ step: 'read', at: 0, turned: 1, turnId: 'turn-1', askedAt: 2000 })
    expect(isWaiting(s)).toBe(true)
    s = go([card(0)], s)
    expect(isWaiting(s)).toBe(false)
    s = go([NEXT, { type: 'TURN', turnId: 'other', at: 3000 }], s)
    expect(s).toMatchObject({ step: 'read', at: 1, turned: 2, turnId: 'turn-1', askedAt: 2000 })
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

describe('straight to the answer', () => {
  const GO: TableEvent = { type: 'TO_ANSWER' }

  it('opens the cards that are left, and waits there while the reader is writing', () => {
    const early = go([...DEALT, TURN, card(0), GO])
    expect(early).toMatchObject({ step: 'answer', turned: 3, at: 2, turnId: 'turn-1' })
    expect(isWaiting(early)).toBe(true)
    expect(isWaiting(go([DONE], early))).toBe(false)
    expect(go([...DEALT, TURN, DONE, NEXT, GO]).step).toBe('answer')
  })

  it('is no way around the button that shows the cost, or around a reading that failed', () => {
    const before = go(DEALT)
    expect(tableReducer(before, GO)).toBe(before)
    const failed = go([
      ...DEALT,
      TURN,
      { type: 'READING_FAILED', refund: 'back', problem: 'error' },
    ])
    expect(tableReducer(failed, GO)).toBe(failed)
  })
})

describe('the answer that comes before the cards', () => {
  const OPENS: TableEvent = { type: 'STREAM', event: { type: 'opening', text: OPENING } }

  it('stands there while the first card is still being written', () => {
    const s = go([...DEALT, TURN, OPENS])
    expect(s.reading).toMatchObject({ status: 'writing', opening: OPENING })
    expect(isWaiting(s)).toBe(true)
    expect(go([DONE], s).reading.opening).toBe(OPENING)
  })

  it('knows whether it was heard, so that the answer page neither repeats nor loses it', () => {
    const heard = (events: readonly TableEvent[]) => go([...DEALT, TURN, ...events]).openingHeard
    expect(heard([OPENS, DONE])).toBe(false)
    expect(heard([OPENS, card(0), NEXT])).toBe(true)
    expect(heard([DONE, { type: 'TO_ANSWER' }])).toBe(true)
    // 첫 카드의 말이 오기 전에 답으로 갔다.
    expect(heard([OPENS, { type: 'TO_ANSWER' }, DONE])).toBe(false)
    expect(heard([OPENS, { type: 'TO_ANSWER' }, DONE, { type: 'LOOK_AT', card: 0 }, NEXT])).toBe(
      true
    )
    // 끊겨서 새로 받은 리딩은 여는 말도 새것이다.
    expect(
      heard([
        OPENS,
        card(0),
        NEXT,
        TURN,
        { type: 'READING_FAILED', refund: 'back', problem: 'error' },
        { type: 'TRY_AGAIN', turnId: 'turn-2', at: 9000 },
      ])
    ).toBe(false)
  })

  it('leaves a reading without one as it was', () => {
    const reading = parseTableReading(OLD_READING_TEXT, 3) as TableReading
    const s = go([...DEALT, TURN, { type: 'STREAM', event: { type: 'done', reading } }, NEXT])
    expect(s).toMatchObject({ step: 'turn', openingHeard: false, reading: { opening: '' } })
  })
})

describe('taps that must do nothing', () => {
  const same = (s: TableState, e: TableEvent) => expect(tableReducer(s, e)).toBe(s)

  it('ignores a second tap and anything out of order', () => {
    same(initialTable, TURN)
    same(initialTable, { ...ASK, question: '  a ' })
    same(go(DEALT), { type: 'DEALT', cards: DRAWN, drawKey: 'again', at: 1 })
    same(go([...DEALT, TURN]), TURN)
    same(go([...DEALT, TURN]), NEXT) // 글이 아직 없다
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
      at: 1,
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
    const again = go([{ type: 'TRY_AGAIN', turnId: 'turn-2', at: 9000 }], failed)
    expect(again).toMatchObject({ turnId: 'turn-2', drawKey: 'key', askedAt: 9000, dealtAt: 1000 })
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

  const failed = (refund: RefundState): TableEvent => ({
    type: 'REPLY_FAILED',
    refund,
    problem: 'error',
  })

  it('replaces a failed one instead of piling up', () => {
    const s = go([REPLY, failed('back'), REPLY], answered)
    expect(s.replies.map((r) => r.status)).toEqual(['sending'])
  })

  it('names a request so that the same words never cost twice', () => {
    const first = go([REPLY], answered)
    // 크레딧이 쓰였는지 모른다: 같은 말은 몇 번을 보내도 같은 이름으로.
    const unsure = go([failed('checking')], first)
    const again = go([REPLY], unsure)
    expect(replyKey(again)).toBe(replyKey(first))
    expect(replyKey(go([failed('checking'), REPLY], again))).toBe(replyKey(first))
    // 돌려받았다(환불은 이름 하나에 한 번이다): 같은 말이라도 새 이름으로.
    expect(replyKey(go([failed('back'), REPLY], first))).not.toBe(replyKey(first))
    // 서버가 받지 않았다(429·401·402): 남은 표시가 없으니 같은 이름으로 — 앞선 시도가 쓰였더라도 두 번은 아니다.
    expect(replyKey(go([failed('notCharged'), REPLY], first))).toBe(replyKey(first))
    expect(replyKey(go([failed('notCharged'), REPLY], again))).toBe(replyKey(first))
    // 그 사이 다른 말을 보냈다가 돌아와도 같은 이름(서버는 이름에 말과 카드를 섞는다).
    for (const refund of ['checking', 'notCharged', 'back'] as const) {
      const other = go([{ type: 'REPLY', text: 'Not much' }, failed(refund)], unsure)
      expect(replyKey(go([REPLY], other))).toBe(replyKey(first))
    }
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

describe('a reading that is nowhere to be found', () => {
  it('turns the cards face down again and waits for a press, under a new name', () => {
    const asked = go([...DEALT, TURN])
    const covered = go([{ type: 'NOT_FOUND' }], asked)
    expect(covered).toMatchObject({
      step: 'turn',
      covered: true,
      turned: 0,
      at: 0,
      turnId: null,
      askedAt: null,
      drawn: DRAWN,
      drawKey: 'key',
      reading: { status: 'idle' },
    })
    const again = go([{ type: 'TURN', turnId: 'turn-2', at: 5000 }], covered)
    expect(again).toMatchObject({ step: 'read', turnId: 'turn-2', askedAt: 5000, covered: false })
  })

  it('never covers a reading that is there, and stays on the help page', () => {
    const read = go([...DEALT, TURN, DONE])
    expect(tableReducer(read, { type: 'NOT_FOUND' })).toBe(read)
    const help = go([...DEALT, TURN, { type: 'CARE' }, { type: 'NOT_FOUND' }])
    expect(help).toMatchObject({ step: 'care', careFrom: 'turn', turned: 0 })
    expect(go([{ type: 'BACK' }], help).step).toBe('turn')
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
