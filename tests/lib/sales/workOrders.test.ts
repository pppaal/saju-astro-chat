// The bigger work: chosen by rule out of made-up counts, the most urgent first, and the AI only gives a number.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { madeUpCounts, type MadeUpCounts } from './madeUpMonth'
import { madeUpReport, type MadeUp } from './madeUpReport'
import {
  FIRST_VALUES,
  MONTH_ORDER_IDS,
  ORDER_IDS,
  type CardChange,
  type SalesState,
} from '@/lib/sales/types'
import {
  MONTH_ORDERS,
  ORDER_FORBIDDEN,
  WORK_ORDERS,
  emptyMonths,
  orderText,
  orderSince,
  ordersPickedUp,
  possibleMonthOrders,
  possibleOrders,
  type MonthSeen,
} from '@/lib/sales/workOrders'

const NOW = new Date('2027-01-18T06:10:00Z')
type Kept = Pick<SalesState, 'cards' | 'changes' | 'orders'>
const KEPT: Kept = { cards: FIRST_VALUES, changes: [], orders: [] }
/** Enough visitors, and nothing else to do. */
const busy: MadeUp = { site: { last7: { visitors: 400 } } }
const ask = (over: MadeUp = {}, kept: Partial<Kept> = {}, now = NOW) =>
  possibleOrders(madeUpReport(now, { ...busy, ...over }), { ...KEPT, ...kept }, now, true)
const ids = (...args: Parameters<typeof ask>) => ask(...args).map((order) => order.id)

describe('the table', () => {
  it('every order is written out, its files exist, and the text says what stays untouched', () => {
    expect(Object.keys(WORK_ORDERS)).toEqual([...ORDER_IDS])
    expect(Object.keys(MONTH_ORDERS)).toEqual([...MONTH_ORDER_IDS])
    for (const id of [...ORDER_IDS, ...MONTH_ORDER_IDS]) {
      const order = { ...WORK_ORDERS, ...MONTH_ORDERS }[id]
      for (const file of order.files)
        expect(existsSync(path.resolve(__dirname, '../../..', file)), file).toBe(true)
      const text = orderText({ id, counts: '' })
      expect(text).toContain(ORDER_FORBIDDEN)
      expect(text, id).toMatch(/요\.?$/)
      expect(text, id).not.toMatch(/사장님|https?:|undefined/)
    }
  })

  it('what touches paying is described and asked first', () => {
    for (const id of ['pay_broken', 'pay_page'] as const)
      expect(WORK_ORDERS[id].askFirst).toBe(true)
  })

  it('of the month: what touches prices, paying, sign-in or the report needs a yes first', () => {
    expect(MONTH_ORDER_IDS.filter((id) => !MONTH_ORDERS[id].askFirst)).toEqual([
      'month_couple',
      'month_pages',
      'month_none',
    ])
  })
})

