/**
 * The tables a question adds: made once more when something is missing, the better of the two kept, the
 * rest named, and the answer is never lost over it. More on the tables that always go is in
 * tests/lib/destiny/sheetContext.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const once = vi.hoisted(() => vi.fn(async (): Promise<boolean | null> => true))
vi.mock('@/lib/cache/redis-cache', () => ({ cacheSetNx: once }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn() } }))

import { logger } from '@/lib/logger'
import type { TableNeed } from '@/lib/destiny/rawTables/manifest'
import { wholeExtras, wholeSheet, type ExtrasPlan } from '@/lib/destiny/rawTables/whole'

const person = {
  birthDate: '1991-04-12',
  birthTime: '08:20',
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex: null,
  timeZone: 'America/Chicago',
  latitude: 41.88,
  longitude: -87.63,
}
const need = (
  table: 'months' | 'transits' | 'chart',
  more: Partial<TableNeed> = {}
): TableNeed => ({
  table,
  part: 'today',
  system: table === 'months' ? 'saju' : 'astro',
  opens: `[${table}]`,
  rows: [],
  ...more,
})
const MONTHS = '[months]\n1'
const TRANSITS = '[transits]\n1'
const plan = (make: ExtrasPlan['make']): ExtrasPlan => ({
  people: [person, person],
  lang: 'en',
  sources: { saju: true, astro: true },
  make,
  needs: [need('months'), need('transits')],
})
beforeEach(() => vi.clearAllMocks())

describe('wholeExtras', () => {
  it('whole at once: one calculation, not a word in the log', async () => {
    const make = vi.fn(async () => [MONTHS, TRANSITS])
    expect(await wholeExtras(plan(make))).toEqual({
      tables: `${MONTHS}\n\n${TRANSITS}`,
      missing: [],
    })
    expect(make).toHaveBeenCalledTimes(1)
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('a first calculation that throws is made again', async () => {
    const make = vi.fn(async () => [MONTHS, TRANSITS])
    make.mockRejectedValueOnce(new Error('away'))
    expect(await wholeExtras(plan(make))).toMatchObject({ missing: [] })
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('still missing: the better of the two goes, the rest is named, the alarm rings', async () => {
    const make = vi.fn(async (): Promise<string[]> => [MONTHS])
    make.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('away'))
    expect(await wholeExtras(plan(make))).toEqual({
      tables: '',
      missing: [
        { table: 'months', asked: true },
        { table: 'transits', asked: true },
      ],
    })
    make.mockResolvedValueOnce([MONTHS]).mockResolvedValueOnce([])
    expect(await wholeExtras(plan(make))).toEqual({
      tables: MONTHS,
      missing: [{ table: 'transits', asked: true }],
    })
    expect(make).toHaveBeenCalledTimes(4)
    expect(vi.mocked(logger.error).mock.calls.at(-1)).toEqual([
      '[counselor data] added tables missing after a second calculation',
      { tables: 'transits', situation: 'two people, en, saju+astro, sex unknown' },
    ])
  })

  it('rows of somebody else are made again, and then left out and named', async () => {
    const born = person.birthDate
    const months = need('months', { born })
    const row = (letters: string) => `[months]\n2027-02-04~2027-03-05 | 壬寅 | x | ${letters}`
    // Born on a 壬子 day in a 辛未 year.
    const own = row('day 子 punishment, year 未 harm')
    const make = vi.fn(async () => [row('day 申 clash'), TRANSITS])
    make
      .mockResolvedValueOnce([row('day 申 clash'), TRANSITS])
      .mockResolvedValueOnce([own, TRANSITS])
    const needs = [months, need('transits')]
    expect(await wholeExtras({ ...plan(make), needs })).toMatchObject({ missing: [] })
    expect(await wholeExtras({ ...plan(make), needs })).toEqual({
      tables: TRANSITS,
      missing: [{ table: 'months', asked: true }],
    })
    expect(make).toHaveBeenCalledTimes(4)
  })

  it('the alarm counts rows and never says which: an age or a date can be birth data', async () => {
    const rows = [1991, 1992].map((y) => ({ starts: `${y} | `, label: `${y}` }))
    await wholeExtras({ ...plan(async () => [MONTHS]), needs: [need('months', { rows })] })
    const [, said] = vi.mocked(logger.error).mock.calls[0]
    expect(said).toMatchObject({ tables: 'months', rows: 2 })
    expect(JSON.stringify([said, once.mock.calls])).not.toContain('199')
  })
})

describe('wholeSheet', () => {
  it('a system without its birth table is switched off and the rest is made without it', async () => {
    const make = vi.fn(async ({ astro }: { astro: boolean }) => ({
      birth: '',
      today: astro ? `${MONTHS}\n\n${TRANSITS}` : MONTHS,
    }))
    const { people, lang, sources } = plan(async () => [])
    const sheet = await wholeSheet({
      people,
      lang,
      sources,
      make,
      needs: ({ astro }) => [
        need('months'),
        ...(astro ? [need('transits'), need('chart', { base: true })] : []),
      ],
    })
    expect(sheet).toEqual({ birth: '', today: MONTHS, unavailable: ['astro'] })
    expect(make.mock.calls.map(([on]) => on.astro)).toEqual([true, true, false])
  })
})
