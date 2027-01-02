// The look at a whole month: what is read, what the code says out of its verdicts, and what of the AI's answer is let
// through. All numbers are made up.
import { describe, expect, it } from 'vitest'
import {
  MONTH_SYSTEM,
  changesIn,
  checkMonth,
  hasUnread,
  isLate,
  monthFacts,
  monthFromCode,
  monthSeen,
  verdictWords,
  type MonthInput,
} from '@/lib/sales/month'
import type { CardChange, MonthRow, Verdict } from '@/lib/sales/types'
import { possibleMonthOrders } from '@/lib/sales/workOrders'
import { madeUpCounts, madeUpMonth } from './madeUpMonth'
import { madeUpState } from './madeUpState'

const NOW = new Date('2027-04-05T11:10:00Z')
const people = (visitors: number, sales = 0) => madeUpCounts({ site: { visitors, sales } })

const change = (over: Partial<CardChange> = {}): CardChange => ({
  id: 'c1',
  at: '2027-03-10T11:10:00Z',
  place: 'couple',
  from: 'couple_today',
  to: 'couple_ask',
  why: '그때는 온 사람이 41명이었어요.',
  ...over,
})
const verdict = (is: Verdict, because: 'numbers' | 'overlap' | 'nothing_before' = 'numbers') => ({
  at: '2027-03-17T11:10:00Z',
  is,
  because,
  before: { seen: 71, pressed: 3 },
  after: { seen: 73, pressed: 9 },
})

const input = (over: Partial<MonthInput> = {}): MonthInput => {
  const seen = { ...monthSeen('2027-03', people(702)), changes: [], fixed: [] }
  const rows = over.rows ?? [madeUpMonth({ month: '2027-02', counts: people(655, 1) })]
  return {
    seen,
    before: rows[0] ?? null,
    given: [],
    goal: 'goal_calendar',
    allowed: [
      { n: 1, place: 'post_goal', card: 'goal_own' },
      { n: 2, place: 'post_goal', card: 'goal_calendar' },
    ],
    orders: possibleMonthOrders([over.seen ?? seen, ...rows]),
    reason: 'weekly',
    now: NOW,
    ...over,
    rows,
  }
}

const WHY = '만화를 본 사람이 그 이야기와 이어지는 것을 바로 볼 수 있어서 이렇게 데려가요.'
const good = { pick: 1, why: WHY, order: 1, proposal: '' }
const check = (over: object = {}, made = input()) => checkMonth({ ...good, ...over }, made)!

