// @vitest-environment node
// (node: the Request of happy-dom drops the cookie header.)
/**
 * GET /api/calendar/today: one day of the visitor's own calendar for the main screen.
 *
 * Locked here: the birth is checked like on /calendar (422, the engine never starts) · without one the
 * account counts (401, 422) · the day is the visitor's (vtz), or that of the birth place when they chose so
 * (dp_basis) · the answer holds a date, a mark and one sentence and nothing of the birth · nobody may cache
 * it · its counter is its own · the kill switch of the calendar counts here too.
 * That mark and sentence are the calendar's own: tests/app/calendar/todayAnswer.real.node.test.ts.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const STATUS_MAP: Record<string, number> = {
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  VALIDATION_ERROR: 422,
  INTERNAL_ERROR: 500,
}

const { guardOpts } = vi.hoisted(() => ({ guardOpts: [] as unknown[] }))
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any, opts: unknown) => {
    guardOpts.push(opts)
    return async (req: any, ...args: any[]) => {
      try {
        const result = await handler(req, { userId: null, ip: '127.0.0.1' }, ...args)
        if (result?.error) {
          const status = STATUS_MAP[result.error.code] || 500
          return NextResponse.json(
            { success: false, error: { ...result.error, status } },
            { status }
          )
        }
        return NextResponse.json({ success: true, data: result.data }, { status: 200 })
      } catch {
        return NextResponse.json(
          { success: false, error: { code: 'INTERNAL_ERROR', status: 500 } },
          { status: 500 }
        )
      }
    }
  }),
  createSimpleGuard: vi.fn((opts: any) => ({ ...opts })),
  apiSuccess: vi.fn((data: any) => ({ data })),
  apiError: vi.fn((code: string, message?: string, details?: unknown) => ({
    error: { code, message, details },
  })),
  ErrorCodes: {
    NOT_FOUND: 'NOT_FOUND',
    UNAUTHORIZED: 'UNAUTHORIZED',
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))

vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))

const getOrBuildNatalContext = vi.fn(async (_birth: unknown) => ({ natal: true }))
vi.mock('@/lib/calendar-engine/persistence', () => ({
  getOrBuildNatalContext: (b: unknown) => getOrBuildNatalContext(b),
  getOrBuildMonthCells: vi.fn(async () => []),
  getFocusDayCell: vi.fn(async () => null),
}))

const day = (iso: string, k: string, line: string) => ({ iso, k, line, lineParts: null, ev: null })
const loadPlainMonth = vi.fn(async (args: { ym: string }) => ({
  ym: args.ym,
  // Only the first day of the month is a good one, so that every other day looks ahead or back in vain.
  days: Array.from({ length: 31 }, (_, i) =>
    day(
      `${args.ym}-${String(i + 1).padStart(2, '0')}`,
      i === 0 ? 'good' : 'normal',
      i === 0 ? 'Ideas tend to flow.' : 'An even day.'
    )
  ),
}))
vi.mock('@/app/calendar/plainMonthServer', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/plainMonthServer')>()),
  loadPlainMonth: (a: { ym: string }) => loadPlainMonth(a),
}))

const loadSessionBirth = vi.fn(async (): Promise<unknown> => ({ kind: 'anonymous' }))
vi.mock('@/app/calendar/loadTierData', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/loadTierData')>()),
  loadSessionBirth: () => loadSessionBirth(),
}))

import { GET } from '@/app/api/calendar/today/route'

const BIRTH = {
  date: '1997-03-21',
  time: '14:30',
  gender: 'female',
  lat: '41.8781',
  lng: '-87.6298',
  tz: 'America/Chicago',
}

async function call(params: Record<string, string>, headers: Record<string, string> = {}) {
  const res: Response = await (GET as any)(
    new NextRequest(`http://localhost/api/calendar/today?${new URLSearchParams(params)}`, {
      headers,
    })
  )
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() }
}

describe('GET /api/calendar/today', () => {
  beforeEach(() => {
    vi.stubEnv('CALENDAR_V2', 'on')
    vi.useFakeTimers({ now: new Date('2027-01-01T05:30:00Z'), toFake: ['Date'] })
    loadPlainMonth.mockClear()
    loadSessionBirth.mockReset()
    loadSessionBirth.mockResolvedValue({ kind: 'anonymous' })
  })
  afterEach(() => vi.useRealTimers())

  it("answers with the visitor's day, mark and sentence, and nothing of the birth", async () => {
    // Half past midnight in New York is still last year in Chicago.
    const r = await call({ ...BIRTH, vtz: 'America/New_York' })
    expect(r.status).toBe(200)
    expect(r.body.data).toEqual({
      today: { date: '2027-01-01', kind: 'good', title: 'A good day', line: 'Ideas tend to flow.' },
    })
    expect(r.cache).toBe('private, no-store')
    expect(JSON.stringify(r.body)).not.toMatch(/1997|14:30|41\.87/)
  })

  it('counts the day where the visitor is, or where they were born when they chose that', async () => {
    expect((await call({ ...BIRTH, vtz: 'America/Chicago' })).body.data.today.date).toBe(
      '2026-12-31'
    )
    const chosen = await call({ ...BIRTH, vtz: 'America/New_York' }, { cookie: 'dp_basis=birth' })
    expect(chosen.body.data.today.date).toBe('2026-12-31')
  })

  it('names the next good day on a day without a mark, and keeps to its own sentence when there is none', async () => {
    const month = (days: unknown[]) => ({ ym: '2027-01', days }) as never
    loadPlainMonth.mockResolvedValueOnce(
      month([day('2027-01-01', 'normal', 'An even day.'), day('2027-01-07', 'good', 'Fine.')])
    )
    expect((await call({ ...BIRTH, vtz: 'America/New_York' })).body.data.today).toMatchObject({
      kind: 'plain',
      title: 'In-between day',
      line: 'Next good day: Thu, Jan 7.',
    })
    loadPlainMonth.mockResolvedValueOnce(month([day('2027-01-01', 'normal', 'An even day.')]))
    expect((await call({ ...BIRTH, vtz: 'America/New_York' })).body.data.today.line).toBe(
      'An even day.'
    )
  })

  it('checks the birth and the time zone before the engine starts', async () => {
    expect((await call({ ...BIRTH, date: '1997-13-40' })).status).toBe(422)
    expect((await call({ ...BIRTH, vtz: 'Mars/Olympus' })).status).toBe(422)
    expect(loadPlainMonth).not.toHaveBeenCalled()
  })

  it('without a birth in the address it asks the account', async () => {
    expect((await call({})).status).toBe(401)
    loadSessionBirth.mockResolvedValue({ kind: 'no-birth' })
    expect((await call({})).status).toBe(422)
    loadSessionBirth.mockResolvedValue({
      kind: 'ok',
      birth: { birthDate: '1988-08-08', timeZone: 'America/Denver' },
      timeUnknown: true,
    })
    expect((await call({ vtz: 'America/New_York' })).body.data.today.date).toBe('2027-01-01')
    expect(loadPlainMonth).toHaveBeenCalledTimes(1)
  })

  it('is off together with the calendar, and has a counter of its own', async () => {
    vi.stubEnv('CALENDAR_V2', 'off')
    expect((await call({ ...BIRTH })).status).toBe(404)
    expect(loadPlainMonth).not.toHaveBeenCalled()
    expect(guardOpts).toEqual([
      expect.objectContaining({ route: '/api/calendar/today', limit: 20, windowSeconds: 60 }),
    ])
  })
})
