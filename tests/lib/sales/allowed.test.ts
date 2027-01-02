// What the sales AI may pick, over all six places: one change a day, two in seven days, the rest of each place, never a
// value that was taken back, nothing about 2027 while the report is closed, no place where few people saw what stands
// there, and nothing where a buyer came from. Days are US Eastern calendar days.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))

import { madeUpReport } from './madeUpReport'
import { madeUpState } from './madeUpState'
import { allowedCards, protectedPlaces, type Review } from '@/lib/sales/allowed'
import {
  FIRST_VALUES,
  PLACES,
  REST_DAYS,
  START_VALUES,
  VALUES_AT,
  type CardChange,
  type Count,
  type Place,
  type RecentSale,
  type SalesState,
  type ValueId,
} from '@/lib/sales/types'

const NOW = new Date('2027-01-11T06:10:00Z') // Monday, 01:10 in New York
const state = (
  changes: CardChange[] = [],
  cards: Partial<SalesState['cards']> = {},
  over: Partial<SalesState> = {}
): SalesState => madeUpState({ cards: { ...FIRST_VALUES, ...cards }, changes, ...over })
let n = 0
const change = (over: Partial<CardChange>): CardChange => ({
  id: `made-up-${++n}`,
  at: '2026-12-01T06:10:00Z',
  place: 'calendar',
  from: 'calendar_today',
  to: 'calendar_ask',
  why: '',
  ...over,
})
/** A hundred people saw every card and the free 2027 result, and as many came by our posts. */
const plenty = {
  labels: { toon_tarot: { came: 60 }, product_year: { came: 40 } },
  products: { year: { last28: { got: 100 } } },
} as const
const seen = madeUpReport(NOW, plenty)
const ids = (s: SalesState, now = NOW, yearOnSale = true, review?: Review) =>
  allowedCards(s, now, yearOnSale, seen, review).map((a) => a.card)
const reviewOf = (place: Place): Review => (place === 'post_goal' ? 'month' : 'week')