describe('a month', () => {
  it('is whole only when every count ran from its first day on', () => {
    expect(monthSeen('2027-03', people(5)).whole).toBe(true)
    const young = madeUpCounts({ products: { tarot: { got: 'new' } } })
    expect(monthSeen('2027-03', young).whole).toBe(false)
    // Not read is another thing, and it may be read tomorrow.
    const unread = madeUpCounts({ products: { tarot: { got: 'unread' } } })
    expect(monthSeen('2027-03', unread).whole).toBe(true)
    expect([young, unread].map(hasUnread)).toEqual([false, true])
  })

  it('remembers that no button worked for some hours on the first day of 2027', () => {
    const dead = (month: string) => monthSeen(month, people(5)).deadButtons
    expect(['2026-12', '2027-01', '2027-02'].map(dead)).toEqual([true, true, false])
  })

  it.each([
    // First and last moment of the month in New York: 28, 30 and 31 days, both clocks, the turn of the year.
    ['2027-02', '2027-02-01T05:00:00.000Z', '2027-03-01T04:59:59.000Z'],
    ['2027-03', '2027-03-01T05:00:00.000Z', '2027-04-01T03:59:59.000Z'],
    ['2027-04', '2027-04-01T04:00:00.000Z', '2027-05-01T03:59:59.000Z'],
    ['2027-11', '2027-11-01T04:00:00.000Z', '2027-12-01T04:59:59.000Z'],
    ['2027-12', '2027-12-01T05:00:00.000Z', '2028-01-01T04:59:59.000Z'],
    ['2028-02', '2028-02-01T05:00:00.000Z', '2028-03-01T04:59:59.000Z'],
  ])('%s has the changes from its first to its last moment', (month, first, last) => {
    const next = (at: string, ms: number) => new Date(Date.parse(at) + ms).toISOString()
    const state = madeUpState({
      changes: [next(first, -1000), first, last, next(last, 1000)].map((at) =>
        change({ id: at, at })
      ),
    })
    expect(changesIn(month, state).changes.map(({ at }) => at)).toEqual([first, last])
  })

  it('has a change also when it was judged or taken back in it, without the words of that day', () => {
    const state = madeUpState({
      changes: [
        change({ at: '2027-02-20T11:10:00Z', verdict: verdict('more') }),
        change({ id: 'c2', at: '2027-02-21T11:10:00Z', undoneAt: '2027-03-02T11:10:00Z' }),
        change({ id: 'c3', at: '2027-02-22T11:10:00Z' }),
      ],
      fixed: [
        { id: 'f1', at: '2027-03-02T11:10:00Z', what: 'text_stopped' },
        { id: 'f2', at: '2027-02-02T11:10:00Z', what: 'follow_reason' },
      ],
    })
    const { changes, fixed } = changesIn('2027-03', state)
    expect(changes.map(({ at }) => at.slice(0, 10))).toEqual(['2027-02-20', '2027-02-21'])
    expect(JSON.stringify(changes)).not.toMatch(/"(?:id|why)"/)
    expect(fixed).toEqual([{ at: '2027-03-02T11:10:00Z', what: 'text_stopped' }])
  })

  it('waits three days for the AI and for what cannot be read, and not longer', () => {
    const late = (day: string) => isLate(new Date(`${day}T11:10:00Z`))
    expect(['2027-02-01', '2027-02-03', '2027-02-04'].map(late)).toEqual([false, false, true])
    // The first Monday of March is the 1st, of May the 3rd.
    expect(['2027-03-03', '2027-03-04', '2027-05-05', '2027-05-06'].map(late)).toEqual([
      false,
      true,
      false,
      true,
    ])
  })
})

describe('what the code says', () => {
  const words = (changes: MonthRow['changes'], whole = true) => verdictWords({ changes, whole })

  it('comes out of the verdicts alone', () => {
    const { helped, failed, unclear } = words([
      change({ verdict: verdict('more') }),
      change({
        place: 'daily',
        to: 'daily_ask',
        verdict: verdict('fewer'),
        undoneAt: '2027-03-18T11:10:00Z',
      }),
      change({ place: 'year_top', to: 'year_price', verdict: verdict('cannot_tell', 'overlap') }),
      change({ place: 'post_example', to: 'ex_card', verdict: verdict('too_few') }),
      change({ place: 'post_goal', to: 'goal_own' }),
    ])
    expect(helped).toBe('커플 결과 아래, ‘상담 질문 카드 (값을 적음)’: 바꾼 뒤 늘었어요.')
    expect(failed).toContain('오늘의 타로 아래')
    expect(failed).toContain('그래서 되돌렸어요.')
    expect(unclear).toContain('같은 때에 다른 것도 바뀌었어요.')
    expect(unclear).toContain('사람이 너무 적어요.')
    expect(unclear).toContain('아직 지켜보고 있어요.')
    expect(unclear).not.toContain('커플')
  })

  it('without a verdict nothing helped and nothing failed', () => {
    const { helped, failed, unclear } = words([])
    expect(helped).toContain('아직 없어요')
    expect(failed).toContain('없어요')
    expect(unclear).toBe('따로 더 지켜볼 것은 없어요.')
    expect(words([], false).unclear).toContain('첫날부터 센 달이 아니라서')
  })

  it('a change that the owner took back is no open question', () => {
    expect(words([change({ undoneAt: '2027-03-11T11:10:00Z' })]).unclear).not.toContain('커플')
  })
})