describe('when an order is asked for', () => {
  it('nothing to see: none, and the list is never empty', () => {
    expect(ask()).toEqual([{ n: 1, id: 'none', counts: '' }])
  })

  it.each([
    ['a wrong price', { pay: { setup: { state: 'fault', faults: ['amount', 'currency'] } } }],
    ['somebody paid and got nothing', { pay: { paidWithoutCredits: 1 } }],
  ] as [string, MadeUp][])('%s: only the repair of paying, even after a sale', (_name, over) => {
    expect(ids({ ...over, site: { last7: { visitors: 20, sales: 3 } } })).toEqual(['pay_broken'])
  })

  it('a sale in the last seven days or today: change nothing', () => {
    expect(ids({ site: { last7: { visitors: 20, sales: 1 } } })).toEqual(['none'])
    expect(ids({ site: { last7: { visitors: 20 }, today: { sales: 1 } } })).toEqual(['none'])
  })

  const door = (signin: number | 'unread', stopped: number, unclear = 0): MadeUp => ({
    products: {
      tarot: { last28: { signin, stopped, unclear } },
      year: { last28: { signin: 4, stopped: 4 } },
    },
  })
  it.each([
    [door(6, 6), ['door']],
    [door(5, 5), ['none']],
    [door(20, 19), ['none']],
    // One may have signed in where we cannot see it.
    [door(20, 19, 1), ['none']],
    [door('unread', 20), ['none']],
  ])('sign-in windows %#', (over, said) => expect(ids(over)).toEqual(said))

  it('paid buttons and payment windows', () => {
    const pay = (pressed: number, checkout: number, sales = 0) =>
      ids({
        pay: { pressed },
        site: { last7: { visitors: 400 }, last28: { checkout, sales } },
      })
    expect(pay(10, 0)).toEqual(['path'])
    expect(pay(9, 0)).toEqual(['none'])
    expect(pay(10, 1)).toEqual(['none'])
    expect(pay(30, 5)).toEqual(['pay_page'])
    expect(pay(30, 5, 1)).toEqual(['none'])
  })

  it('a free result that hardly leads on', () => {
    const couple = (got: number, pressed: number) =>
      ids({ products: { couple: { last28: { got, pressed } } } })
    expect(couple(100, 2)).toEqual(['card'])
    expect(couple(100, 3)).toEqual(['none'])
    expect(couple(29, 0)).toEqual(['none'])
  })

  it('every written card of a place stood there', () => {
    const change = (to: CardChange['to']): CardChange => ({
      id: to,
      at: '2026-12-20T06:10:00Z',
      place: 'calendar',
      from: 'calendar_today',
      to,
      why: '',
    })
    const cards = { ...FIRST_VALUES, calendar: 'calendar_ask' } as const
    expect(ids({}, { cards, changes: [change('calendar_ask')] })).toEqual(['none'])
    const [order] = ask({}, { cards, changes: [change('calendar_ask'), change('calendar_year')] })
    expect(order).toMatchObject({
      id: 'new_lines',
      counts: expect.stringContaining('캘린더 결과 아래'),
    })
  })

  it('few visitors', () => {
    expect(ids({ site: { last7: { visitors: 149 } } })).toEqual(['visitors'])
    expect(ids({ site: { last7: { visitors: 150 } } })).toEqual(['none'])
    expect(ids({ site: { last7: { visitors: 'unread' } } })).toEqual(['none'])
  })

  it('the time after the Lunar New Year, from 25 January and once', () => {
    const late = new Date('2027-01-25T06:10:00Z')
    expect(ids({}, {}, NOW)).toEqual(['none'])
    expect(ids({}, {}, late)).toEqual(['after_goat'])
    expect(ids({}, { orders: [{ at: late.toISOString(), id: 'after_goat' }] }, late)).toEqual([
      'none',
    ])
  })

  it('the most urgent first, at most three, numbered from 1, each with its counts', () => {
    const many = ask({
      ...door(6, 6),
      products: {
        tarot: { last28: { signin: 12, stopped: 12 } },
        couple: { last28: { got: 100, pressed: 1 } },
      },
      pay: { pressed: 11 },
      site: { last7: { visitors: 90 }, last28: { checkout: 0 } },
    })
    expect(many.map((order) => order.id)).toEqual(['door', 'path', 'card'])
    expect(many.map((order) => order.n)).toEqual([1, 2, 3])
    expect(many[0].counts).toContain('12명')
    expect(many[1].counts).toContain('11명')
    expect(many[2].counts).toContain('100명')
  })
})

it('picked up means looked at within eight days', () => {
  expect(ordersPickedUp({ ordersReadAt: null }, NOW)).toBeNull()
  expect(ordersPickedUp({ ordersReadAt: '2027-01-10T07:17:00Z' }, NOW)).toBe('2027-01-10T07:17:00Z')
  expect(ordersPickedUp({ ordersReadAt: '2027-01-09T07:17:00Z' }, NOW)).toBeNull()
})