describe('allowedCards', () => {
  it('offers every other value of every place but the direction of the month, numbered from 1', () => {
    const list = allowedCards(state(), NOW, true, seen)
    expect(list.map((a) => a.n)).toEqual(list.map((_, i) => i + 1))
    expect(list.map((a) => a.card)).toEqual([
      'calendar_year',
      'calendar_ask',
      'couple_ask',
      'couple_start',
      'couple_year',
      'daily_ask',
      'daily_three',
      'daily_year',
      'ex_year',
      'ex_calendar',
      'ex_couple',
      'ex_card',
      'year_price',
    ])
    for (const a of list) expect(VALUES_AT[a.place] as readonly string[]).toContain(a.card)
  })

  it('leaves out the card that stands there and offers the first one again', () => {
    const s = state([change({})], { calendar: 'calendar_ask' })
    expect(ids(s)).toContain('calendar_today')
    expect(ids(s)).not.toContain('calendar_ask')
  })

  it('leaves everything about 2027 out while the report is not on sale', () => {
    expect(ids(state(), NOW, false)).toEqual([
      'calendar_ask',
      'couple_ask',
      'couple_start',
      'daily_ask',
      'daily_three',
      'ex_calendar',
      'ex_couple',
      'ex_card',
    ])
  })

  it('a place rests seven days after a change: from Monday to Monday, a few seconds do not matter', () => {
    const made = (at: string) =>
      ids(state([change({ at })], { calendar: 'calendar_ask' })).filter((id) =>
        id.startsWith('calendar')
      )
    expect(made('2027-01-04T06:10:40Z')).toEqual(['calendar_today', 'calendar_year'])
    expect(made('2027-01-05T06:10:00Z')).toEqual([])
  })

  it('a place rests seven days after an undo as well', () => {
    const undone = (undoneAt: string) => ids(state([change({ undoneAt })]))
    expect(undone('2027-01-08T12:00:00Z').some((id) => id.startsWith('calendar'))).toBe(false)
    expect(undone('2027-01-08T12:00:00Z').some((id) => id.startsWith('couple'))).toBe(true)
    expect(undone('2027-01-04T12:00:00Z').some((id) => id.startsWith('calendar'))).toBe(true)
  })

  it('never offers a card again that was taken back', () => {
    expect(ids(state([change({ undoneAt: '2026-12-02T12:00:00Z' })]))).not.toContain('calendar_ask')
  })

  it('one change a day, by the Eastern day', () => {
    const at = (iso: string) => ids(state([change({ at: iso })], { calendar: 'calendar_ask' }))
    // 23:30 the evening before in New York is another day.
    expect(at('2027-01-11T05:01:00Z')).toEqual([])
    expect(at('2027-01-11T04:30:00Z').length).toBeGreaterThan(0)
  })

  it('two changes in seven days, and an undone one counts too', () => {
    const two = [
      change({ at: '2027-01-05T06:10:00Z' }),
      change({
        at: '2027-01-08T06:10:00Z',
        place: 'couple',
        from: 'couple_today',
        to: 'couple_ask',
        undoneAt: '2027-01-08T20:00:00Z',
      }),
    ]
    expect(ids(state(two, { calendar: 'calendar_ask' }))).toEqual([])
    two[0] = change({ at: '2027-01-04T06:10:00Z' })
    expect(ids(state(two, { calendar: 'calendar_ask' })).length).toBeGreaterThan(0)
  })

  it.each([
    [29, false],
    [30, true],
    ['unread', false],
    ['new', false],
  ] as [Count, boolean][])(
    'the present card was seen by %s people: other cards %s',
    (shown, offered) => {
      const report = madeUpReport(NOW, {
        ...plenty,
        cards: { calendar_today: { shown, pressed: 0 } },
      })
      const list = allowedCards(state(), NOW, true, report)
      expect(list.some((a) => a.place === 'calendar')).toBe(offered)
      expect(list.some((a) => a.place === 'couple')).toBe(true)
      expect(list.map((a) => a.n)).toEqual(list.map((_, i) => i + 1))
    }
  )

  it('asks about the card that stands there now, not about the first one', () => {
    const report = madeUpReport(NOW, {
      ...plenty,
      cards: { calendar_ask: { shown: 12, pressed: 1 } },
    })
    const list = allowedCards(state([change({})], { calendar: 'calendar_ask' }), NOW, true, report)
    expect(list.some((a) => a.place === 'calendar')).toBe(false)
  })
})

