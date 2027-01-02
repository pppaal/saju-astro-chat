// The whole report over made-up answers of the database.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Prisma } from '@prisma/client'
import { logger } from '@/lib/logger'
import type { SalesDb } from '@/lib/sales/count'
import { loadMonthCounts, loadSalesReport, loadSides } from '@/lib/sales/report'
import {
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type SalesReport,
} from '@/lib/sales/types'
import { labelCounts } from '@/lib/sales/unread'
import type { Due } from '@/lib/sales/verdict'

const { findPackRefunds, readPaySetup, readPayWindows, findOrphanedCharges, readPaid } = vi.hoisted(
  () => ({
    findPackRefunds: vi.fn(),
    readPaySetup: vi.fn(),
    readPayWindows: vi.fn(),
    findOrphanedCharges: vi.fn(),
    readPaid: vi.fn(),
  })
)
vi.mock('@/lib/admin/packRefunds', () => ({ findPackRefunds }))
vi.mock('@/lib/sales/payWindows', () => ({ readPaySetup, readPayWindows }))
vi.mock('@/lib/credits/reconcileActivity', () => ({ findOrphanedCharges }))
vi.mock('@/lib/sales/watch', () => ({ readPaidWithoutCredits: readPaid }))

const NOW = new Date('2026-03-12T14:00:00.000Z')
const at = (day: string) => new Date(`2026-${day}:00.000Z`)
const row = (n: number) => ({ today: n, yesterday: n, last7: n, prev7: n, last28: n })
const born = at('01-01T00:00')

/** The questions, told apart by something only they say. */
const PARTS = {
  ways: '"did" AS (',
  arrivals: '0 AS "got"',
  profile: 'AS "ours"',
  saleWays: 'JOIN "PageView" p ON p."visitorId" = s."mark"',
  salePresses: 'JOIN "FunnelEvent" e ON e."visitorId" = s."mark"',
  sides: 'COUNT(*) FILTER (WHERE "seen")',
  opened: `AND e."source" = 'open_button'`,
  openedFirst: `AND "source" = 'open_button'`,
  labelFirst: 'MIN("createdAt") AS "at" FROM "PageView"',
  payPresses: 'AS "people" FROM "FunnelEvent"',
  failed: 'AS "failed"',
  admins: 'FROM "User"',
  pageMembers: '"isLoggedIn" = true',
  eventMembers: 'FROM "FunnelEvent" WHERE "userId" IS NOT NULL',
  pages: 'GROUPING SETS',
  uses: 'FROM "CreditTransaction"',
  births: 'MIN("createdAt")',
  events: 'CROSS JOIN LATERAL (VALUES',
  cards: 'AS "card"',
  checkouts: 'e."createdAt" AS "at"',
  products: 'CROSS JOIN LATERAL ( SELECT p."path"',
  olderSale: 'LIMIT',
  sales: 'FROM "BonusCreditPurchase" WHERE',
} as const
type Part = keyof typeof PARTS

