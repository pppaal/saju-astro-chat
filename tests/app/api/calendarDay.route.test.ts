/**
 * GET /api/calendar/day — 생일 override 쿼리 검증(QA PMS-4).
 *
 * override 쿼리는 페이지와 같은 zod 검사(parseBirthOverrideQuery: 공용 dateSchema 1900..올해 ·
 * latitude/longitude 범위 · IANA 타임존 · 길이 제한)를 거친다. 검사에 걸리면 422 이고 엔진은
 * 부르지 않는다 — 예전엔 date=1850-01-01 이 절입표 RangeError 로 500 이 됐다.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const STATUS_MAP: Record<string, number> = {
  UNAUTHORIZED: 401,
  VALIDATION_ERROR: 422,
  INTERNAL_ERROR: 500,
}

vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any) => {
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
    UNAUTHORIZED: 'UNAUTHORIZED',
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))

vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))

const getOrBuildNatalContext = vi.fn(async (..._args: unknown[]) => ({ natal: true }))
const getOrBuildMonthCells = vi.fn(async (..._args: unknown[]) => [])
const getFocusDayCell = vi.fn(async (..._args: unknown[]) => null)
vi.mock('@/lib/calendar-engine/persistence', () => ({
  getOrBuildNatalContext: (...a: unknown[]) => getOrBuildNatalContext(...a),
  getOrBuildMonthCells: (...a: unknown[]) => getOrBuildMonthCells(...a),
  getFocusDayCell: (...a: unknown[]) => getFocusDayCell(...a),
}))
const assembleDayTier = vi.fn(async (_input: unknown) => ({ date: '11-24' }))
vi.mock('@/app/calendar/assembleDayTier', () => ({
  assembleDayTier: (input: unknown) => assembleDayTier(input),
}))
vi.mock('@/app/calendar/loadTierData', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/loadTierData')>()),
  loadSessionBirth: vi.fn(async () => ({ kind: 'anonymous' })),
}))

import { GET } from '@/app/api/calendar/day/route'

/** 오늘(UTC) — 라우트는 오늘 ±370일만 받는다. */
const TODAY = new Date().toISOString().slice(0, 10)
const BASE = { day: TODAY, date: '1997-03-21', time: '14:30', gender: 'female' }

async function call(params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString()
  const res = await (GET as any)(new NextRequest(`http://localhost/api/calendar/day?${qs}`))
  return { status: res.status as number, body: await res.json() }
}

