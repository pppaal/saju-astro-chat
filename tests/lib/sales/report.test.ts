// The whole report over made-up answers of the database.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Prisma } from '@prisma/client'
import { logger } from '@/lib/logger'
import type { SalesDb } from '@/lib/sales/count'
import { loadSalesReport } from '@/lib/sales/report'
import { SALES_PRODUCTS, SALES_STEPS, SALES_WINDOWS, SITE_STEPS } from '@/lib/sales/types'

const { findPackRefunds } = vi.hoisted(() => ({ findPackRefunds: vi.fn() }))
vi.mock('@/lib/admin/packRefunds', () => ({ findPackRefunds }))

const NOW = new Date('2026-03-12T14:00:00.000Z')
const at = (day: string) => new Date(`2026-${day}:00.000Z`)
const row = (n: number) => ({ today: n, yesterday: n, last7: n, prev7: n, last28: n })
const born = at('01-01T00:00')

/** The questions, told apart by something only they say. */
const PARTS = {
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

const ANSWERS: Record<Part, unknown[]> = {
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

describe('what cannot be read', () => {
  it.each<[Part, (r: Awaited<ReturnType<typeof load>>) => unknown[], string]>([
    ['pages', (r) => [r.site.last7.visitors, r.products.tarot.last7.came, r.noSaleChance], 'pages'],
    ['pageMembers', (r) => [r.site.last7.visitors, r.products.tarot.last7.stopped], 'members'],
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
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[sales] not read', { part: 'sales', code: '42P01' })
  })
})