const way = (over: Record<string, unknown> = {}) => ({
  day: '2026-03-10',
  label: 'toon_tarot',
  app: true,
  came: 20n,
  appUnknown: 0n,
  got: 8n,
  pressed: 3n,
  signin: 2n,
  checkout: 1n,
  sold: 1n,
  ...over,
})
const ANSWERS: Record<Part, unknown[]> = {
  ways: [
    way(),
    way({ day: '2026-03-09', app: false, came: 5n, got: 1n, sold: 0n }),
    way({ label: 'bio', came: 4n, pressed: 0n, sold: 0n }),
    way({ day: '2026-03-12', label: 'a word nobody knows', app: false, came: 2n, sold: 0n }),
  ],
  arrivals: [way({ got: 0, pressed: 0, signin: 0, checkout: 0, sold: 0 })],
  profile: [
    { path: '/2027', visits: 6n },
    { path: '/r/made-up-key', visits: 2n },
  ],
  saleWays: [{ i: 0, label: 'toon_tarot' }],
  salePresses: [
    { i: 0, place: 'calendar' },
    { i: 0, place: 'year' },
  ],
  sides: [{ seen: 40n, pressed: 4n }],
  opened: [{ people: 3n }],
  openedFirst: [{ at: born }],
  labelFirst: [{ at: born }],
  payPresses: [{ people: 9n }],
  failed: [{ failed: 2n }],
  admins: [{ id: 'boss' }],
  pageMembers: [{ visitorId: 'm1', userId: 'a' }],
  eventMembers: [],
  pages: [
    { site: 1, product: null, ...row(400) },
    { site: 0, product: 'tarot', ...row(200) },
    { site: 0, product: 'calendar', ...row(100) },
  ],
  uses: [{ userId: 'a', route: 'tarot/interpret-stream', piece: 4, paid: true }],
  births: [{ table: born, cards: null, calendar: at('03-09T12:00'), year: born }],
  events: [
    { product: 'tarot', step: 'got', ...row(0) },
    { product: 'tarot', step: 'pressed', ...row(3) },
    { product: 'calendar', step: 'got', ...row(60) },
    { product: 'calendar', step: 'pressed', ...row(9) },
  ],
  cards: [],
  checkouts: [
    { at: at('03-11T20:00'), visitorId: 'm1', userId: 'a', path: '/pricing' },
    { at: at('03-11T21:00'), visitorId: 'm9', userId: 'b', path: '/tarot' },
  ],
  products: [{ i: 0, path: '/calendar', at: at('03-11T19:00') }],
  olderSale: [],
  sales: [
    { payment: 'made_up_1', at: at('03-11T20:02'), userId: 'a', credits: 30 },
    { payment: 'made_up_2', at: at('02-20T20:02'), userId: 'a', credits: 8 },
  ],
}

function fakeDb(
  change: Partial<Record<Part, unknown[] | Error>> = {},
  members: Error | number = 2
) {
  const asked: Part[] = []
  const values: Partial<Record<Part, unknown[]>> = {}
  const db: SalesDb = {
    $queryRaw: async <T>(query: Prisma.Sql) => {
      const text = query.text.replace(/\s+/g, ' ')
      const part = (Object.keys(PARTS) as Part[]).find((p) => text.includes(PARTS[p]))
      if (!part) throw new Error(`unknown question: ${text}`)
      asked.push(part)
      values[part] = query.values
      const answer = change[part] ?? ANSWERS[part]
      if (answer instanceof Error) throw answer
      return answer as T
    },
    user: {
      count: async () => {
        if (members instanceof Error) throw members
        return members
      },
    },
  }
  return { db, asked, values }
}
const load = (...how: Parameters<typeof fakeDb>) => loadSalesReport(NOW, fakeDb(...how).db)
const away = Object.assign(new Error('made-up value of a query'), { code: '42P01' })

beforeEach(() => {
  vi.restoreAllMocks()
  findPackRefunds.mockReset().mockResolvedValue(new Map())
  readPaySetup.mockReset().mockResolvedValue({ state: 'ok' })
  readPayWindows.mockReset().mockResolvedValue({ opened: 7, paid: 2, expired: 4, refused: 1 })
  findOrphanedCharges
    .mockReset()
    .mockResolvedValue({ scanned: 9, linked: 9, orphaned: [{ userId: 'a' }, { userId: 'boss' }] })
  readPaid.mockReset().mockResolvedValue(0)
})

