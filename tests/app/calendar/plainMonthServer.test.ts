/**
 * 쉬운 달력 서버 glue — 캐시 키 · 배포 태그 · 예시 화면 기억 · 페이지 로더 가드.
 * (진짜 엔진 경로는 plainMonthServer.real.node.test.ts.)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))

const derived = vi.fn()
const monthCells = vi.fn()
const natalBuild = vi.fn()
vi.mock('@/lib/calendar-engine/persistence', () => ({
  getOrBuildDerivedRow: (...a: unknown[]) => derived(...a),
  getOrBuildMonthCells: (...a: unknown[]) => monthCells(...a),
  getOrBuildNatalContext: (...a: unknown[]) => natalBuild(...a),
  readDerivedRow: async () => null,
}))

const rateLimit = vi.fn(async (_key: string, _opts: unknown) => ({ allowed: true }))
vi.mock('@/lib/cache/redis-rate-limit', async (orig) => ({
  ...(await orig<typeof import('@/lib/cache/redis-rate-limit')>()),
  rateLimit: (key: string, opts: unknown) => rateLimit(key, opts),
}))

const resolveBirthGuard = vi.fn()
vi.mock('@/app/calendar/loadTierData', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/loadTierData')>()),
  resolveBirthGuard: (...a: unknown[]) => resolveBirthGuard(...a),
}))

import {
  plainCacheTag,
  plainRowKey,
  plainRowPrefix,
  overrideFetchParams,
  PLAIN_MONTH_ROW_VERSION,
  loadPlainMonth,
  loadPlainCalendar,
  balanceStableFor,
  plainCalendarModel,
  memoizedSampleMonth,
  allowSampleZoneBuild,
  SAMPLE_ZONE_BUILDS_PER_MINUTE,
  __resetSampleMemoForTests,
  validPlainYm,
} from '@/app/calendar/plainMonthServer'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { parseBirthOverride, parseBirthOverrideQuery } from '@/app/calendar/loadTierData'

const BIRTH = {
  birthDate: '1990-07-04',
  birthTime: '09:15',
  gender: 'female' as const,
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: 'America/New_York',
}
const fakeMonth = (ym: string) => ({ ym, days: [] }) as unknown as PlainMonth

beforeEach(() => {
  vi.clearAllMocks()
  __resetSampleMemoForTests()
})

describe('deploy tag and row key', () => {
  it('takes the deploy commit, and no tag means no plain row caching', () => {
    expect(plainCacheTag({ VERCEL_GIT_COMMIT_SHA: 'ABCDEF1234567890abcdef' })).toBe('abcdef123456')
    expect(plainCacheTag({})).toBeNull()
    expect(plainCacheTag({ VERCEL_GIT_COMMIT_SHA: '  ' })).toBeNull()
    expect(plainCacheTag({ VERCEL_GIT_COMMIT_SHA: 'not a sha!' })).toBeNull()
  })

  it('keys rows by month, locale, row version and deploy — unlike month-cell or day keys', () => {
    const key = plainRowKey('2026-12', 'en', 'abc1234')
    expect(key).toBe(`plain:2026-12:en:${PLAIN_MONTH_ROW_VERSION}:abc1234`)
    expect(key).not.toMatch(/^\d{4}[-:]/)
    expect(key.startsWith('day:')).toBe(false)
    expect(plainRowKey('2026-12', 'ko', 'abc1234')).not.toBe(key)
  })

  it("p4: rows written before the 'Why:' sentence (p3) are never read back", () => {
    expect(PLAIN_MONTH_ROW_VERSION).toBe('p6')
    expect(plainRowKey('2026-12', 'en', 'abc1234')).toContain(':p6:')
    expect(plainRowKey('2026-12', 'en', 'abc1234')).not.toContain(':p3:')
  })

  it('bounds months to 12 either side of today', () => {
    expect(validPlainYm('2027-12', '2026-12-11')).toBe(true)
    expect(validPlainYm('2028-01', '2026-12-11')).toBe(false)
    expect(validPlainYm('2025-12', '2026-12-11')).toBe(true)
    expect(validPlainYm('2025-11', '2026-12-11')).toBe(false)
  })
})

describe('date basis: rows and cells per counting zone', () => {
  it('a zone other than the birthplace gets its own row; the birthplace key is unchanged', () => {
    const born = plainRowKey('2026-12', 'en', 'abc1234')
    expect(born).toBe('plain:2026-12:en:p6:abc1234')
    expect(plainRowKey('2026-12', 'en', 'abc1234', null)).toBe(born)
    const la = plainRowKey('2026-12', 'en', 'abc1234', 'America/Los_Angeles')
    expect(la).toBe('plain@America/Los_Angeles:2026-12:en:p6:abc1234')
    expect(la.startsWith(plainRowPrefix('2026-12', 'en', 'America/Los_Angeles'))).toBe(true)
    // 지난 배포 행 지우기 접두가 서로 겹치지 않는다(출생지 행이 존 행을, 그 반대도 지우지 않는다).
    expect(la.startsWith(plainRowPrefix('2026-12', 'en'))).toBe(false)
    expect(born.startsWith(plainRowPrefix('2026-12', 'en', 'America/Los_Angeles'))).toBe(false)
  })

  it('loadPlainMonth keys by the validated zone only when it differs from the birthplace', async () => {
    derived.mockResolvedValue(fakeMonth('2026-12'))
    const args = {
      birth: BIRTH,
      natal: vi.fn(),
      ym: '2026-12',
      locale: 'en' as const,
      timeUnknown: false,
      cacheTag: 'abc1234',
    }
    const keyFor = async (dayZone: string | null | undefined) => {
      derived.mockClear()
      await loadPlainMonth({ ...args, dayZone })
      const [, key, , io] = derived.mock.calls[0] as [unknown, string, unknown, any]
      return { key, prefix: io.stalePrefix as string }
    }
    const born = plainRowKey('2026-12', 'en', 'abc1234')
    for (const z of [undefined, null, 'America/New_York', 'US/Eastern', 'Bad/Zone', '+05:00']) {
      expect((await keyFor(z)).key, String(z)).toBe(born)
    }
    const la = await keyFor('US/Pacific')
    expect(la.key).toBe('plain@America/Los_Angeles:2026-12:en:p6:abc1234')
    expect(la.prefix).toBe('plain@America/Los_Angeles:2026-12:en:')
  })

  it('without a cached row, the month cells are built at the counting zone', async () => {
    monthCells.mockRejectedValue(new Error('stop here'))
    const natal = vi.fn(async () => ({}))
    const base = {
      birth: BIRTH,
      natal: natal as never,
      ym: '2026-12',
      locale: 'en' as const,
      timeUnknown: false,
      cacheTag: null,
    }
    await expect(loadPlainMonth({ ...base, dayZone: 'America/New_York' })).rejects.toThrow()
    expect(monthCells.mock.calls[0][4]).toEqual({ includeEvidence: false })
    await expect(loadPlainMonth({ ...base, dayZone: 'America/Los_Angeles' })).rejects.toThrow()
    expect(monthCells.mock.calls[1][4]).toMatchObject({
      includeEvidence: false,
      cellLocation: { timeZone: 'America/Los_Angeles' },
    })
  })

  describe('loadPlainCalendar with the viewer cookies and header', () => {
    beforeEach(() => {
      vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abc1234')
      resolveBirthGuard.mockResolvedValue({
        kind: 'ok',
        birth: BIRTH,
        timeUnknown: false,
        place: 'New York',
      })
      derived.mockImplementation(async (_b: unknown, key: string) => fakeMonth(key.split(':')[1]))
    })
    afterEach(() => {
      vi.unstubAllEnvs()
    })
    // 2026-12-11 03:00Z = New York Dec 10 22:00 · Seoul Dec 11 12:00.
    const now = new Date('2026-12-11T03:00:00Z')

    it('a New York-born viewer in Seoul gets Seoul dates, a Seoul row and the switch', async () => {
      const r = await loadPlainCalendar(null, now, { viewer: { cookieZone: 'Asia/Seoul' } })
      expect(r.kind).toBe('ok')
      if (r.kind !== 'ok') return
      expect(r.model.todayIso).toBe('2026-12-11')
      expect(r.model.timeZone).toBe('Asia/Seoul')
      expect(r.model.zone).toBe('Seoul')
      expect(r.model.dayBasis).toEqual({
        basis: 'here',
        role: 'here',
        birthZone: 'America/New_York',
        birthCity: 'New York',
        hereZone: 'Asia/Seoul',
        hereCity: 'Seoul',
        hereInput: 'Asia/Seoul',
        canSwitch: true,
      })
      expect(derived.mock.calls[0][1]).toBe('plain@Asia/Seoul:2026-12:en:p6:abc1234')
    })

    it('dp_basis=birth: New York dates and the birthplace row, switch still offered', async () => {
      const r = await loadPlainCalendar(null, now, {
        viewer: { cookieZone: 'Asia/Seoul', basisCookie: 'birth' },
      })
      if (r.kind !== 'ok') throw new Error(r.kind)
      expect(r.model.todayIso).toBe('2026-12-10')
      expect(r.model.timeZone).toBe('America/New_York')
      expect(r.model.dayBasis).toMatchObject({ basis: 'birth', role: 'born', canSwitch: true })
      expect(derived.mock.calls[0][1]).toBe('plain:2026-12:en:p6:abc1234')
    })

    it('an invalid cookie falls to the IP header; both invalid means the birthplace', async () => {
      const a = await loadPlainCalendar(null, now, {
        viewer: { cookieZone: 'seoul', headerZone: 'Asia/Seoul' },
      })
      if (a.kind !== 'ok') throw new Error(a.kind)
      expect(a.model.timeZone).toBe('Asia/Seoul')
      expect(a.model.dayBasis.hereInput).toBe('Asia/Seoul')
      derived.mockClear()
      const b = await loadPlainCalendar(null, now, {
        viewer: { cookieZone: '../../x', headerZone: '+09:00' },
      })
      if (b.kind !== 'ok') throw new Error(b.kind)
      expect(b.model.todayIso).toBe('2026-12-10')
      expect(b.model.timeZone).toBe('America/New_York')
      expect(b.model.dayBasis).toMatchObject({ role: 'born', canSwitch: false, hereInput: null })
      expect(derived.mock.calls[0][1]).toBe('plain:2026-12:en:p6:abc1234')
    })
  })
})

describe('unknown birth time: smoother hours only when the helpful element is stable', () => {
  const base = {
    locale: 'en' as const,
    todayIso: '2026-12-11',
    timeZone: 'America/Chicago',
    sample: false,
    who: '',
    months: [],
  }
  it('a known birth time is always stable', () => {
    expect(balanceStableFor(BIRTH, false)).toBe(true)
    expect(
      plainCalendarModel({ ...base, timeUnknown: false, balanceStable: false }).balanceStable
    ).toBe(true)
  })
  it('without a time, it asks natalBalanceStability (synthetic Chicago 1994 depends on the hour)', () => {
    const chicago = {
      birthDate: '1994-03-12',
      birthTime: '12:00',
      gender: 'female' as const,
      latitude: 41.8781,
      longitude: -87.6298,
      timeZone: 'America/Chicago',
    }
    expect(balanceStableFor(chicago, true)).toBe(false)
    expect(
      balanceStableFor(
        {
          ...chicago,
          birthDate: '1999-08-30',
          timeZone: 'America/Los_Angeles',
          longitude: -118.2437,
        },
        true
      )
    ).toBe(true)
    expect(
      plainCalendarModel({ ...base, timeUnknown: true, balanceStable: false }).balanceStable
    ).toBe(false)
  })
})

describe('loadPlainMonth', () => {
  it('with a tag, goes through the small cached row and passes the deferred writer on', async () => {
    derived.mockResolvedValue(fakeMonth('2026-12'))
    const natal = vi.fn()
    const deferWrite = vi.fn()
    const m = await loadPlainMonth({
      birth: BIRTH,
      natal,
      ym: '2026-12',
      locale: 'en',
      timeUnknown: false,
      cacheTag: 'abc1234',
      deferWrite,
    })
    expect(m.ym).toBe('2026-12')
    expect(derived).toHaveBeenCalledTimes(1)
    const [birth, key, , io] = derived.mock.calls[0] as [unknown, string, unknown, any]
    expect(birth).toBe(BIRTH)
    expect(key).toBe(plainRowKey('2026-12', 'en', 'abc1234'))
    expect(io.deferWrite).toBe(deferWrite)
    // 새 배포 행을 쓸 때 같은 사람 · 달 · 로케일의 지난 배포 행을 지운다(review F8).
    expect(io.stalePrefix).toBe('plain:2026-12:en:')
    expect(key.startsWith(io.stalePrefix)).toBe(true)
    // 행이 있으면 본명도 월 셀도 읽지 않는다.
    expect(natal).not.toHaveBeenCalled()
    expect(monthCells).not.toHaveBeenCalled()
  })

  it('without a tag, never touches the plain row', async () => {
    monthCells.mockRejectedValue(new Error('stop here'))
    const natal = vi.fn(async () => ({}))
    await expect(
      loadPlainMonth({
        birth: BIRTH,
        natal: natal as never,
        ym: '2026-12',
        locale: 'en',
        timeUnknown: false,
        cacheTag: null,
      })
    ).rejects.toThrow('stop here')
    expect(derived).not.toHaveBeenCalled()
    // 본명 로더는 월 셀 읽기와 함께 시작한다(Promise 로 넘긴다).
    expect(natal).toHaveBeenCalledTimes(1)
    expect(monthCells.mock.calls[0][1]).toBeInstanceOf(Promise)
  })

  it('leaves the raw month cells behind only when no finished month will be kept', async () => {
    monthCells.mockRejectedValue(new Error('stop here'))
    // 행이 없어 새로 만드는 방문.
    derived.mockImplementation(async (_b: unknown, _k: string, build: () => Promise<unknown>) =>
      build()
    )
    const load = (cacheTag: string | null) =>
      loadPlainMonth({
        birth: BIRTH,
        natal: vi.fn(async () => ({})) as never,
        ym: '2026-12',
        locale: 'en',
        timeUnknown: false,
        cacheTag,
      })
    await expect(load('abc1234')).rejects.toThrow('stop here')
    await expect(load(null)).rejects.toThrow('stop here')
    const store = monthCells.mock.calls.map((c) => (c[5] as { store?: boolean }).store)
    expect(store).toEqual([false, true])
  })
})

describe('memoizedSampleMonth (preview)', () => {
  it('builds each (month, locale) once per process and shares one in-flight build', async () => {
    const build = vi.fn(async () => fakeMonth('2026-12'))
    const [a, b] = await Promise.all([
      memoizedSampleMonth('2026-12|en', build),
      memoizedSampleMonth('2026-12|en', build),
    ])
    expect(a).toBe(b)
    await memoizedSampleMonth('2026-12|en', build)
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('forgets a failed build so the next visit retries', async () => {
    const bad = vi.fn(async () => {
      throw new Error('ephemeris down')
    })
    await expect(memoizedSampleMonth('2027-01|en', bad)).rejects.toThrow('ephemeris down')
    const good = vi.fn(async () => fakeMonth('2027-01'))
    await expect(memoizedSampleMonth('2027-01|en', good)).resolves.toMatchObject({ ym: '2027-01' })
  })

  it('keeps only a few months (12 — the key now includes the clock zone)', async () => {
    const build = vi.fn(async () => fakeMonth('x'))
    for (let i = 1; i <= 14; i++) await memoizedSampleMonth(`2026-${i}|en|Asia/Seoul`, build)
    await memoizedSampleMonth('2026-1|en|Asia/Seoul', build)
    expect(build).toHaveBeenCalledTimes(15)
    // 최근 것은 남는다.
    await memoizedSampleMonth('2026-14|en|Asia/Seoul', build)
    expect(build).toHaveBeenCalledTimes(15)
  })
  it('a new zone build for the public sample is rate-limited per IP; a remembered one is free (review CR5)', async () => {
    await memoizedSampleMonth('2026-12|en|America/Chicago', async () => fakeMonth('2026-12'))
    expect(await allowSampleZoneBuild('2026-12|en|America/Chicago', '203.0.113.7')).toBe(true)
    expect(rateLimit).not.toHaveBeenCalled()

    rateLimit.mockResolvedValueOnce({ allowed: false })
    expect(await allowSampleZoneBuild('2026-12|en|Asia/Tokyo', '203.0.113.7')).toBe(false)
    expect(rateLimit).toHaveBeenCalledWith('calendar-sample-zone:203.0.113.7', {
      limit: SAMPLE_ZONE_BUILDS_PER_MINUTE,
      windowSeconds: 60,
    })
    expect(await allowSampleZoneBuild('2026-12|en|Europe/Paris', '203.0.113.7')).toBe(true)
  })
})

describe('loadPlainCalendar (page loader)', () => {
  it('passes guard outcomes through without any engine work', async () => {
    for (const kind of ['guest', 'no-birth', 'rate-limited'] as const) {
      resolveBirthGuard.mockResolvedValueOnce({ kind })
      const r = await loadPlainCalendar(null)
      expect(r).toEqual({ kind, lang: 'en' })
    }
    expect(derived).not.toHaveBeenCalled()
    expect(monthCells).not.toHaveBeenCalled()
  })

  it("builds today's month in the birthplace zone and the drawn person's counselor birth", async () => {
    const prev = process.env.VERCEL_GIT_COMMIT_SHA
    process.env.VERCEL_GIT_COMMIT_SHA = 'abc1234'
    try {
      resolveBirthGuard.mockResolvedValue({
        kind: 'ok',
        birth: BIRTH,
        timeUnknown: false,
        place: 'New York',
        city: 'New York',
        name: 'Sam',
      })
      derived.mockImplementation(async (_b: unknown, key: string) => fakeMonth(key.split(':')[1]))
      // 뉴욕 12월 31일 23:30 = UTC 1월 1일 04:30 — 출생지 존의 오늘은 12월 31일.
      const now = new Date('2027-01-01T04:30:00Z')
      const deferWrite = vi.fn()
      const r = await loadPlainCalendar(null, now, { deferWrite })
      expect(r.kind).toBe('ok')
      if (r.kind !== 'ok') return
      expect(r.model.todayIso).toBe('2026-12-31')
      expect(r.model.months.map((m) => m.ym)).toEqual(['2026-12'])
      expect(r.model.minYm).toBe('2025-12')
      expect(r.model.maxYm).toBe('2027-12')
      expect(r.model.who).toContain('New York')
      expect(r.counselorBirth).toMatchObject({ birthDate: '1990-07-04', name: 'Sam' })
      expect((derived.mock.calls[0][3] as any).deferWrite).toBe(deferWrite)
      expect(r.model.timeZone).toBe('America/New_York')
      // 세션 본명이면 다른 달 fetch 에 생일 쿼리를 싣지 않는다.
      expect(r.fetchParams).toEqual({})
    } finally {
      if (prev === undefined) delete process.env.VERCEL_GIT_COMMIT_SHA
      else process.env.VERCEL_GIT_COMMIT_SHA = prev
    }
  })
})

describe('overrideFetchParams (review F3)', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abc1234')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('round-trips through the same query schema, without name, place or anything else', () => {
    const queries = [
      {
        date: '1997-03-21',
        time: '14:30',
        gender: 'female',
        lat: '41.8781',
        lng: '-87.6298',
        tz: 'America/Chicago',
        name: 'Jane',
        place: 'Chicago',
        utm_source: 'x',
      },
      { date: '1988-11-02', gender: 'male', tz: 'America/New_York' },
      {
        date: '1975-06-30',
        time: '00:00',
        tu: '0',
        lat: '39.7392',
        lng: '-104.9903',
        tz: 'America/Denver',
      },
      {
        date: '2001-01-15',
        time: '23:40',
        tu: '1',
        lat: '34.05',
        lng: '-118.24',
        tz: 'America/Los_Angeles',
      },
    ]
    for (const q of queries) {
      const a = parseBirthOverrideQuery(q)
      expect(a.kind).toBe('ok')
      if (a.kind !== 'ok') continue
      const params = overrideFetchParams(a.override)
      expect(
        Object.keys(params).every((k) =>
          ['date', 'time', 'tu', 'lat', 'lng', 'tz', 'gender'].includes(k)
        )
      ).toBe(true)
      const b = parseBirthOverrideQuery(params)
      expect(b.kind).toBe('ok')
      if (b.kind !== 'ok') continue
      const { name: _n, place: _p, ...want } = a.override
      expect(b.override).toEqual(want)
    }
  })

  it('a page with a broken override and a session sends no override keys', async () => {
    resolveBirthGuard.mockResolvedValue({
      kind: 'ok',
      birth: BIRTH,
      timeUnknown: false,
      place: 'New York',
    })
    derived.mockImplementation(async (_b: unknown, key: string) => fakeMonth(key.split(':')[1]))
    // parseBirthOverride 는 깨진 쿼리를 null 로 — 페이지는 세션으로 간다.
    const broken = parseBirthOverride({ date: '1850-01-01' })
    expect(broken).toBeNull()
    const r = await loadPlainCalendar(broken, new Date('2026-12-11T03:00:00Z'))
    expect(r.kind).toBe('ok')
    if (r.kind === 'ok') expect(r.fetchParams).toEqual({})
  })

  it('an accepted override is forwarded as its computed fields only', async () => {
    const o = parseBirthOverride({
      date: '1997-03-21',
      time: '14:30',
      gender: 'female',
      tz: 'America/Chicago',
      name: 'Jane',
    })!
    resolveBirthGuard.mockResolvedValue({ kind: 'ok', birth: BIRTH, timeUnknown: false, place: '' })
    derived.mockImplementation(async (_b: unknown, key: string) => fakeMonth(key.split(':')[1]))
    const r = await loadPlainCalendar(o, new Date('2026-12-11T03:00:00Z'))
    if (r.kind !== 'ok') throw new Error('expected ok')
    expect(r.fetchParams).toEqual({
      date: '1997-03-21',
      tu: '0',
      time: '14:30',
      tz: 'America/Chicago',
      gender: 'female',
    })
  })

  it('row prefix is the key without its version and deploy', () => {
    expect(
      plainRowKey('2026-12', 'en', 'abc1234').startsWith(plainRowPrefix('2026-12', 'en'))
    ).toBe(true)
    expect(plainRowPrefix('2026-12', 'en')).toBe('plain:2026-12:en:')
  })
})
