/**
 * How the raw tables are stored (COUNSELOR_FORM=long and sheet): the birth part for 30 days, the part of the day
 * for one, a text with something missing for 60 seconds; what tells one stored text from another; that a
 * store that does not answer never costs an answer; and what happens when a table is not there: one more
 * calculation, a damaged copy thrown away, the missing table said, the alarm once an hour.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, unknown>())
const h = vi.hoisted(() => ({
  get: vi.fn(async (key: string): Promise<unknown> => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: unknown, _ttl?: number) => {
    store.set(key, value)
    return true
  }),
  once: vi.fn(async (_key: string, _value: string, _ttl: number): Promise<boolean | null> => null),
  build: vi.fn(),
  menu: vi.fn(
    async (_person: unknown, _opts: unknown): Promise<{ text: string; whole: boolean }> => ({
      text: 'MENU',
      whole: true,
    })
  ),
  /** Tables that cannot be made, each with how many calculations it fails. */
  lost: {} as Record<string, number>,
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: h.get,
  cacheSet: h.set,
  cacheSetNx: h.once,
  CACHE_TTL: { NATAL_CHART: 2592000, CALENDAR_DATA: 86400 },
}))
vi.mock('@/lib/destiny/rawTables/person', async (original) => ({
  ...(await original<typeof import('@/lib/destiny/rawTables/person')>()),
  buildRawTables: h.build,
}))
// The facts and times of a long answer (that text is tested in counselorMenu.real.node.test.ts).
vi.mock('@/lib/destiny/mustTell/soloMenu', () => ({ buildSoloMenu: h.menu }))
// A small list in the place of the real one (that one is tested in rawManifest.real.node.test.ts).
const TABLES = [
  { table: 'natal', part: 'birth', system: 'saju', base: true, opens: 'NATAL' },
  { table: 'years', part: 'birth', system: 'saju', opens: 'YEARS' },
  { table: 'chart', part: 'birth', system: 'astro', base: true, opens: 'CHART' },
  { table: 'days', part: 'today', system: 'saju', opens: 'DAYS' },
  { table: 'transits', part: 'today', system: 'astro', opens: 'SKY' },
] as const
type On = { sources: { saju: boolean; astro: boolean } }
const tablesOf = ({ sources }: On) => TABLES.filter((t) => sources[t.system])
vi.mock('@/lib/destiny/rawTables/manifest', async (original) => ({
  ...(await original<typeof import('@/lib/destiny/rawTables/manifest')>()),
  personNeeds: (_: unknown, on: On) => tablesOf(on).map((t) => ({ ...t, rows: [] })),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { ensureCounselorContext } from '@/lib/destiny/counselorContextCache'
import { sheetPersonOf } from '@/lib/destiny/sheetContext'
import { SHEET_STORE_VERSION } from '@/lib/destiny/sheetStore'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'
import { logger } from '@/lib/logger'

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
const ttls = () => h.set.mock.calls.map(([, , ttl]) => ttl)
const BIRTH = 'NATAL\n\nYEARS\n\nCHART'
const TODAY = 'DAYS\n\nSKY'
const WHOLE = { stableContext: BIRTH, dailyContext: `${TODAY}\n\nMENU` }

beforeEach(() => {
  store.clear()
  vi.clearAllMocks()
  h.lost = {}
  h.build.mockImplementation(async (_: unknown, on: On) => {
    const made = tablesOf(on).filter(({ table }) => {
      const lost = h.lost[table] ?? 0
      if (lost) h.lost[table] -= 1
      return !lost
    })
    const text = (part: string) =>
      made
        .filter((t) => t.part === part)
        .map((t) => t.opens)
        .join('\n\n')
    return { birth: text('birth'), today: text('today') }
  })
})

describe('the stored tables of one person', () => {
  it('keeps the birth part 30 days and the part of the day one day', async () => {
    expect(await ensure()).toEqual(WHOLE)
    expect(ttls()).toEqual([2592000, 86400])
    const [birth, today] = keys()
    for (const key of [birth, today]) {
      expect(key).toContain(`:${SHEET_STORE_VERSION}:${ENGINE_VERSION_TAG}:en:s11z1m:user-1:`)
      expect(key.length).toBeLessThan(512)
      expect(key).not.toMatch(/\s/)
    }
    expect(birth).toMatch(/^counselor:sheet:one:birth:/)
    expect(today).toMatch(/^counselor:sheet:one:today:.*:2026-12-25$/)
  })

  it('never reads what an older version stored', async () => {
    // v1 was the short sheet in everyday words. Its rows live up to 30 days beside the new ones.
    expect(SHEET_STORE_VERSION).not.toBe('v1')
    await ensure()
    for (const key of keys()) store.set(key.replace(`:${SHEET_STORE_VERSION}:`, ':v1:'), 'OLD')
    for (const key of keys()) store.delete(key)
    expect(await ensure()).toEqual(WHOLE)
    expect(h.build).toHaveBeenCalledTimes(2)
  })

  it('the first question finds what the page stored on entry', async () => {
    await ensure()
    expect(await ensure()).toEqual(WHOLE)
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

  it('two places with the same date keep a part of the day of their own: a day begins at another hour there', async () => {
    await ensure()
    await ensure({ userTimezone: 'America/New_York' })
    const [birth, chicago, birthAgain, newYork] = keys()
    expect(birthAgain).toBe(birth)
    expect(chicago).toMatch(/:2026-12-25$/)
    expect(newYork).toMatch(/:2026-12-25$/)
    expect(newYork).not.toBe(chicago)
    expect(h.build).toHaveBeenCalledTimes(2)
  })

  it('an 18th birthday changes the birth part, a new saju year does not', async () => {
    // The birth part holds every year and cycle of the life and marks none as "now", so only love and marriage
    // (from 18 on) and, late in life, the last year of the table depend on the day.
    const births = async (birthDate: string, ...days: string[]) => {
      h.set.mockClear()
      for (const day of days) await ensure({ birthDate }, new Date(`${day}T18:00:00Z`))
      return new Set(keys().filter((k) => k.includes(':birth:'))).size
    }
    expect(await births('2009-01-20', '2027-01-19', '2027-01-20')).toBe(2)
    expect(await births('2009-01-20', '2027-01-20', '2027-02-10')).toBe(1)
    expect(await births('1936-05-05', '2026-12-30', '2027-01-02')).toBe(2)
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

  it('the long form has the Zi Wei tables, with both systems; the short form keeps texts of its own', async () => {
    const asked = () => h.build.mock.calls.map(([, on]) => (on as { ziwei?: boolean }).ziwei)
    await ensure()
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    await ensure()
    vi.unstubAllEnvs()
    expect(asked()).toEqual([true, false])
    expect(keys().map((k) => /:s11([a-z\d]*):/.exec(k)?.[1])).toEqual(['z1m', 'z1m', '', ''])
    // One system alone has no Zi Wei.
    h.set.mockClear()
    await ensure({}, NOW, 'en', { saju: true, astro: false })
    expect(keys()[0]).toContain(':s10m:')
  })

  it('a store that throws costs no answer', async () => {
    h.get.mockRejectedValueOnce(new Error('away')).mockRejectedValueOnce(new Error('away'))
    h.set.mockRejectedValueOnce(new Error('away'))
    expect(await ensure()).toEqual(WHOLE)
  })

  it('a build that fails is not stored and the next one tries again', async () => {
    h.build.mockRejectedValueOnce(new Error('engine'))
    await expect(ensure()).rejects.toThrow('engine')
    expect(h.set).not.toHaveBeenCalled()
    expect(await ensure()).toEqual(WHOLE)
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

describe('the facts and times of a long answer', () => {
  it('stand after the tables of the day, are made once and kept with them', async () => {
    expect((await ensure()).dailyContext).toBe(`${TODAY}\n\nMENU`)
    expect((await ensure()).dailyContext).toBe(`${TODAY}\n\nMENU`)
    expect(h.menu).toHaveBeenCalledTimes(1)
    expect(h.menu.mock.calls[0][1]).toMatchObject({ lang: 'en', sources: BOTH, ziwei: true })
  })

  it('are not in the short form, and the two never read the text of the other', async () => {
    const saju = { saju: true, astro: false }
    await ensure({}, NOW, 'en', saju)
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    const short = await ensure({}, NOW, 'en', saju)
    vi.unstubAllEnvs()
    expect(short.dailyContext).toBe('DAYS')
    expect(h.menu).toHaveBeenCalledTimes(1)
  })

  it('days that could not be counted: the rest is used, and counted again after 60 seconds', async () => {
    h.menu.mockResolvedValueOnce({ text: 'MENU WITHOUT DAYS', whole: false })
    expect((await ensure()).dailyContext).toBe(`${TODAY}\n\nMENU WITHOUT DAYS`)
    expect(ttls()).toEqual([60, 60])
  })

  it('a failure costs no answer, is tried again after 60 seconds and says no birth data', async () => {
    h.menu.mockRejectedValueOnce(new Error('no pillars for 1991-04-12'))
    expect(await ensure()).toEqual({ ...WHOLE, dailyContext: TODAY })
    expect(ttls()).toEqual([60, 60])
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('facts and times failed'),
      expect.anything()
    )
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toMatch(/1991|04-12/)
  })
})

describe('a table that is not there', () => {
  const errors = () => vi.mocked(logger.error).mock.calls

  it('is calculated once more, and then nobody hears of it', async () => {
    h.lost = { transits: 1 }
    expect(await ensure()).toEqual(WHOLE)
    expect(h.build).toHaveBeenCalledTimes(2)
    expect(ttls()).toEqual([2592000, 86400])
    expect(errors()).toEqual([])
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('whole after a second calculation'),
      expect.objectContaining({ tables: 'transits' })
    )
  })

  it('is named when it is still missing, for 60 seconds, also out of the store', async () => {
    h.lost = { transits: 2 }
    const without = { ...WHOLE, dailyContext: 'DAYS', missing: [{ table: 'transits' }] }
    expect(await ensure()).toEqual(without)
    expect(h.build).toHaveBeenCalledTimes(2)
    expect(ttls()).toEqual([60, 60])
    // What is known to be missing is not a damaged copy.
    expect(await ensure()).toEqual(without)
    expect(h.build).toHaveBeenCalledTimes(2)
  })

  it('rings the alarm once an hour, with table names and the situation but no birth data', async () => {
    h.lost = { transits: 4 }
    h.once.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await ensure({ birthTimeUnknown: true })
    await ensureCounselorContext(BODY, 'user-2', 'ko', BOTH, NOW)
    expect(errors()).toEqual([
      [
        '[counselor data] tables missing after a second calculation',
        { tables: 'transits', situation: 'one person, en, saju+astro, birth time unknown' },
      ],
    ])
    const [first, second] = h.once.mock.calls
    expect(first).toEqual(['alarm:sheet:tables:transits', '1', 3600])
    expect(second).toEqual(first)
    const said = JSON.stringify([errors(), vi.mocked(logger.warn).mock.calls, h.once.mock.calls])
    expect(said).not.toMatch(/1991|04-12|08:20|41\.88|87\.63|Chicago|user-/)
  })

  it('a birth table: that system is left out, as when it cannot be calculated at all', async () => {
    h.lost = { chart: 2 }
    const { stableContext, dailyContext, unavailable, ...rest } = await ensure()
    expect([stableContext, dailyContext]).toEqual(['NATAL\n\nYEARS', 'DAYS\n\nMENU'])
    expect(unavailable).toEqual(['astro'])
    // The facts and times say nothing of the system that is left out.
    expect(h.menu.mock.calls[0][1]).toMatchObject({ sources: { saju: true, astro: false } })
    expect(rest).toEqual({})
    expect(ttls()).toEqual([60, 60])
    expect(errors()).toHaveLength(1)
    // Read back from the store it is still said.
    expect(await ensure()).toMatchObject({ unavailable: ['astro'] })
    expect(h.build).toHaveBeenCalledTimes(3)
  })

  it('the birth tables of every chosen system: no text to answer from, and nothing is stored', async () => {
    h.lost = { chart: 2, natal: 2 }
    await expect(ensure()).rejects.toThrow(/none of the chosen systems/)
    h.lost = { natal: 2 }
    await expect(ensure({}, NOW, 'en', { saju: true, astro: false })).rejects.toThrow()
    expect(h.set).not.toHaveBeenCalled()
    expect(errors()).toHaveLength(2)
  })

  it('a damaged stored copy is thrown away and made new', async () => {
    await ensure()
    const [birth, today] = keys()
    const damaged: Array<[string, unknown]> = [
      [birth, 'NATAL\n\nCHART'],
      [birth, { not: 'a text' }],
      [today, { today: 'DAYS', unavailable: [] }],
      [today, { unavailable: [] }],
      [today, 'DAYS\n\nSKY'],
      [today, { today: '', unavailable: [] }],
      // Says that nothing could be calculated: such a text was never stored, and nothing can be answered from it.
      [today, { today: '', unavailable: ['saju', 'astro'] }],
      // Says that the chart is missing for a reason, but the days are not there either.
      [today, { today: 'SKY', unavailable: [], missing: [{ table: 'transits' }] }],
    ]
    for (const [i, [key, value]] of damaged.entries()) {
      store.set(key, value)
      expect(await ensure(), `copy ${i}`).toEqual(WHOLE)
      expect(h.build, `copy ${i}`).toHaveBeenCalledTimes(i + 2)
      expect(await ensure(), `copy ${i}`).toEqual(WHOLE)
      expect(h.build, `copy ${i}`).toHaveBeenCalledTimes(i + 2)
    }
    expect(errors()).toEqual([])
  })
})

describe('the person of the tables', () => {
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