describe('the three new places', () => {
  const at = (
    place: Place,
    daysAgo: number,
    over: Partial<CardChange> = {},
    now = new Date('2027-03-15T06:10:00Z')
  ) => {
    const [from, to] = [FIRST_VALUES[place], (VALUES_AT[place] as readonly ValueId[])[1]]
    const made = change({
      place,
      from,
      to,
      at: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
      ...over,
    })
    return allowedCards(
      state([made], { [place]: to }),
      now,
      true,
      madeUpReport(now, plenty),
      reviewOf(place)
    ).some((one) => one.place === place)
  }

  it.each(PLACES)('%s rests as long as the table says', (place) => {
    expect(at(place, REST_DAYS[place] - 1)).toBe(false)
    expect(at(place, REST_DAYS[place])).toBe(true)
  })

  it('the goal of the posts is counted from 9 January, when the captions begin to follow it', () => {
    const made = { at: '2027-01-04T06:10:00Z' }
    const on = (day: string) => at('post_goal', 0, made, new Date(`${day}T12:00:00Z`))
    expect(on('2027-02-05')).toBe(false)
    expect(on('2027-02-06')).toBe(true)
  })

  it('a start value rests its place, but leaves the day and the week to the AI', () => {
    const starts = PLACES.filter((place) => START_VALUES[place] !== FIRST_VALUES[place]).map(
      (place) =>
        change({
          place,
          from: FIRST_VALUES[place],
          to: START_VALUES[place],
          at: '2027-01-11T06:10:00Z',
          start: true,
        })
    )
    const places = allowedCards(state(starts, START_VALUES), NOW, true, seen).map((a) => a.place)
    expect([...new Set(places)]).toEqual(['couple', 'daily'])
  })

  it('from 7 February nothing leads to 2027, and the value served instead is no choice', () => {
    const now = new Date('2027-02-15T11:10:00Z')
    const s = state([], { post_goal: 'goal_year', post_example: 'ex_year' })
    const of = (place: Place) =>
      allowedCards(s, now, true, madeUpReport(now, plenty), reviewOf(place))
        .filter((a) => a.place === place)
        .map((a) => a.card)
    expect(of('post_goal')).toEqual(['goal_own'])
    expect(of('post_example')).toEqual(['ex_none', 'ex_couple', 'ex_card'])
  })

  it('the example inside the line of the 2027 page is not offered yet', () => {
    expect(ids(state())).not.toContain('year_inside')
  })

  it.each([
    [29, false],
    [30, true],
    ['unread', false],
  ] as [Count, boolean][])('%s people came by our posts: other values %s', (came, offered) => {
    const report = madeUpReport(NOW, { ...plenty, labels: { toon_sky: { came } } })
    const places = (review: Review) =>
      allowedCards(state(), NOW, true, report, review).map((a) => a.place)
    expect(places('month').includes('post_goal')).toBe(offered)
    expect(places('week').includes('post_example')).toBe(offered)
    expect(places('week')).toContain('couple')
  })

  it('without a line on the 2027 page, everybody with the free result counts', () => {
    const top = (got: Count, shown: Count, value: 'year_none' | 'year_price') =>
      allowedCards(
        state([], { year_top: value }),
        NOW,
        true,
        madeUpReport(NOW, {
          products: { year: { last28: { got } } },
          cards: { year_price: { shown, pressed: 0 } },
        })
      ).some((a) => a.place === 'year_top')
    expect(top(30, 0, 'year_none')).toBe(true)
    expect(top(29, 99, 'year_none')).toBe(false)
    expect(top(99, 29, 'year_price')).toBe(false)
    expect(top(0, 30, 'year_price')).toBe(true)
  })
})

describe('a sale protects what the buyer saw', () => {
  const sale = (over: Partial<RecentSale> = {}): RecentSale => ({
    at: '2027-01-10T18:00:00Z',
    product: 'tarot',
    label: 'search',
    pressed: [],
    ...over,
  })
  const kept = (...sales: RecentSale[]) => [...protectedPlaces(sales, NOW)].sort()

  it.each([
    ['tarot, from a search', {}, ['daily']],
    ['2027, by a comic', { product: 'year', label: 'toon_sky' }, ['post_goal', 'year_top']],
    [
      'couple, by an example card',
      { product: 'couple', label: 'product_couple' },
      ['couple', 'post_example', 'post_goal'],
    ],
    ['by the link of a profile', { product: 'counselor', label: 'bio' }, ['post_goal']],
    ['a pressed card of another page', { pressed: ['calendar'] }, ['calendar', 'daily']],
    [
      'no trace of the way in',
      { product: 'counselor', label: 'none' },
      ['post_example', 'post_goal'],
    ],
    ['nothing is known', { product: null, label: null }, [...PLACES].sort()],
    [
      'only the pressed card is known',
      { product: null, label: 'search', pressed: ['couple'] },
      ['couple'],
    ],
  ] as [string, Partial<RecentSale>, Place[]][])('%s', (_name, over, places) =>
    expect(kept(sale(over))).toEqual(places)
  )

  it('for 14 days, and then no longer', () => {
    expect(kept(sale({ at: '2026-12-29T18:00:00Z' }))).toEqual(['daily'])
    expect(kept(sale({ at: '2026-12-28T18:00:00Z' }))).toEqual([])
  })

  it('takes the place off the list and leaves the others', () => {
    const report = madeUpReport(NOW, { ...plenty, recentSales: [sale()] })
    const places = allowedCards(state(), NOW, true, report).map((a) => a.place)
    expect(places).not.toContain('daily')
    expect(places).toContain('couple')
  })

  it('sales that cannot be read protect everything', () => {
    expect(
      allowedCards(state(), NOW, true, madeUpReport(NOW, { ...plenty, recentSales: 'unread' }))
    ).toEqual([])
  })
})