describe('the bigger work of a month', () => {
  const full = { site: { visitors: 700, sales: 1 } }
  const seen = (over: MadeUpCounts = {}, more: Partial<MonthSeen> = {}): MonthSeen => ({
    month: '2027-03',
    whole: true,
    counts: madeUpCounts({ ...full, ...over }),
    ...more,
  })
  const ask = (over: MadeUpCounts, given: Parameters<typeof possibleMonthOrders>[1] = []) =>
    possibleMonthOrders([seen(over)], given)
  const ids = (...args: Parameters<typeof ask>) => ask(...args).map((order) => order.id)

  it('nothing to see: none, and the list is never empty', () => {
    expect(ask({})).toEqual([{ n: 1, id: 'month_none', counts: '' }])
  })

  it.each([
    ['month_signin', { products: { year: { signin: 10, stopped: 5 } } }, 'signin', 9],
    ['month_credits', { products: { couple: { no_credits: 10 } } }, 'no_credits', 9],
    ['month_report', { products: { year: { got: 30, pressed: 2 } } }, 'got', 29],
    ['month_couple', { products: { couple: { got: 30 } } }, 'got', 29],
  ] as const)('%s: asked for from the number of the table on', (id, over, step, fewer) => {
    expect(ids(over)).toEqual([id])
    expect(ask(over)[0].counts).toMatch(/\d/)
    const [[product, counts]] = Object.entries(over.products)
    expect(ids({ products: { [product]: { ...counts, [step]: fewer } } })).toEqual(['month_none'])
    expect(ids({ products: { [product]: { ...counts, [step]: 'unread' } } })).toEqual([
      'month_none',
    ])
  })

  it('half of them got in, or one of ten went on: no order', () => {
    expect(ids({ products: { year: { signin: 11, stopped: 5 } } })).toEqual(['month_none'])
    expect(ids({ products: { year: { got: 30, pressed: 3 } } })).toEqual(['month_none'])
  })

  it('fewer than 600 people a month: bring some', () => {
    const came = (visitors: number | 'unread') => ids({ site: { visitors, sales: 1 } })
    expect(came(599)).toEqual(['month_pages'])
    expect(came(600)).toEqual(['month_none'])
    expect(came('unread')).toEqual(['month_none'])
  })

  it('at most three, the most urgent first, and not the same one twice in a row', () => {
    const all: MadeUpCounts = {
      products: {
        year: { signin: 40, stopped: 30, no_credits: 12, got: 60, pressed: 1 },
        couple: { got: 60 },
      },
    }
    expect(ids(all)).toEqual(['month_signin', 'month_credits', 'month_report'])
    expect(ask(all).map((order) => order.n)).toEqual([1, 2, 3])
    expect(ids(all, ['month_signin'])).toEqual(['month_credits', 'month_report', 'month_couple'])
    expect(ids(all, [undefined, 'month_signin'])[0]).toBe('month_signin')
  })

  describe('two months without a sale although enough people came', () => {
    const dry = (month: string, visitors: number | 'unread', more: Partial<MonthSeen> = {}) =>
      seen({ site: { visitors, sales: 0 } }, { month, ...more })
    const pair = (a: number | 'unread', b: number, more: Partial<MonthSeen> = {}) =>
      [dry('2027-03', a), dry('2027-02', b, more)] as [MonthSeen, MonthSeen]

    it('only a change of the offer is left, and it is asked first', () => {
      expect(emptyMonths(pair(300, 200))).toEqual({ people: 500 })
      const [order, ...more] = possibleMonthOrders(pair(300, 200), ['month_offer'])
      expect(order).toMatchObject({ n: 1, id: 'month_offer' })
      expect(order.counts).toContain('500명')
      expect(more).toEqual([])
    })

    it.each([
      ['too few people', pair(299, 200)],
      ['a number is missing', pair('unread', 800)],
      ['one month was not counted from its first day', pair(900, 900, { whole: false })],
      ['a month between them is missing', pair(900, 900, { month: '2027-01' })],
      ['a sale in one of them', pair(900, 900, seen({}, { month: '2027-02' }))],
      ['only one month', [dry('2027-03', 900)]],
    ] as [string, [MonthSeen, ...MonthSeen[]]][])('not so: %s', (_, months) => {
      expect(emptyMonths(months)).toBeNull()
      expect(possibleMonthOrders(months)[0].id).not.toBe('month_offer')
    })

    it('goes over the turn of the year', () => {
      const months = [dry('2028-01', 400), dry('2027-12', 400)]
      expect(emptyMonths(months)).toEqual({ people: 800 })
    })
  })
})

it('the same order given again is as old as the first time in a row', () => {
  const given = (at: string, id: string) => ({ at, id })
  expect(orderSince([])).toBeNull()
  expect(orderSince([given('3', 'card')])).toBe('3')
  expect(orderSince([given('3', 'card'), given('3', 'card'), given('2', 'card')])).toBe('2')
  expect(orderSince([given('3', 'card'), given('2', 'pages'), given('1', 'card')])).toBe('3')
})