describe('the sales report', () => {
  it('has every number of the contract', async () => {
    const r = await load()
    expect(r.at).toBe(NOW.toISOString())
    for (const key of SALES_WINDOWS) {
      expect(Object.keys(r.site[key]).sort()).toEqual([...SITE_STEPS].sort())
      for (const p of SALES_PRODUCTS) {
        expect(Object.keys(r.products[p][key]).sort()).toEqual([...SALES_STEPS].sort())
      }
    }
    expect(r.site.last7).toEqual({
      visitors: 400,
      members: 2,
      checkout: 2,
      buyers: 1,
      sales: 1,
      cents: 999,
    })
    expect(r.site.last28).toMatchObject({ buyers: 1, sales: 2, cents: 999 + 199 })
    expect(r.noSaleChance).toBe(13)
    expect(r.daysWithoutSale).toBe(0)
  })

  it('gives a sale to the product seen before the payment window, and leaves the rest unknown', async () => {
    const r = await load()
    expect(r.products.calendar.yesterday).toMatchObject({ checkout: 1, sold: 1 })
    expect(r.products.tarot.yesterday).toMatchObject({ checkout: 1, sold: 0 })
    expect([r.unknownSales.yesterday, r.unknownSales.last28]).toEqual([0, 1])
  })

  it('takes a refunded pack out everywhere', async () => {
    findPackRefunds.mockResolvedValue(new Map([['made_up_1', {}]]))
    const r = await load()
    expect(r.site.yesterday).toMatchObject({ sales: 0, buyers: 0, cents: 0 })
    expect(r.products.calendar.yesterday.sold).toBe(0)
    // The older one counts on: 20 February, and 19 whole days between.
    expect(r.daysWithoutSale).toBe(19)
  })

  it('knows steps that a product does not have', async () => {
    const r = await load()
    expect(r.products.counselor.last7.got).toBe('none')
    expect(r.products.calendar.last7).toMatchObject({ used: 'none', used_paid: 'none' })
    expect(r.products.tarot.last7).toMatchObject({ used: 1, used_paid: 1 })
  })

  it('calls a number new while the event is younger than the window', async () => {
    const r = await load()
    // First shown on 9 March.
    expect([r.products.calendar.yesterday.got, r.products.calendar.last7.got]).toEqual([60, 'new'])
    expect(r.products.calendar.last7.pressed).toBe('new')
    // No card was ever counted.
    expect(r.products.tarot.yesterday.got).toBe('new')
    expect(r.cards.daily_ask).toEqual({ shown: 'new', pressed: 'new' })
    expect(r.products.tarot.last28).toMatchObject({ pressed: 3, unclear: 0 })
    // 3 of 200 who came: the leak is measured past the missing free result.
    expect(r.leaks.tarot).toMatchObject({ kind: 'leak', at: 'pressed', from: 200, to: 3 })
  })

  it('counts cards from their first day on', async () => {
    const r = await load({
      births: [{ table: born, cards: at('03-10T12:00'), calendar: born, year: born }],
      cards: [{ card: 'daily_ask', shown: 20n, pressed: 4n }],
    })
    expect(r.cards.daily_ask).toEqual({ shown: 20, pressed: 4 })
    expect(r.cards.calendar_ask).toEqual({ shown: 0, pressed: 0 })
  })

  it('puts everybody who used credits or opened a payment window into the people who went on', async () => {
    const { db, values } = fakeDb()
    await loadSalesReport(NOW, db)
    const inEvents = values.events as unknown[][]
    // a used tarot; a opened a window after the calendar, b after tarot.
    expect(inEvents).toContainEqual(['a', 'a', 'b'])
    expect(inEvents).toContainEqual(['tarot', 'calendar', 'tarot'])
    expect(inEvents).toContainEqual([4, 4, 4])
  })

  it('leaves the money of a pack size that is not sold out, and says how many those are', async () => {
    const sales = [
      ...ANSWERS.sales,
      { payment: 'x', at: at('02-21T00:00'), userId: 'a', credits: 9 },
    ]
    const r = await load({ sales })
    expect(r.site.last28).toMatchObject({ sales: 3, cents: 999 + 199 })
    expect(r.site.last7.cents).toBe(999)
    expect([r.unpricedSales.last28, r.unpricedSales.last7]).toEqual([1, 0])
  })

  it('looks further back for the last sale only when the 28 days have none', async () => {
    const full = fakeDb()
    await loadSalesReport(NOW, full.db)
    expect(full.asked).not.toContain('olderSale')
    expect((await load({ sales: [] })).daysWithoutSale).toBe('never')
    const older = [{ payment: 'y', at: at('01-31T12:00'), userId: 'a', credits: 8 }]
    expect((await load({ sales: [], olderSale: older })).daysWithoutSale).toBe(39)
    expect((await load({ sales: [], olderSale: away })).daysWithoutSale).toBe('unread')
  })
})