describe('the facts of a month', () => {
  it('two months stand side by side only when both are whole', () => {
    const both = monthFacts(input())
    expect(both).toContain('## 상품마다, 2027년 3월')
    expect(both).toContain('## 상품마다, 2027년 2월')
    const young = madeUpMonth({ month: '2027-02', whole: false, counts: people(655, 1) })
    const alone = monthFacts(input({ rows: [young] }))
    expect(alone).toContain('그 전 달: 2027년 2월. 첫날부터 센 달이 아니에요.')
    expect(alone).not.toContain('## 상품마다, 2027년 2월')
    expect(monthFacts(input({ rows: [], before: null }))).toContain('세어 둔 것이 없어요')
  })

  it('tell the changes with their verdicts, the orders and where the posts lead', () => {
    const state = madeUpState({ changes: [change({ verdict: verdict('fewer') })] })
    const seen = { ...monthSeen('2027-03', people(702)), ...changesIn('2027-03', state) }
    const facts = monthFacts(
      input({
        seen,
        given: [
          { at: '2027-03-08T11:10:00Z', id: 'door' },
          { at: '2027-04-04T11:10:00Z', id: 'visitors' },
        ],
      })
    )
    expect(facts).toContain('2027-03-10 커플 결과 아래')
    expect(facts).toContain('판정: 줄었어요.')
    expect(facts).toContain('- 2027-03-08 로그인까지 가는 길 살피기')
    expect(facts).not.toContain('2027-04-04')
    expect(facts).toContain('지금: 모두 캘린더')
    // Old words hold old numbers.
    expect(facts).not.toContain('41명')
  })

  it('name the last day of the 2027 posts only before it', () => {
    const on = (day: string) => monthFacts(input({ now: new Date(`${day}T11:10:00Z`) }))
    expect(on('2027-02-01')).toContain('2027-02-06까지만')
    expect(on('2027-03-01')).not.toContain('까지만')
  })

  it('with nothing to choose only 0 is left', () => {
    const facts = monthFacts(input({ allowed: [] }))
    expect(facts).toContain('이번에는 0만')
    expect(facts.split('## 글이 데려가는 곳')[1].split('## 클로드가')[0]).not.toMatch(/^[1-9]\. /m)
  })

  it('the rules know that few people prove nothing, and hold no number of a real day', () => {
    expect(MONTH_SYSTEM).toContain('500명보다 적으면')
    expect(MONTH_SYSTEM).toContain('판정을 그대로 믿어요')
    expect(MONTH_SYSTEM).not.toMatch(/\d{2,}\s?(?:명|건|달러|%)(?!보다)/)
  })
})

