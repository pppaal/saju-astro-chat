// What goes into the questions and what is made of the answers. That the questions themselves count right was proven
// on a real Postgres with made-up rows; here stands what must never fall out of them.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Prisma } from '@prisma/client'
import {
  countCame,
  countEvents,
  countUses,
  fillProducts,
  joinKnown,
  pieceOf,
  readAdmins,
  readCheckouts,
  readOlderSale,
  readPackSales,
  readSignedIn,
  type Known,
  type SalesDb,
  type Use,
} from '@/lib/sales/count'
import { salesWindows } from '@/lib/sales/windows'

const { findPackRefunds } = vi.hoisted(() => ({ findPackRefunds: vi.fn() }))
vi.mock('@/lib/admin/packRefunds', () => ({ findPackRefunds }))
vi.mock('@/lib/auth/admin', () => ({ getAdminEmails: () => new Set(['admin@example.test']) }))

const w = salesWindows(new Date('2026-03-12T14:00:00.000Z'))
const at = (day: string) => new Date(`2026-03-${day}:00.000Z`)
const nobody: Known = { members: new Map(), admins: new Set() }

/** Gives the answers one after the other and remembers the questions. */
function fakeDb(...answers: unknown[][]) {
  const asked: { text: string; values: unknown[] }[] = []
  const db: SalesDb = {
    $queryRaw: async <T>(query: Prisma.Sql) => {
      asked.push({ text: query.text.replace(/\s+/g, ' '), values: query.values })
      return (answers.shift() ?? []) as T
    },
    user: { count: async () => 0 },
  }
  return { db, asked }
}

beforeEach(() => {
  findPackRefunds.mockReset().mockResolvedValue(new Map())
})

describe('who is who', () => {
  it('finds admins by role and by address', async () => {
    const { db, asked } = fakeDb([{ id: 'made-up-admin' }])
    expect(await readAdmins(db)).toEqual(['made-up-admin'])
    expect(asked[0].text).toContain(`"role" IN ('admin', 'superadmin') OR lower("email")`)
    expect(asked[0].values).toEqual([['admin@example.test']])
  })

  it('knows the member behind a mark, and leaves a device with an admin out as a whole', async () => {
    const { db } = fakeDb([
      { visitorId: 'm1', userId: 'a' },
      { visitorId: 'm1', userId: 'b' },
      { visitorId: 'm2', userId: 'boss' },
      { visitorId: 'm2', userId: 'c' },
    ])
    const known = await readSignedIn(db, 'PageView', w.last28, ['boss'])
    expect(known.admins).toEqual(new Set(['m2']))
    expect(known.members.get('m1')).toBe('a')
  })

  it('joins what pages and events know', () => {
    const joined = joinKnown(
      { members: new Map([['m1', 'a']]), admins: new Set() },
      { members: new Map([['m2', 'b']]), admins: new Set(['m3']) }
    )
    expect([...joined.members.keys()].sort()).toEqual(['m1', 'm2'])
    expect(joined.admins.has('m3')).toBe(true)
  })
})