/** The same database, with every event old enough for the 28 days. */
const grown = { births: [{ table: born, cards: born, calendar: born, year: born }] }

describe('the ways in, paying and answers', () => {
  it('counts every step of a way in, and a word nobody knows is another way in', async () => {
    const r = await load(grown)
    expect(r.labels.toon_tarot).toEqual({
      came: 25,
      got: 9,
      pressed: 6,
      signin: 4,
      checkout: 2,
      sold: 1,
    })
    expect(r.labels.other.came).toBe(2)
    expect(r.labels.product_card).toEqual(labelCounts(0))
    expect(r.inApp.app.came).toBe(24)
    expect(r.inApp.browser.came).toBe(7)
  })

  it('has one row for each whole day, newest first, with the labels that had somebody', async () => {
    const r = await load(grown)
    // 12 March is cut by midnight in New York.
    expect(r.labelDays.map((one) => [one.day, Object.keys(one.counts)])).toEqual([
      ['2026-03-10', ['toon_tarot', 'bio']],
      ['2026-03-09', ['toon_tarot']],
    ])
    expect(r.labelDays[0].counts.toon_tarot?.came).toBe(20)
  })

  it('a step is new while one of its events is younger than the window', async () => {
    const r = await load()
    // The cards were never counted, the calendar since 9 March.
    expect(r.labels.toon_tarot).toMatchObject({ came: 25, got: 'new', pressed: 6, checkout: 2 })
  })

  it('the kind of browser is new where it was not written down for everybody', async () => {
    const r = await load({ ...grown, ways: [way(), way({ app: false, appUnknown: 1n })] })
    expect(r.inApp).toEqual({ app: labelCounts('new'), browser: labelCounts('new') })
    expect(r.labels.toon_tarot.came).toBe(40)
  })

  it('has all single numbers', async () => {
    const r = await load(grown)
    expect(r.openedOutside).toBe(3)
    expect(r.profileLink).toEqual({ kind: 'path', path: '/2027', landed: 6, visits: 8 })
    expect(r.pay).toEqual({
      setup: { state: 'ok' },
      windows: { opened: 7, paid: 2, expired: 4, refused: 1 },
      pressed: 9,
      paidWithoutCredits: 0,
    })
    // Charges of admins are left out.
    expect(r.answers).toEqual({ failed: 2, missing: 1 })
  })

  it('a button that nobody could press yet is new', async () => {
    expect((await load({ openedFirst: [{ at: null }] })).openedOutside).toBe('new')
    expect((await load({ openedFirst: [{ at: at('03-01T00:00') }] })).openedOutside).toBe('new')
  })

  it('few visits do not say where the profile link leads, and a key in an address never comes along', async () => {
    const few = [{ path: '/2027', visits: 4n }]
    expect((await load({ profile: few })).profileLink).toEqual({ kind: 'few', visits: 4 })
    const keys = [{ path: '/r/made-up-key', visits: 9n }]
    expect((await load({ profile: keys })).profileLink).toEqual({
      kind: 'path',
      path: '/r',
      landed: 9,
      visits: 9,
    })
  })

  it('a recent sale says its way in and the cards of that day', async () => {
    const r = await load()
    expect(r.recentSales).toEqual([
      {
        at: '2026-03-11T20:02:00.000Z',
        product: 'calendar',
        label: 'toon_tarot',
        pressed: ['calendar', 'year_top'],
      },
    ])
    const unseen = await load({ saleWays: [], salePresses: [] })
    expect(unseen.recentSales).toMatchObject([{ label: null, pressed: [] }])
  })

  it('no personal field leaves the report or reaches the log', async () => {
    const lines = ['info', 'warn', 'error'] as const
    const logs = lines.map((name) => vi.spyOn(logger, name).mockImplementation(() => {}))
    const secret = Object.assign(new Error('made-up-key of m1'), { code: '42P01' })
    const reports = [
      await load(grown),
      await load({ ...grown, ways: secret, saleWays: secret }),
      await loadMonthCounts('2026-02', fakeDb(grown).db),
    ]
    const text = JSON.stringify([reports, logs.map((log) => log.mock.calls)])
    for (const word of ['boss', 'm1', 'm9', 'made_up', 'made-up', 'userId', 'visitorId', '@']) {
      expect(text).not.toContain(word)
    }
  })

  it('looks at payments without credits in the 28 days', async () => {
    await load()
    expect(readPaid).toHaveBeenCalledWith(new Date('2026-02-12T05:00:00.000Z'), NOW)
  })
})

