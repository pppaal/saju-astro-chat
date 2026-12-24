/**
 * How the short sheet is stored (COUNSELOR_FORM=sheet): the birth part for 30 days, the part of the day
 * for one, a sheet with a missing side for 60 seconds; what tells one stored text from another; and that
 * a store that does not answer never costs an answer.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, unknown>())
const h = vi.hoisted(() => ({
  get: vi.fn(async (key: string): Promise<unknown> => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: unknown, _ttl?: number) => {
    store.set(key, value)
    return true
  }),
  build: vi.fn(),
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: h.get,
  cacheSet: h.set,
  CACHE_TTL: { NATAL_CHART: 2592000, CALENDAR_DATA: 86400 },
}))
vi.mock('@/lib/destiny/counselorSheet', async (original) => ({
  ...(await original<typeof import('@/lib/destiny/counselorSheet')>()),
  buildCounselorSheet: h.build,
}))

import { ensureCounselorContext } from '@/lib/destiny/counselorContextCache'
import { sheetPersonOf } from '@/lib/destiny/sheetContext'
import { SHEET_STORE_VERSION } from '@/lib/destiny/sheetStore'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'

const NOW = new Date('2026-12-26T03:00:00Z')
const BOTH = { saju: true, astro: true }
// Made-up birth.
const BODY = {
  birthDate: '1991-04-12',
  birthTime: '08:20',
  gender: 'female' as const,
  latitude: 41.88,
  longitude: -87.63,
  timezone: 'America/Chicago',
  userTimezone: 'America/Chicago',
}
const ensure = (over: object = {}, now = NOW, lang: 'ko' | 'en' = 'en', sources = BOTH) =>
  ensureCounselorContext({ ...BODY, ...over }, 'user-1', lang, sources, now)
const keys = () => h.set.mock.calls.map(([key]) => key)

beforeEach(() => {
  store.clear()
  vi.clearAllMocks()
  h.build.mockImplementation(async () => ({ birth: 'BIRTH', today: 'TODAY', unavailable: [] }))
})

describe('the stored sheet of one person', () => {
  it('keeps the birth part 30 days and the part of the day one day', async () => {
    expect(await ensure()).toEqual({ stableContext: 'BIRTH', dailyContext: 'TODAY' })
    expect(h.set.mock.calls.map(([, , ttl]) => ttl)).toEqual([2592000, 86400])
    const [birth, today] = keys()
    for (const key of [birth, today]) {
      expect(key).toContain(`:${SHEET_STORE_VERSION}:${ENGINE_VERSION_TAG}:en:s11:user-1:`)
      expect(key.length).toBeLessThan(512)
      expect(key).not.toMatch(/\s/)
    }
    expect(birth).toMatch(/^counselor:sheet:one:birth:/)
    expect(today).toMatch(/^counselor:sheet:one:today:.*:2026-12-25$/)
  })

  it('the first question finds what the page stored on entry', async () => {
    await ensure()
    expect(await ensure()).toEqual({ stableContext: 'BIRTH', dailyContext: 'TODAY' })
    expect(h.build).toHaveBeenCalledTimes(1)
  })

  it('builds once for two requests at the same time', async () => {
    await Promise.all([ensure(), ensure()])
    expect(h.build).toHaveBeenCalledTimes(1)
  })

  it('the next day changes the part of the day only', async () => {
    await ensure()
    await ensure({}, new Date('2026-12-27T03:00:00Z'))
    const [birth, today, birth2, today2] = keys()
    expect(birth2).toBe(birth)
    expect(today2).not.toBe(today)
  })

  it('a new saju year and an 18th birthday change the birth part', async () => {
    const child = { birthDate: '2009-01-20' }
    await ensure(child, new Date('2027-01-19T18:00:00Z'))
    await ensure(child, new Date('2027-01-20T18:00:00Z'))
    await ensure(child, new Date('2027-02-10T18:00:00Z'))
    const births = keys().filter((k) => k.includes(':birth:'))
    expect(new Set(births).size).toBe(3)
  })

  it('language, system, birth time and the person asking are never mixed', async () => {
    await ensure()
    await ensure({}, NOW, 'ko')
    await ensure({}, NOW, 'en', { saju: true, astro: false })
    await ensure({ birthTimeUnknown: true })
    await ensure({ birthTimeUnknown: true, birthTime: '12:00' })
    await ensureCounselorContext(BODY, 'user-2', 'en', BOTH, NOW)
    // The fifth is the same person as the fourth: without a birth time it is noon.
    expect(h.build).toHaveBeenCalledTimes(5)
  })

  it('a missing side is said and stored for 60 seconds only', async () => {
    h.build.mockImplementation(async () => ({ birth: 'B', today: 'T', unavailable: ['astro'] }))
    expect(await ensure()).toMatchObject({ unavailable: ['astro'] })
    expect(h.set.mock.calls.map(([, , ttl]) => ttl)).toEqual([60, 60])
    // Read back from the store it is still said.
    expect(await ensure()).toMatchObject({ unavailable: ['astro'] })
    expect(h.build).toHaveBeenCalledTimes(1)
  })

  it('a sheet without the table of the ten-year periods is stored for 60 seconds only', async () => {
    h.build.mockImplementation(async () => ({
      birth: 'B',
      today: 'T',
      unavailable: [],
      partial: true,
    }))
    expect(await ensure()).toEqual({ stableContext: 'B', dailyContext: 'T' })
    expect(h.set.mock.calls.map(([, , ttl]) => ttl)).toEqual([60, 60])
  })

  it('none of the chosen systems: no text to answer from, and nothing is stored', async () => {
    h.build.mockImplementation(async () => ({
      birth: 'B',
      today: 'T',
      unavailable: ['saju', 'astro'],
    }))
    await expect(ensure()).rejects.toThrow(/none of the chosen systems/)
    h.build.mockImplementation(async () => ({ birth: 'B', today: 'T', unavailable: ['saju'] }))
    await expect(ensure({}, NOW, 'en', { saju: true, astro: false })).rejects.toThrow()
    expect(h.set).not.toHaveBeenCalled()
  })

  it('a store that throws costs no answer', async () => {
    h.get.mockRejectedValueOnce(new Error('away')).mockRejectedValueOnce(new Error('away'))
    h.set.mockRejectedValueOnce(new Error('away'))
    expect(await ensure()).toEqual({ stableContext: 'BIRTH', dailyContext: 'TODAY' })
  })

  it('a build that fails is not stored and the next one tries again', async () => {
    h.build.mockRejectedValueOnce(new Error('engine'))
    await expect(ensure()).rejects.toThrow('engine')
    expect(h.set).not.toHaveBeenCalled()
    expect(await ensure()).toMatchObject({ stableContext: 'BIRTH' })
  })

  it('COUNSELOR_FORM=rules does not touch this store', async () => {
    vi.stubEnv('COUNSELOR_FORM', 'rules')
    await ensure()
    vi.unstubAllEnvs()
    expect(h.build).not.toHaveBeenCalled()
    expect([...h.get.mock.calls, ...h.set.mock.calls].flat().join(' ')).not.toContain(
      'counselor:sheet'
    )
  })
})

describe('the person of the sheet', () => {
  it('unknown time is noon, an unknown city takes the zone, no sex stays open', () => {
    expect(sheetPersonOf({ ...BODY, birthTimeUnknown: true })).toMatchObject({
      birthTime: '12:00',
      birthTimeUnknown: true,
      birthCityUnknown: false,
      sex: 'female',
    })
    const bare = sheetPersonOf({ birthDate: '1991-04-12', timezone: 'Asia/Seoul' })
    expect(bare).toMatchObject({ birthCityUnknown: true, birthTimeUnknown: true, sex: null })
    expect(bare.timeZone).toBe('Asia/Seoul')
    expect(Number.isFinite(bare.longitude)).toBe(true)
  })
})