describe('people on pages', () => {
  const row = { today: 1n, yesterday: 2n, last7: 3n, prev7: 4n, last28: 5n }

  it('counts persons, without robots and without admin devices', async () => {
    const { db, asked } = fakeDb([
      { site: 1, product: null, ...row },
      { site: 0, product: null, ...row },
      { site: 0, product: 'tarot', ...row, last28: 2n },
    ])
    const known: Known = { members: new Map([['m1', 'a']]), admins: new Set(['m2']) }
    const counts = await countCame(db, w, known)
    expect(counts.visitors.last28).toBe(5)
    expect(counts.came.tarot.last28).toBe(2)
    // Read, and nobody was there: that is a zero.
    expect(counts.came.year.last28).toBe(0)
    const [{ text, values }] = asked
    expect(text).toContain(`COALESCE(p."userId", k."userId", p."visitorId") AS "who"`)
    expect(text).toContain(`COUNT(DISTINCT "who")`)
    expect(text).toContain(`p."device" IS DISTINCT FROM 'bot'`)
    expect(text).toMatch(/COALESCE\(p\."visitorId", ''\) <> ALL\(/)
    expect(values).toContainEqual(['m2'])
    expect(asked).toHaveLength(1)
  })

  it('does not take a missing answer for a zero', async () => {
    await expect(countCame(fakeDb([]).db, w, nobody)).rejects.toThrow()
    const broken = [{ site: 1, product: null, ...row, last7: null }]
    await expect(countCame(fakeDb(broken).db, w, nobody)).rejects.toThrow()
  })
})

describe('uses', () => {
  const uses: Use[] = [
    { userId: 'a', product: 'tarot', piece: 4, paid: false },
    { userId: 'a', product: 'tarot', piece: 3, paid: true },
    { userId: 'b', product: 'tarot', piece: 2, paid: false },
    { userId: 'b', product: 'year', piece: 5, paid: true },
  ]

  it('count a person once per window, and bought credits apart', () => {
    expect(countUses(uses, 'tarot')).toEqual({
      today: 0,
      yesterday: 1,
      last7: 1,
      prev7: 1,
      last28: 2,
    })
    expect(countUses(uses, 'tarot', true)).toMatchObject({ yesterday: 0, last7: 1, last28: 1 })
    expect(countUses(uses, 'year')).toMatchObject({ today: 1, last28: 0 })
  })
})

describe('events', () => {
  const ask = async (...later: Parameters<typeof countEvents>[3]) => {
    const { db, asked } = fakeDb([])
    return { counts: await countEvents(db, w, nobody, later), ...asked[0] }
  }

  it('everybody at a later step is among the people who went on', async () => {
    const { counts, text, values } = await ask(
      { who: 'a', product: 'tarot', piece: 4 },
      { who: 'guest', product: 'counselor', piece: 2 }
    )
    expect(text).toContain(`UNION SELECT "who", "product", "piece", 'pressed' FROM unnest(`)
    expect(values).toContainEqual(['a', 'guest'])
    expect(values).toContainEqual(['tarot', 'counselor'])
    expect(values).toContainEqual([4, 2])
    // Read, and nobody was there.
    expect(counts.tarot.signin.last7).toBe(0)
  })

  it('a sign-in window that opens by itself on the page of a report is nobody going on', async () => {
    const { text, values } = await ask()
    expect(text).toMatch(/AND NOT \(e\."type" = \$\d+ AND COALESCE\(e\."path", ''\) ~ \$\d+\)/)
    const own = values.find((v) => typeof v === 'string' && v.startsWith('^/year-report'))
    expect('/year-report/abc').toMatch(new RegExp(String(own)))
    expect('/year-report').toMatch(new RegExp(String(own)))
    expect('/2027').not.toMatch(new RegExp(String(own)))
  })

  it('tells who did not sign in from who cannot be followed: another browser, or the end of the UTC day', async () => {
    const { text } = await ask()
    expect(text).toContain(`OVER (PARTITION BY "who") AS "lost"`)
    expect(text).toContain(`date_trunc('day', e."createdAt") + interval '23 hours 30 minutes'`)
    expect(text).toMatch(/\('stopped', "type" = \$\d+ AND "noAccount" AND NOT "lost"\)/)
    expect(text).toMatch(/\('unclear', "type" = \$\d+ AND "noAccount" AND "lost"\)/)
  })

  it('a moment falls into one piece of the time, or into none', () => {
    // 12 March, 10 in the morning in New York.
    expect(pieceOf(w, at('12T13:00'))).toBe(5)
    expect(pieceOf(w, at('11T20:00'))).toBe(4)
    expect(pieceOf(w, at('05T12:00'))).toBe(3)
    expect(pieceOf(w, at('05T04:59'))).toBe(2)
    expect(pieceOf(w, new Date('2026-02-12T05:00:00Z'))).toBe(1)
    expect(pieceOf(w, new Date('2026-02-12T04:59:59Z'))).toBeNull()
    expect(pieceOf(w, at('12T14:00'))).toBeNull()
  })
})

describe('payment windows', () => {
  const known: Known = {
    members: new Map([
      ['mon', 'a'],
      ['tue', 'a'],
      ['other', 'b'],
    ]),
    admins: new Set(),
  }

  it('belong to the page they opened on, or to the product page seen last before', async () => {
    const { db, asked } = fakeDb(
      [
        { at: at('10T12:00'), visitorId: 'tue', userId: 'a', path: '/2027' },
        { at: at('10T13:00'), visitorId: 'tue', userId: null, path: '/pricing' },
        { at: at('10T14:00'), visitorId: 'guest', userId: null, path: '/pricing' },
      ],
      [
        { i: 1, path: '/calendar', at: at('09T20:00') },
        { i: 1, path: '/tarot', at: at('10T12:50') },
      ]
    )
    const placed = await fillProducts(db, await readCheckouts(db, w, known))
    expect(placed.map((c) => [c.who, c.product])).toEqual([
      ['a', 'year'],
      ['a', 'tarot'],
      ['guest', null],
    ])
    // Asked only about the two open ones, under every mark of that person.
    expect(asked[1].values).toContainEqual([1, 1, 2])
    expect(asked[1].values).toContainEqual(['mon', 'tue', 'guest'])
    expect(asked[1].text).toContain(`interval '24 hours'`)
  })

  it('ask nothing more when every one has its page', async () => {
    const { db, asked } = fakeDb([
      { at: at('10T12:00'), visitorId: 'x', userId: 'a', path: '/2027' },
    ])
    await fillProducts(db, await readCheckouts(db, w, known))
    expect(asked).toHaveLength(1)
  })
})

describe('sales', () => {
  const pack = (payment: string, day = '10T12:00') => ({
    payment,
    at: at(day),
    userId: 'a',
    credits: 12,
  })

  it('are paid packs, without refunds, gifts, sign-up credits and admins', async () => {
    findPackRefunds.mockResolvedValue(new Map([['made_up_back', {}]]))
    const { db, asked } = fakeDb([pack('made_up_kept'), pack('made_up_back')])
    expect(await readPackSales(db, w, ['boss'])).toHaveLength(1)
    expect(findPackRefunds).toHaveBeenCalledWith({ paymentIds: ['made_up_kept', 'made_up_back'] })
    expect(asked[0].text).toContain(`"stripePaymentId" IS NOT NULL AND "source" = 'purchase'`)
    expect(asked[0].values).toContainEqual(['boss'])
  })

  it('cannot be told when the refunds cannot be read', async () => {
    findPackRefunds.mockRejectedValue(new Error('away'))
    await expect(readPackSales(fakeDb([pack('made_up')]).db, w, [])).rejects.toThrow()
  })

  it('are looked for further back, page by page, past refunded ones', async () => {
    const page = Array.from({ length: 50 }, (_, i) => pack(`made_up_${i}`, '01T12:00'))
    findPackRefunds.mockResolvedValueOnce(new Map(page.map((p) => [p.payment, {}])))
    const { db, asked } = fakeDb(page, [pack('made_up_old', '01T10:00')])
    expect(await readOlderSale(db, w, [])).toEqual(at('01T10:00'))
    expect(asked[1].values.slice(-2)).toEqual([50, 50])
    expect(await readOlderSale(fakeDb([]).db, w, [])).toBeNull()
  })
})