describe('each of them alone is not known, and never 0', () => {
  const U = 'unread'
  it.each<[string, () => Promise<SalesReport>, (r: SalesReport) => unknown]>([
    ['payment setup', () => later(readPaySetup), (r) => r.pay.setup.state],
    ['payment provider', () => later(readPayWindows), (r) => Object.values(r.pay.windows)],
    ['payments without credits', () => later(readPaid), (r) => r.pay.paidWithoutCredits],
    ['missing answers', () => later(findOrphanedCharges), (r) => r.answers.missing],
    ['failed answers', () => load({ ...grown, failed: away }), (r) => r.answers.failed],
    ['buttons', () => load({ ...grown, payPresses: away }), (r) => r.pay.pressed],
    ['opened outside', () => load({ ...grown, opened: away }), (r) => r.openedOutside],
    ['its first row', () => load({ ...grown, openedFirst: away }), (r) => r.openedOutside],
    ['profile link', () => load({ ...grown, profile: away }), (r) => r.profileLink.kind],
  ])('%s', async (_, read, missing) => {
    const r = await read()
    expect(new Set([missing(r)].flat())).toEqual(new Set([U]))
    // Only this one: the rest is as if nothing had happened.
    const found = JSON.stringify(r).split(`"${U}"`).length - 1
    expect(found).toBe([missing(r)].flat().length)
  })
  async function later(source: ReturnType<typeof vi.fn>) {
    source.mockRejectedValue(away)
    return load(grown)
  }

  it('the events: who came is still known', async () => {
    const r = await load({ ...grown, ways: away })
    expect(r.labels.toon_tarot).toEqual({ ...labelCounts(U), came: 20 })
    expect(r.labelDays[0].counts.toon_tarot).toEqual({ ...labelCounts(U), came: 20 })
    expect(r.inApp.app).toEqual({ ...labelCounts(U), came: 20 })
  })

  it('the pages: nothing about ways in', async () => {
    const r = await load({ ...grown, pageMembers: away })
    expect(r.labels.toon_tarot).toEqual(labelCounts(U))
    expect([r.labelDays, r.profileLink]).toEqual([[], { kind: 'unread' }])
    expect(r.recentSales).toMatchObject([{ label: null, pressed: [] }])
    expect(r.openedOutside).toBe(U)
  })

  it('the sales: the packs of a way in', async () => {
    const r = await load({ ...grown, sales: away })
    expect(r.labels.toon_tarot).toMatchObject({ came: 25, checkout: 2, sold: U })
    expect(r.recentSales).toBe(U)
  })

  it('the way in of a sale: the sale stays, and protects everything it could have been', async () => {
    const r = await load({ ...grown, saleWays: away })
    expect(r.recentSales).toMatchObject([{ product: 'calendar', label: null, pressed: [] }])
  })
})

