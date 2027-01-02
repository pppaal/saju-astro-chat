/**
 * The facts of the example card are the facts of our own pages: thirty made-up people are put in through the same
 * doors a visitor uses (the loader of /2027, the routes behind /calendar, /compatibility/free and /tarot/daily), and
 * every number, date and mark on the card must be the one the page shows.
 *
 * @vitest-environment node
 */
import { NextRequest, NextResponse } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ get: () => undefined, set: () => undefined })),
}))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => true),
  cacheIncr: vi.fn(async () => 1),
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => null) }))
// only the version number of the ephemeris, which the test build does not have
vi.mock('@/lib/astrology/advanced/meta', () => ({ buildEngineMeta: (meta: unknown) => meta }))
// the doors stand open, the rooms are real
vi.mock('@/lib/api/middleware', async (original) => ({
  ...(await original<typeof import('@/lib/api/middleware')>()),
  withApiMiddleware:
    (handler: (req: unknown, ctx: unknown) => Promise<unknown>) => async (req: unknown) => {
      const result = await handler(req, {
        userId: null,
        session: null,
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: false,
        isPremium: false,
      })
      if (result instanceof Response) return result
      const { data, error } = result as { data?: unknown; error?: unknown }
      return NextResponse.json(error ? { success: false, error } : { success: true, data })
    },
}))

const { loadYearTeaser } = await import('@/app/2027/loadYearTeaser')
const { GET: monthRoute } = await import('@/app/api/calendar/month/route')
const { POST: sajuRoute } = await import('@/app/api/saju/route')
const { POST: skyRoute } = await import('@/app/api/astrology/route')
const { POST: coupleRoute } = await import('@/app/api/compatibility/report/route')
const { POST: dailyRoute } = await import('@/app/api/tarot/daily/route')
const { buildFreeCompatNarrative } = await import('@/lib/compatibility/freeReport/buildNarrative')
const { cardFacts, coupleFacts, madeUpPerson, monthFacts, yearFacts } =
  await import('@/lib/social/product/facts')
type Person = ReturnType<typeof madeUpPerson>

const NOW = new Date('2027-01-09T12:00:00Z')
const PEOPLE = Array.from({ length: 30 }, (_, i) => madeUpPerson(`test person ${i}`))
const name = (p: Person): string => `${p.birthDate} ${p.birthTime} ${p.city.name}`

const json = (path: string, body: unknown, headers: Record<string, string> = {}): NextRequest =>
  new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
const dataOf = async (res: Response): Promise<never> => {
  const body = (await res.json()) as { success?: boolean; data?: unknown }
  return (body.data ?? body) as never
}

const pillarOf = (saju: Record<string, unknown>, k: 'year' | 'month' | 'day' | 'time') => {
  const named = (o: unknown): string => String((o as { name?: string } | undefined)?.name ?? '')
  const p = (saju[`${k}Pillar`] ?? (saju.pillars as Record<string, unknown>)?.[k]) as
    | { heavenlyStem?: unknown; earthlyBranch?: unknown }
    | undefined
  return { stem: named(p?.heavenlyStem), branch: named(p?.earthlyBranch) }
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})
afterAll(() => {
  vi.useRealTimers()
})

describe('made-up people', () => {
  it('the same word makes the same person, and thirty words make thirty people', () => {
    expect(madeUpPerson('test person 3')).toEqual(PEOPLE[3])
    expect(new Set(PEOPLE.map(name)).size).toBe(30)
  })

  it('are grown-ups with a clear animal, born at a time and in a city every page takes', () => {
    for (const p of PEOPLE) {
      const [y, m, d] = p.birthDate.split('-').map(Number)
      expect(2027 - y).toBeGreaterThanOrEqual(24)
      expect(m).toBeGreaterThanOrEqual(3)
      expect(d).toBeLessThanOrEqual(28)
      expect(p.birthTime).toMatch(/^(0[5-9]|1\d|2[01]):[0-5][05]$/)
      // her shirt carries the number 2026
      expect(p.animal).not.toBe('horse')
    }
    expect(new Set(PEOPLE.map((p) => p.animal)).size).toBeGreaterThan(7)
  })
})