describe('GET /api/calendar/day — override 쿼리 zod 검증(422, 500 아님)', () => {
  beforeEach(() => {
    getOrBuildNatalContext.mockClear()
  })

  it.each([
    ['1850 출생(절입표 범위 밖)', { date: '1850-01-01' }],
    ['미래 연도', { date: '2999-01-01' }],
    // 감사 ui-run-08 — 올해 안이지만 아직 오지 않은 출생일(연도 검사만으론 통과했다).
    [
      '아직 오지 않은 날짜',
      { date: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) },
    ],
    ['없는 날짜', { date: '1997-02-30' }],
    ['깨진 날짜 형식', { date: 'nope' }],
    ['위도 범위 밖', { lat: '999', lng: '126.978' }],
    ['경도 범위 밖', { lat: '37.5', lng: '-181' }],
    ['숫자가 아닌 좌표', { lat: 'abc', lng: '126.978' }],
    ['없는 타임존', { tz: 'Mars/Olympus_Mons' }],
    ['깨진 시각', { time: '25:99' }],
    ['너무 긴 성별 값', { gender: 'g'.repeat(17) }],
  ])('%s → 422 invalid_birth_override, 엔진 미호출', async (_label, patch) => {
    const { status, body } = await call({ ...BASE, ...patch })
    expect(status).toBe(422)
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.message).toBe('invalid_birth_override')
    expect(Array.isArray(body.error.details)).toBe(true)
    expect(getOrBuildNatalContext).not.toHaveBeenCalled()
  })

  // R-CC-2 — 앱이 만든 링크(BirthInfoModal 은 이름 64자까지)가 422 로 막히면 일별 보기가 영영 안 열린다.
  it.each([
    ['41자 이름', { name: 'x'.repeat(41) }],
    ['64자 이름', { name: 'x'.repeat(64) }],
    ['아주 긴 이름', { name: 'x'.repeat(200) }],
    ['100자 넘는 장소', { place: 'y'.repeat(130) }],
  ])('표시용 필드가 길어도(%s) 200 — 잘라서 받는다', async (_label, patch) => {
    const { status } = await call({ ...BASE, ...patch })
    expect(status).toBe(200)
    expect(getOrBuildNatalContext).toHaveBeenCalled()
  })

  it('잘못된 day 는 그대로 422 invalid_day', async () => {
    const { status, body } = await call({ ...BASE, day: '2026-02-31' })
    expect(status).toBe(422)
    expect(body.error.message).toBe('invalid_day')
  })

  it('정상 override(빈 좌표 = 출생지 미상 포함) → 200, 엔진에 검사된 본명이 간다', async () => {
    const ok = await call({
      ...BASE,
      lat: '37.5665',
      lng: '126.978',
      tz: 'Asia/Seoul',
      name: 'Sam',
      place: 'Seoul',
    })
    expect(ok.status).toBe(200)
    // 이 브랜치의 라우트는 일 티어를 { day } 로 돌려준다(화면이 DayTier 를 갈아끼운다).
    expect(ok.body.data.day).toEqual({ date: '11-24' })
    expect(getOrBuildNatalContext).toHaveBeenLastCalledWith(
      expect.objectContaining({
        birthDate: '1997-03-21',
        birthTime: '14:30',
        latitude: 37.5665,
        longitude: 126.978,
        timeZone: 'Asia/Seoul',
        birthCityUnknown: false,
      }),
      expect.anything()
    )

    const blank = await call({ ...BASE, lat: '', lng: '' })
    expect(blank.status).toBe(200)
    expect(getOrBuildNatalContext).toHaveBeenLastCalledWith(
      expect.objectContaining({ birthCityUnknown: true }),
      expect.anything()
    )
  })

  it('override 가 없으면 세션 본명 — 익명은 401', async () => {
    const { status } = await call({ day: TODAY })
    expect(status).toBe(401)
    expect(getOrBuildNatalContext).not.toHaveBeenCalled()
  })
  describe('GET /api/calendar/day — vtz (date basis)', () => {
    beforeEach(() => {
      getOrBuildMonthCells.mockClear()
      getFocusDayCell.mockClear()
      assembleDayTier.mockClear()
    })
    const SEOUL = { ...BASE, lat: '37.5665', lng: '126.978', tz: 'Asia/Seoul' }

    it('rejects a vtz that is not an exact IANA zone with 422 and no engine work', async () => {
      for (const vtz of ['', 'asia/seoul', '+09:00', '../x', 'Not/AZone']) {
        const r = await call({ ...SEOUL, vtz })
        expect(r.status, vtz).toBe(422)
        expect(r.body.error.message).toBe('invalid_time_zone')
      }
      expect(getOrBuildMonthCells).not.toHaveBeenCalled()
    })

    it('without vtz (or with the birth zone) counts days where the person was born', async () => {
      for (const extra of [{}, { vtz: 'Asia/Seoul' }]) {
        getOrBuildMonthCells.mockClear()
        const r = await call({ ...SEOUL, ...extra })
        expect(r.status).toBe(200)
        expect(getOrBuildMonthCells.mock.calls[0][4]).toEqual({ includeEvidence: false })
        expect(getFocusDayCell.mock.calls.at(-1)![2]).toBeUndefined()
        expect(assembleDayTier.mock.calls.at(-1)![0]).not.toHaveProperty('cell')
      }
    })

    it('a different vtz counts days at that zone (cell location from tzdata)', async () => {
      const r = await call({ ...SEOUL, vtz: 'US/Pacific' })
      expect(r.status).toBe(200)
      const opts = getOrBuildMonthCells.mock.calls[0][4] as { cellLocation: { timeZone: string } }
      expect(opts.cellLocation.timeZone).toBe('America/Los_Angeles')
      expect(getFocusDayCell.mock.calls.at(-1)![2]).toEqual(opts.cellLocation)
      expect(assembleDayTier.mock.calls.at(-1)![0]).toMatchObject({ cell: opts.cellLocation })
    })
  })

  // 이 라우트는 예전 화면(킬 스위치)만 부른다 — 새 달력이 켜져 있으면 다시 읽을 사람이 없다.
  describe('GET /api/calendar/day — what it leaves in the table', () => {
    beforeEach(() => {
      getOrBuildNatalContext.mockClear()
      getOrBuildMonthCells.mockClear()
    })
    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it.each([
      ['the new calendar is on', 'on', false],
      ['the old screen is on', 'off', true],
    ])(
      'when %s (CALENDAR_V2=%s): store = %s, and the answer is the same',
      async (_label, flag, store) => {
        vi.stubEnv('CALENDAR_V2', flag)
        const r = await call(BASE)
        expect(r.status).toBe(200)
        expect(r.body.data.day).toEqual({ date: '11-24' })
        expect(getOrBuildNatalContext.mock.calls[0][1]).toMatchObject({ store })
        for (const c of getOrBuildMonthCells.mock.calls) expect(c[5]).toMatchObject({ store })
      }
    )
  })
})