describe('the two sides of a verdict', () => {
  const span = (from: string, to: string) => [
    { from: at(from).toISOString(), to: at(to).toISOString() },
  ]
  const due = (of: Due['before']['of']) =>
    ({
      before: { of, spans: span('02-20T05:00', '02-27T05:00') },
      after: { of, spans: span('02-27T05:00', '03-06T05:00') },
    }) as unknown as Due
  const card = due({ kind: 'card', id: 'calendar_year' })
  const year = due({ kind: 'year' })
  const posts = due({ kind: 'labels', labels: ['toon_tarot', 'toon_sky'] })

  it('counts a card, the free 2027 result, and who came by a link', async () => {
    const { db, asked } = fakeDb(grown)
    expect(await loadSides([card, year, posts], db)).toEqual([
      { before: { seen: 40, pressed: 4 }, after: { seen: 40, pressed: 4 } },
      { before: { seen: 40, pressed: 4 }, after: { seen: 40, pressed: 4 } },
      { before: { seen: 20, pressed: 'none' }, after: { seen: 20, pressed: 'none' } },
    ])
    expect(asked.filter((part) => part === 'admins')).toHaveLength(1)
  })

  it('asks nothing while nothing is due', async () => {
    const { db, asked } = fakeDb()
    expect(await loadSides([], db)).toEqual([])
    expect(asked).toEqual([])
  })

  it('a side before the first event or the first link is new, not 0', async () => {
    const young = {
      births: [{ table: born, cards: at('02-25T00:00'), calendar: born, year: null }],
    }
    const first = { labelFirst: [{ at: at('02-21T00:00') }] }
    const sides = await loadSides([card, year, posts], fakeDb({ ...young, ...first }).db)
    expect(sides[0]).toEqual({
      before: { seen: 'new', pressed: 'new' },
      after: { seen: 40, pressed: 4 },
    })
    expect(sides[1].after).toEqual({ seen: 'new', pressed: 'new' })
    expect(sides[2]).toEqual({
      before: { seen: 'new', pressed: 'none' },
      after: { seen: 20, pressed: 'none' },
    })
  })

  it('what cannot be read is unread on both sides, so the verdict waits', async () => {
    const unread = { seen: 'unread', pressed: 'unread' }
    for (const part of ['admins', 'births', 'pageMembers', 'eventMembers', 'sides'] as const) {
      const sides = await loadSides([card], fakeDb({ ...grown, [part]: away }).db)
      expect(sides).toEqual([{ before: unread, after: unread }])
    }
  })
})

describe('a whole month', () => {
  it('counts one month in the time of New York', async () => {
    const { db, values } = fakeDb(grown)
    const month = await loadMonthCounts('2026-02', db)
    expect(Object.keys(month.products.tarot).sort()).toEqual([...SALES_STEPS].sort())
    expect(month.site).toMatchObject({ visitors: 400, members: 2, sales: 1, cents: 199 })
    expect(month.labels.toon_tarot.came).toBe(25)
    expect(values.ways).toContainEqual(at('02-01T05:00'))
    expect(values.ways).toContainEqual(at('03-01T05:00'))
  })

  it('a part that fails is unread, and the rest still comes', async () => {
    const month = await loadMonthCounts('2026-02', fakeDb({ ...grown, pages: away }).db)
    expect(month.site).toMatchObject({ visitors: 'unread', members: 2 })
    const none = await loadMonthCounts('2026-02', fakeDb({ admins: away }).db)
    expect(none.site.visitors).toBe('unread')
    expect(none.labels.bio).toEqual(labelCounts('unread'))
  })
})

