/**
 * H6 (live hotfix) — a data source that failed to build is reported, not silently dropped.
 *
 * Destiny: buildDestinyContext flags an astro throw as `degraded`; a saju throw fails the whole
 * build ([Meta] only). ensureCounselorContext now returns `unavailable` (and keeps it across the
 * 60 s negative-TTL cache hit). Compat: buildCompatCounselorContext reports a saju-synastry throw
 * or a null astro collection. buildDataNote turns that into one [Data note] line (ko/en).
 */
import '../../helpers/rulesForm'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const store = new Map<string, unknown>()
const mockCacheSet = vi.fn(async (k: string, v: unknown) => {
  store.set(k, v)
  return true
})
vi.mock('@/lib/cache/redis-cache', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    cacheGet: vi.fn(async (k: string) => store.get(k) ?? null),
    cacheSet: (k: string, v: unknown) => mockCacheSet(k, v),
  }
})
const mockBuildDestinyContext = vi.fn()
vi.mock('@/lib/destiny/counselorContext', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, buildDestinyContext: (...a: unknown[]) => mockBuildDestinyContext(...a) }
})
const compatFaults = vi.hoisted(() => ({ astroNull: false, sajuThrow: false }))
vi.mock('@/lib/compatibility/compatAstroFacts', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>()
  return {
    ...actual,
    collectCompatAstroFacts: vi.fn(async (...a: unknown[]) =>
      compatFaults.astroNull ? null : actual.collectCompatAstroFacts(...a)
    ),
  }
})
vi.mock('@/lib/compatibility/sajuSynastryFormatter', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>()
  return {
    ...actual,
    formatSajuSynastry: vi.fn((...a: unknown[]) => {
      if (compatFaults.sajuThrow) throw new Error('INJECTED saju synastry failure')
      return actual.formatSajuSynastry(...a)
    }),
  }
})

import { ensureCounselorContext } from '@/lib/destiny/counselorContextCache'
import { buildDataNote } from '@/lib/destiny/counselorRequest'
import { buildCompatCounselorContext } from '@/lib/compatibility/compatCounselorContext'
import { buildPersonSeed } from '@/app/api/compatibility/counselor/routeSupport'

const BIRTH = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  gender: 'female',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  userTimezone: 'Asia/Seoul',
}
const BOTH = { saju: true, astro: true }
const NOW = new Date('2026-12-07T03:00:00Z')

describe('buildDataNote (H6)', () => {
  it('nothing missing → empty', () => {
    expect(buildDataNote(BOTH, undefined, 'en')).toBe('')
    expect(buildDataNote(BOTH, [], 'ko')).toBe('')
  })
  it('astro missing with saju left → answer from saju only (en/ko)', () => {
    expect(buildDataNote(BOTH, ['astro'], 'en')).toBe(
      '[Data note] Astrology data is unavailable this turn — answer from saju only and say so briefly; do not invent astrology.\n\n'
    )
    expect(buildDataNote(BOTH, ['astro'], 'ko')).toContain('사주만으로 답하고')
  })
  it('saju missing with astro left → answer from astrology only', () => {
    expect(buildDataNote(BOTH, ['saju'], 'en')).toContain(
      'Saju data is unavailable this turn — answer from astrology only'
    )
    expect(buildDataNote(BOTH, ['saju'], 'ko')).toContain('점성만으로 답하고')
  })
  it('the only requested source missing → chart-data line', () => {
    expect(buildDataNote({ saju: false, astro: true }, ['astro'], 'en')).toContain(
      'Chart data is unavailable this turn'
    )
    expect(buildDataNote(BOTH, ['saju', 'astro'], 'ko')).toContain('차트 데이터를 불러오지 못했다')
  })
  it('a source that was not requested is ignored', () => {
    expect(buildDataNote({ saju: true, astro: false }, ['astro'], 'en')).toBe('')
  })
})

describe('ensureCounselorContext reports unavailable sources (H6)', () => {
  beforeEach(() => {
    store.clear()
    mockCacheSet.mockClear()
    mockBuildDestinyContext.mockReset()
  })

  it('astro throw (degraded) → unavailable [astro], also on the 60 s cache hit', async () => {
    mockBuildDestinyContext.mockResolvedValue({ stable: 'S', daily: '# Today: x', degraded: true })
    const first = await ensureCounselorContext(BIRTH, 'u-astro', 'en', BOTH, NOW)
    expect(first.unavailable).toEqual(['astro'])
    expect(first.dailyContext).toBe('# Today: x')
    const second = await ensureCounselorContext(BIRTH, 'u-astro', 'en', BOTH, NOW)
    expect(mockBuildDestinyContext).toHaveBeenCalledTimes(1) // served from cache
    expect(second.unavailable).toEqual(['astro'])
    expect(second.dailyContext).toBe('# Today: x')
  })

  it('whole build throws → every requested source is unavailable', async () => {
    mockBuildDestinyContext.mockRejectedValue(new Error('INJECTED saju failure'))
    const r = await ensureCounselorContext(BIRTH, 'u-saju', 'en', BOTH, NOW)
    expect(r.unavailable).toEqual(['saju', 'astro'])
    const sajuOnly = await ensureCounselorContext(
      BIRTH,
      'u-saju2',
      'en',
      { saju: true, astro: false },
      NOW
    )
    expect(sajuOnly.unavailable).toEqual(['saju'])
  })

  it('healthy build → no unavailable field and the cached daily value is the plain context', async () => {
    mockBuildDestinyContext.mockResolvedValue({ stable: 'S', daily: '# Today: y', degraded: false })
    const r = await ensureCounselorContext(BIRTH, 'u-ok', 'en', BOTH, NOW)
    expect('unavailable' in r).toBe(false)
    const dailyWrite = mockCacheSet.mock.calls.find(([k]) => String(k).includes(':daily:'))
    expect(dailyWrite?.[1]).toBe('# Today: y')
  })
})

describe('buildCompatCounselorContext reports unavailable sources (H6)', () => {
  const persons = [
    {
      name: 'Ann',
      date: '1990-05-15',
      time: '08:30',
      gender: 'female',
      timeZone: 'America/New_York',
      latitude: 40.7,
      longitude: -74.0,
    },
    {
      name: 'Bob',
      date: '1988-11-02',
      time: '09:10',
      gender: 'male',
      timeZone: 'Europe/London',
      latitude: 51.5,
      longitude: -0.13,
      relation: 'partner',
    },
  ]
  const build = (withAstro: boolean) =>
    buildCompatCounselorContext({
      persons: persons as never,
      seeds: [buildPersonSeed(persons[0] as never), buildPersonSeed(persons[1] as never)] as never,
      viewerTz: 'America/New_York',
      now: NOW,
      lang: 'en',
      sources: BOTH,
      withAstro,
    })

  beforeEach(() => {
    compatFaults.astroNull = false
    compatFaults.sajuThrow = false
  })

  it('astro facts null (collect failed) → unavailable [astro]', async () => {
    compatFaults.astroNull = true
    const r = await build(true)
    expect(r.unavailable).toEqual(['astro'])
  })

  it('saju synastry throws → unavailable [saju]', async () => {
    compatFaults.sajuThrow = true
    const r = await build(false)
    expect(r.unavailable).toEqual(['saju'])
  })

  it('astro not computed by design (withAstro=false) and saju fine → no unavailable field', async () => {
    const r = await build(false)
    expect('unavailable' in r).toBe(false)
  })
})