describe('two weeks without a sale', () => {
  const list = (ordersReadAt: string | null, daysWithoutSale: number | 'never' | 'unread') =>
    allowedCards(
      state([], {}, { ordersReadAt }),
      NOW,
      true,
      madeUpReport(NOW, { ...plenty, daysWithoutSale })
    ).length

  it('the work order comes first, but only while somebody picks the orders up', () => {
    expect(list('2027-01-04T07:17:00Z', 14)).toBe(0)
    expect(list('2027-01-04T07:17:00Z', 'never')).toBe(0)
    expect(list('2027-01-04T07:17:00Z', 13)).toBeGreaterThan(0)
    expect(list('2027-01-04T07:17:00Z', 'unread')).toBeGreaterThan(0)
    expect(list('2027-01-01T07:17:00Z', 'never')).toBeGreaterThan(0)
    expect(list(null, 'never')).toBeGreaterThan(0)
  })
})

describe('the direction of a month', () => {
  const month = (s: SalesState, report = seen, yearOnSale = true) =>
    allowedCards(s, NOW, yearOnSale, report, 'month')

  it('only the look at a month picks where the posts lead, and nothing else', () => {
    expect(month(state())).toEqual([
      { n: 1, place: 'post_goal', card: 'goal_year' },
      { n: 2, place: 'post_goal', card: 'goal_calendar' },
    ])
    expect(ids(state())).not.toContain('goal_year')
    expect(month(state(), seen, false).map((a) => a.card)).toEqual(['goal_calendar'])
  })

  it('the limits of a day, a week and a sale are the same', () => {
    const today = change({ at: NOW.toISOString() })
    expect(month(state([today], { calendar: 'calendar_ask' }))).toEqual([])
    const week = [change({ at: '2027-01-08T12:00:00Z' }), change({ at: '2027-01-09T12:00:00Z' })]
    expect(month(state(week, { calendar: 'calendar_ask' }))).toEqual([])
    const sale: RecentSale = {
      at: '2027-01-05T12:00:00Z',
      product: 'year',
      label: 'toon_sky',
      pressed: [],
    }
    expect(month(state(), madeUpReport(NOW, { ...plenty, recentSales: [sale] }))).toEqual([])
  })

  it('two weeks without a sale do not stop it: the month has its own order', () => {
    const dry = madeUpReport(NOW, { ...plenty, daysWithoutSale: 'never' })
    const read = state([], {}, { ordersReadAt: '2027-01-10T07:17:00Z' })
    expect(allowedCards(read, NOW, true, dry)).toEqual([])
    expect(month(read, dry)).toHaveLength(2)
  })

  it('from the first Monday of a month to the next one it has rested', () => {
    const made = change({
      place: 'post_goal',
      from: 'goal_own',
      to: 'goal_calendar',
      at: '2027-02-01T11:10:00Z',
    })
    const s = state([made], { post_goal: 'goal_calendar' })
    const on = (day: string) => {
      const now = new Date(`${day}T11:10:00Z`)
      return allowedCards(s, now, true, madeUpReport(now, plenty), 'month').map((a) => a.card)
    }
    expect(on('2027-02-28')).toEqual([])
    expect(on('2027-03-01')).toEqual(['goal_own'])
  })
})