describe('what cannot be read', () => {
  it.each<[Part, (r: Awaited<ReturnType<typeof load>>) => unknown[], string]>([
    ['pages', (r) => [r.site.last7.visitors, r.products.tarot.last7.came, r.noSaleChance], 'pages'],
    // With one half of who signed in, a member would be counted as two people.
    ...(['pageMembers', 'eventMembers'] as const).map(
      (part): [Part, (r: Awaited<ReturnType<typeof load>>) => unknown[], string] => [
        part,
        (r) => [
          r.site.last7.visitors,
          r.site.last7.checkout,
          r.products.tarot.last7.signin,
          r.products.tarot.last7.stopped,
          r.cards.daily_ask.shown,
        ],
        'members',
      ]
    ),
    ['uses', (r) => [r.products.tarot.last7.used, r.products.tarot.last7.pressed], 'uses'],
    ['births', (r) => [r.products.tarot.last7.got, r.site.last7.checkout], 'births'],
    ['events', (r) => [r.products.calendar.yesterday.got, r.products.tarot.last7.signin], 'events'],
    ['cards', (r) => [r.cards.daily_ask.shown, r.cards.daily_ask.pressed], 'cards'],
    [
      'checkouts',
      (r) => [
        r.site.last7.checkout,
        r.products.tarot.last7.sold,
        // Who reached the payment window belongs to them, so without it their number would be too small.
        r.products.tarot.last7.pressed,
      ],
      'checkouts',
    ],
    [
      'products',
      (r) => [
        r.products.tarot.last7.checkout,
        r.unknownSales.last7,
        r.products.tarot.last7.pressed,
      ],
      'products',
    ],
    [
      'sales',
      (r) => [r.site.last7.sales, r.site.last7.buyers, r.site.last7.cents, r.unpricedSales.last7],
      'sales',
    ],
  ])('%s: is not known, and the rest still comes', async (part, missing) => {
    const r = await load({ [part]: away })
    expect(new Set(missing(r))).toEqual(new Set(['unread']))
    expect(r.site.last7.members).toBe(2)
    expect(r.windows.last7.from).toBe('2026-03-05T05:00:00.000Z')
  })

  it('members on their own', async () => {
    const r = await load({}, away)
    expect(r.site.last7).toMatchObject({ members: 'unread', visitors: 400 })
  })

  it('no list of admins: no number at all, and no further question', async () => {
    const { db, asked } = fakeDb({ admins: away })
    const r = await loadSalesReport(NOW, db)
    expect(asked).toEqual(['admins'])
    const numbers = [
      ...Object.values(r.site),
      ...SALES_PRODUCTS.flatMap((p) => Object.values(r.products[p])),
    ]
      .flatMap((steps) => Object.values(steps))
      .filter((n) => typeof n === 'number')
    expect(numbers).toEqual([])
    expect(r.leaks.tarot).toEqual({ kind: 'unread' })
    expect(r.daysWithoutSale).toBe('unread')
  })

  it('a question that hangs is given up, and so is a report that takes too long', async () => {
    vi.useFakeTimers()
    try {
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      const { db, asked } = fakeDb()
      const never: SalesDb = {
        ...db,
        $queryRaw: <T>(query: Prisma.Sql) =>
          query.text.includes('"User"') ? db.$queryRaw<T>(query) : new Promise<T>(() => {}),
      }
      const started = Date.now()
      const loading = loadSalesReport(NOW, never)
      await vi.runAllTimersAsync()
      const r = await loading
      expect(Date.now() - started).toBeLessThanOrEqual(40_000)
      expect(asked).toEqual(['admins'])
      expect(r.site.last7.visitors).toBe('unread')
      expect(r.leaks.tarot).toEqual({ kind: 'unread' })
      expect(warn).toHaveBeenCalledWith('[sales] not read', { part: 'sales', code: 'LATE' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('writes down the part and the code, never the values of a question', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    await load({ sales: away })
    expect(warn.mock.calls).toEqual([['[sales] not read', { part: 'sales', code: '42P01' }]])
  })
})