// The real calculation, thirty times per page: about a minute, more on a busy machine.
describe('the facts equal the page for thirty made-up people', { timeout: 300_000 }, () => {
  it('2027: how many, when the first weeks are, and which months are locked', async () => {
    for (const p of PEOPLE) {
      const facts = await yearFacts(p, NOW)
      const page = await loadYearTeaser(
        {
          date: p.birthDate,
          time: p.birthTime,
          tu: '0',
          lat: String(p.city.latitude),
          lng: String(p.city.longitude),
          tz: p.city.timeZone,
          gender: p.gender,
          vtz: p.city.timeZone,
        },
        NOW
      )
      if (page.kind !== 'ok') throw new Error(`${name(p)}: ${page.kind}`)
      const first = page.preview.first
      if (!facts) {
        expect(first, name(p)).toBeFalsy()
        continue
      }
      expect(facts.count, name(p)).toBe(page.preview.count)
      expect({ from: facts.first.from, to: facts.first.to }, name(p)).toEqual({
        from: first?.from,
        to: first?.to,
      })
      expect(facts.weeks.filter((w) => w.free)).toHaveLength(1)
      expect(facts.weeks).toHaveLength(page.preview.counts.more + 1)
    }
  })

  it('calendar: every mark of the month, the best day, its name and the counts', async () => {
    let seen = 0
    for (const p of PEOPLE) {
      const facts = await monthFacts(p, '2027-01', NOW)
      const q = new URLSearchParams({
        ym: '2027-01',
        date: p.birthDate,
        time: p.birthTime,
        tu: '0',
        lat: String(p.city.latitude),
        lng: String(p.city.longitude),
        tz: p.city.timeZone,
        gender: p.gender,
        vtz: p.city.timeZone,
      })
      const res = await monthRoute(new NextRequest(`http://localhost:3000/api/calendar/month?${q}`))
      const page = (await dataOf(res)) as unknown as {
        month?: unknown
        name: string
        firstDow: number
        days: Array<{
          d: number
          k: string
          acts?: { title?: string; kind?: string; side?: string }
        }>
      }
      const month = (page.month ?? page) as typeof page
      const best = month.days.find((d) => d.k === 'best')
      if (!facts) {
        // no best day with a kind of its own that says "do": the page has none either
        const kind = best?.acts?.kind
        expect(kind && kind !== 'any' && best.acts?.side === 'do', name(p)).toBeFalsy()
        continue
      }
      seen++
      expect(facts.name).toBe(month.name)
      expect(facts.firstDow).toBe(month.firstDow)
      expect(facts.best, name(p)).toEqual({
        day: best?.d,
        kind: best?.acts?.kind,
        title: best?.acts?.title,
      })
      const letter: Record<string, string> = { best: 'b', good: 'g', easy: 'e' }
      expect(facts.marks.join(''), name(p)).toBe(month.days.map((d) => letter[d.k] ?? '-').join(''))
      expect(facts.good).toBe(month.days.filter((d) => d.k === 'good').length)
      expect(facts.easy).toBe(month.days.filter((d) => d.k === 'easy').length)
    }
    expect(seen).toBeGreaterThan(20)
  })

  it('couple: the number, its name, and what lifts it or weighs on it', async () => {
    for (let i = 0; i < PEOPLE.length; i++) {
      const [a, b] = [PEOPLE[i], PEOPLE[(i + 7) % PEOPLE.length]]
      const one = async (p: Person) => {
        const saju = await sajuRoute(
          json('/api/saju', {
            birthDate: p.birthDate,
            birthTime: p.birthTime,
            birthTimeUnknown: false,
            gender: p.gender,
            calendarType: 'solar',
            timezone: p.city.timeZone,
            latitude: p.city.latitude,
            longitude: p.city.longitude,
          }) as never
        )
        const sky = await skyRoute(
          json('/api/astrology', {
            date: p.birthDate,
            time: p.birthTime,
            latitude: p.city.latitude,
            longitude: p.city.longitude,
            timeZone: p.city.timeZone,
          }) as never
        )
        const birthChart = (await dataOf(saju as Response)) as Record<string, unknown>
        const skyBody = (await dataOf(sky as Response)) as unknown
        return {
          // what the page takes out of the two answers (compatibility/free/page.tsx)
          pillars: (['year', 'month', 'day', 'time'] as const).map((k) => pillarOf(birthChart, k)),
          sky: (skyBody as { chartData?: unknown }).chartData ?? skyBody,
        }
      }
      const [x, y] = [await one(a), await one(b)]
      expect(x.pillars.map((c) => c.stem + c.branch).join(' '), name(a)).toMatch(
        /^(\S{2} ){3}\S{2}$/
      )
      expect(x.sky, name(a)).toBeTruthy()
      const report = await dataOf(
        (await coupleRoute(
          json('/api/compatibility/report', {
            astroA: x.sky,
            astroB: y.sky,
            pillarsA: x.pillars,
            pillarsB: y.pillars,
            timeUnknownA: false,
            timeUnknownB: false,
            cityUnknownA: false,
            cityUnknownB: false,
            genderA: a.gender,
            genderB: b.gender,
            lang: 'en',
          }) as never
        )) as Response
      )
      const page = buildFreeCompatNarrative(report, { labelA: 'A', labelB: 'B', lang: 'en' })
      const facts = await coupleFacts(a, b, NOW)
      expect(facts, `${name(a)} + ${name(b)}`).toEqual({
        score: page.overallScore,
        grade: page.overallGrade,
        lifts: page.scoreDrivers?.lifts,
        weighs: page.scoreDrivers?.weighs,
      })
    }
  })

  it('card of the day: the card the page draws for this visitor today', async () => {
    for (let i = 0; i < PEOPLE.length; i++) {
      const visitor = `example-visitor-${i}-0123456789`
      const res = (await dailyRoute(
        json(
          '/api/tarot/daily',
          {},
          { 'x-dp-guest': visitor, 'x-dp-tz': 'America/New_York' }
        ) as never
      )) as Response
      const page = (await dataOf(res)) as unknown as {
        reading: { date: string; card: { name: string; isReversed: boolean } }
      }
      const facts = cardFacts(`g:${visitor}`, page.reading.date)
      expect(facts.name).toBe(page.reading.card.name)
      expect(facts.reversed).toBe(page.reading.card.isReversed)
      expect(facts.keywords).toHaveLength(3)
    }
  })
})