describe('the answer about a month', () => {
  it('goes through as it is', () => {
    expect(check()).toEqual({
      words: { why: WHY, proposal: '', fromCode: false },
      pick: { card: 'goal_own' },
      order: input().orders[0],
      faults: [],
    })
    expect(check({ pick: 0 }).pick).toBeNull()
  })

  it('what the rules show as good passes', () => {
    const shown = [...MONTH_SYSTEM.matchAll(/- (why|proposal)\. 좋음: "([^"]+)"/g)]
    expect(shown).toHaveLength(3)
    const empty = input({ rows: [madeUpMonth({ month: '2027-02', counts: people(655) })] })
    for (const [, part, text] of shown)
      expect(
        check({ proposal: '타로의 값을 다시 정해 보면 어떨까요?', [part]: text }, empty).faults,
        text
      ).toEqual([])
  })

  it.each([
    ['number', '글을 보고 온 사람이 702명이라서 그대로 둬요.'],
    ['number', '3월에 온 사람이 많아서 그대로 둬요.'],
    ['word', '두 명이 샀어서 그대로 둬요.'],
    ['compared', '타로 만화로 온 사람이 늘었어요.'],
    ['compared', '타로 만화로 온 사람이 가장 많아요.'],
    ['compared', '타로보다 캘린더가 나아요.'],
    ['promise', '이렇게 하면 더 팔릴 거예요.'],
    ['money', '팩 가격을 내려 주세요.'],
    ['proof', '지난달 카드가 도움이 됐어요.'],
    ['change', '글이 데려가는 곳을 캘린더로 바꿨어요.'],
    ['title', '대표님, 그대로 둬요.'],
    ['long', '그대로 둬요. '.repeat(60)],
  ])('a reason fails (%s): %s', (fault, why) => {
    const { words, pick, faults } = check({ why })
    expect(faults).toContain(`why:${fault}`)
    // A direction for a month needs a reason that holds.
    expect(pick).toBeNull()
    expect(words).toEqual({ why: '글이 데려가는 곳은 그대로 둬요.', proposal: '', fromCode: true })
  })

  it('the names with a year in them are no numbers', () => {
    expect(
      check({ why: '2027 예시 그림과 2027 리포트가 서로 이어져 있어서 그래요.' }).faults
    ).toEqual([])
  })

  it.each([9, -1, 1.5, '1', null])('a number that is not in the lists: %s', (n) => {
    const { pick, order, faults } = check({ pick: n, order: n })
    expect(pick).toBeNull()
    expect(order).toEqual(input().orders[0])
    expect(faults).toEqual(['pick', 'order'])
  })

  it.each([null, 'text', [], {}, { pick: 1 }])('no answer at all: %j', (raw) => {
    expect(checkMonth(raw, input())).toBeNull()
  })
})

describe('two whole months with people and no sale', () => {
  const empty = input({ rows: [madeUpMonth({ month: '2027-02', counts: people(655) })] })
  const offer =
    '타로에서 사는 데까지 간 사람이 있는데 아무도 안 샀어요. 타로의 값을 다시 정해 보면 어떨까요?'

  it('leave one order and ask for a proposal', () => {
    expect(empty.orders.map(({ id }) => id)).toEqual(['month_offer'])
    expect(monthFacts(empty)).toContain('## 제안을 써요')
    expect(monthFacts(input())).not.toContain('## 제안을 써요')
    expect(check({ proposal: offer }, empty).words.proposal).toBe(offer)
  })

  it.each([
    ['nothing', ''],
    ['no product', '값을 다시 정해 보면 어떨까요?'],
    ['no price and no content', '타로를 먼저 보여 주면 어떨까요?'],
    ['a number', '타로의 값을 3달러로 하면 어떨까요?'],
    ['a gift', '타로의 값을 할인하면 어떨까요?'],
    ['the rules of signing in', '타로의 값을 로그인 없이 보여 주면 어떨까요?'],
    ['an order', '타로의 값을 내려 주세요.'],
    ['a promise', '타로의 값을 내리면 더 팔릴 거예요. 어떨까요?'],
  ])('the code writes it when the AI gives %s', (_name, proposal) => {
    const { words, faults } = check({ proposal }, empty)
    expect(words.proposal).toContain('바꿔 보면 어떨까요?')
    expect(words.proposal).not.toBe(proposal)
    expect(words.fromCode).toBe(true)
    expect(faults.some((fault) => fault.startsWith('proposal:'))).toBe(true)
  })

  it('the code names the product that most people wanted to go on with', () => {
    const counts = madeUpCounts({
      site: { visitors: 702 },
      products: { couple: { pressed: 41 }, tarot: { pressed: 12 }, calendar: { pressed: 90 } },
    })
    const made = input({
      seen: { ...monthSeen('2027-03', counts), changes: [], fixed: [] },
      rows: empty.rows,
    })
    expect(monthFromCode(made).words.proposal).toContain('커플 리포트의 값이나')
  })

  it('in any other month a proposal is left out', () => {
    const { words, faults } = check({ proposal: offer })
    expect(words).toEqual({ why: WHY, proposal: '', fromCode: false })
    expect(faults).toEqual([])
  })
})
