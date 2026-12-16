// @vitest-environment node
// (node: happy-dom 의 Request 는 cookie 헤더를 금지 헤더로 버린다 — 쿠키 경로 테스트에 필요.)
/**
 * GET /api/calendar/month — 쉬운 달력(CALENDAR_V2)이 다른 달로 이동할 때.
 *
 * 잠그는 것: ym 형식 검사(422) · 생일 override 는 페이지와 같은 zod 검사(422, 엔진 미호출) ·
 * override 가 없으면 세션 본명(익명 401 · 본명 미입력 422) · 출생지 존 기준 오늘이 든 달 ±12달만
 * (밖이면 422 month_out_of_range) · 성공 응답엔 PlainMonth 만(출생 정보 없음).
 * 하루 기준(date basis): vtz 는 엄격히 검사(422 invalid_time_zone) · 없으면 dp_basis · dp_tz 쿠키 →
 * x-vercel-ip-timezone → 태어난 곳. 검사에 걸린 값은 엔진 · 캐시 키에 닿지 않는다.
 * 플래그는 기본 켜짐 — 'off' · '0' · 'false' 만 404(킬 스위치).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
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

const loadPlainMonth = vi.fn(async (args: { ym: string }) => ({ ym: args.ym, days: [] }))
vi.mock('@/app/calendar/plainMonthServer', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/plainMonthServer')>()),
  loadPlainMonth: (a: { ym: string }) => loadPlainMonth(a),
}))

const loadSessionBirth = vi.fn(async (): Promise<unknown> => ({ kind: 'anonymous' }))
vi.mock('@/app/calendar/loadTierData', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/loadTierData')>()),
  loadSessionBirth: () => loadSessionBirth(),
}))

import { GET } from '@/app/api/calendar/month/route'
import { addMonths } from '@/lib/calendar-engine/plain/plainWords'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'

const OVERRIDE = {
  date: '1997-03-21',
  time: '14:30',
  gender: 'female',
  lat: '41.8781',
  lng: '-87.6298',
  tz: 'America/Chicago',
}
const t = getNowInTimezone('America/Chicago', new Date())
const TODAY_YM = formatDateString(t.year, t.month, t.day).slice(0, 7)

async function call(params: Record<string, string>, headers: Record<string, string> = {}) {
  const qs = new URLSearchParams(params).toString()
  const res = await (GET as any)(
    new NextRequest(`http://localhost/api/calendar/month?${qs}`, { headers })
  )
  return { status: res.status as number, body: await res.json() }
}

describe('GET /api/calendar/month', () => {
  beforeEach(() => {
    vi.stubEnv('CALENDAR_V2', 'on')
    getOrBuildNatalContext.mockClear()
    loadPlainMonth.mockClear()
    loadSessionBirth.mockReset()
    loadSessionBirth.mockResolvedValue({ kind: 'anonymous' })
  })

  it('answers 404 under the kill switch (off / 0 / false), before any parsing or engine work', async () => {
    for (const v of ['off', '0', 'false', ' OFF ']) {
      vi.stubEnv('CALENDAR_V2', v)
      const r = await call({ ym: TODAY_YM, ...OVERRIDE })
      expect(r.status).toBe(404)
    }
    expect(loadPlainMonth).not.toHaveBeenCalled()
    expect(loadSessionBirth).not.toHaveBeenCalled()
  })

  it('is on by default (unset or empty CALENDAR_V2)', async () => {
    for (const v of ['', 'anything']) {
      vi.stubEnv('CALENDAR_V2', v)
      const r = await call({ ym: TODAY_YM, ...OVERRIDE })
      expect(r.status).toBe(200)
    }
    expect(loadPlainMonth).toHaveBeenCalledTimes(2)
  })

  it('is rate limited like the day route (20 per minute)', () => {
    expect(guardOpts[0]).toMatchObject({
      route: '/api/calendar/month',
      limit: 20,
      windowSeconds: 60,
    })
  })

  it('rejects a missing or malformed ym with 422 before any engine work', async () => {
    for (const ym of ['', '2026-13', '2026-1', 'abc', '2026-00']) {
      const r = await call({ ...OVERRIDE, ym })
      expect(r.status).toBe(422)
      expect(r.body.error.message).toBe('invalid_month')
    }
    expect(getOrBuildNatalContext).not.toHaveBeenCalled()
    expect(loadPlainMonth).not.toHaveBeenCalled()
  })

  it('rejects a bad birth override with 422 (same zod rules as the page)', async () => {
    const r = await call({ ...OVERRIDE, date: '1850-01-01', ym: TODAY_YM })
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe('invalid_birth_override')
    expect(loadPlainMonth).not.toHaveBeenCalled()
  })

  it('needs a login when there is no override', async () => {
    const r = await call({ ym: TODAY_YM })
    expect(r.status).toBe(401)
    expect(r.body.error.message).toBe('login_required')
  })

  it('asks for a birth profile when the signed-in user has none', async () => {
    loadSessionBirth.mockResolvedValue({ kind: 'no-birth' })
    const r = await call({ ym: TODAY_YM })
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe('birth_profile_incomplete')
  })

  it('only serves months within 12 of the birthplace-zone today', async () => {
    const far = await call({ ...OVERRIDE, ym: addMonths(TODAY_YM, 13) })
    expect(far.status).toBe(422)
    expect(far.body.error.message).toBe('month_out_of_range')
    const past = await call({ ...OVERRIDE, ym: addMonths(TODAY_YM, -13) })
    expect(past.status).toBe(422)
    expect(loadPlainMonth).not.toHaveBeenCalled()
  })

  it('returns only the plain month for an override (no birth details in the body)', async () => {
    const ym = addMonths(TODAY_YM, 1)
    const r = await call({ ...OVERRIDE, ym })
    expect(r.status).toBe(200)
    expect(r.body.data).toEqual({ month: { ym, days: [] } })
    expect(JSON.stringify(r.body)).not.toContain('1997')
    expect(loadPlainMonth).toHaveBeenCalledTimes(1)
    const args = loadPlainMonth.mock.calls[0][0] as any
    expect(args.ym).toBe(ym)
    expect(args.locale).toBe('en')
    expect(args.birth).toMatchObject({ birthDate: '1997-03-21', timeZone: 'America/Chicago' })
  })

  it('uses the session birth when signed in', async () => {
    loadSessionBirth.mockResolvedValue({
      kind: 'ok',
      birth: {
        birthDate: '1990-07-04',
        birthTime: '09:15',
        gender: 'male',
        latitude: 40.7128,
        longitude: -74.006,
        timeZone: 'America/New_York',
      },
      timeUnknown: true,
    })
    const r = await call({ ym: TODAY_YM })
    expect(r.status).toBe(200)
    const args = loadPlainMonth.mock.calls[0][0] as any
    expect(args.birth.timeZone).toBe('America/New_York')
    expect(args.timeUnknown).toBe(true)
  })
  describe('date basis (which clock counts the days)', () => {
    const dayZoneOf = () => (loadPlainMonth.mock.calls.at(-1)![0] as any).dayZone

    it('rejects a vtz that is not an exact IANA zone with 422 and no engine work', async () => {
      for (const vtz of [
        '',
        'america/los_angeles',
        '+05:00',
        'UTC+9',
        '../etc/passwd',
        'America/Los Angeles',
        'Not/AZone',
        `America/${'x'.repeat(80)}`,
      ]) {
        const r = await call({ ...OVERRIDE, ym: TODAY_YM, vtz })
        expect(r.status, vtz).toBe(422)
        expect(r.body.error.message).toBe('invalid_time_zone')
      }
      expect(getOrBuildNatalContext).not.toHaveBeenCalled()
      expect(loadPlainMonth).not.toHaveBeenCalled()
    })

    it('counts days in the vtz the page used, canonicalizing old names', async () => {
      await call({ ...OVERRIDE, ym: TODAY_YM, vtz: 'America/Los_Angeles' })
      expect(dayZoneOf()).toBe('America/Los_Angeles')
      await call({ ...OVERRIDE, ym: TODAY_YM, vtz: 'US/Pacific' })
      expect(dayZoneOf()).toBe('America/Los_Angeles')
      // vtz wins over cookies (the page that asked already decided).
      await call({ ...OVERRIDE, ym: TODAY_YM, vtz: 'Asia/Seoul' }, { cookie: 'dp_tz=Europe/Paris' })
      expect(dayZoneOf()).toBe('Asia/Seoul')
    })

    it('without vtz reads the dp_tz cookie, then the IP zone header, then the birthplace', async () => {
      await call({ ...OVERRIDE, ym: TODAY_YM }, { cookie: 'dp_tz=America%2FLos_Angeles' })
      expect(dayZoneOf()).toBe('America/Los_Angeles')
      await call(
        { ...OVERRIDE, ym: TODAY_YM },
        { cookie: 'dp_tz=Not%2FAZone', 'x-vercel-ip-timezone': 'Europe/Paris' }
      )
      expect(dayZoneOf()).toBe('Europe/Paris')
      await call(
        { ...OVERRIDE, ym: TODAY_YM },
        { cookie: 'dp_tz=..%2F..%2Fx', 'x-vercel-ip-timezone': 'Mars/Olympus_Mons' }
      )
      expect(dayZoneOf()).toBe('America/Chicago')
      await call({ ...OVERRIDE, ym: TODAY_YM })
      expect(dayZoneOf()).toBe('America/Chicago')
    })

    it('dp_basis=birth keeps the birthplace clock even when the viewer is elsewhere', async () => {
      await call(
        { ...OVERRIDE, ym: TODAY_YM },
        { cookie: 'dp_tz=America%2FLos_Angeles; dp_basis=birth' }
      )
      expect(dayZoneOf()).toBe('America/Chicago')
      // Any other value is the default (where you are now).
      await call(
        { ...OVERRIDE, ym: TODAY_YM },
        { cookie: 'dp_tz=America%2FLos_Angeles; dp_basis=BIRTH' }
      )
      expect(dayZoneOf()).toBe('America/Los_Angeles')
    })
  })
})
