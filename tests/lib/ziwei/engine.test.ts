/** Contract of the whole engine: pure, plain data, labelled in three languages, options, speed. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  calculateZiweiChart,
  DEFAULT_ZIWEI_OPTIONS,
  listZiweiCandidates,
  resolveZiweiOptions,
  ZIWEI_ENGINE_VERSION,
  ZIWEI_OPTION_VALUES,
  ziweiDecade,
  ziweiHourAt,
  ziweiLayersAt,
  ziweiLayersNow,
  ziweiMonths,
  type ZiweiChart,
  type ZiweiOptions,
} from '@/lib/ziwei'
import { BRANCHES, pillarOf, STEMS } from '@/lib/ziwei/data/ganzhi'
import { STARS } from '@/lib/ziwei/data/stars'
import { chartOf, EXAMPLE, known, starAt } from './support'

const PLACE = { timezone: 'Asia/Seoul', longitude: 126.978 }
const NOW = new Date('2026-12-23T03:00:00Z')

afterEach(() => vi.useRealTimers())

describe('determinism', () => {
  it('the same birth gives the same chart whatever the clock says', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2001-01-01T00:00:00Z'))
    const first = JSON.stringify([chartOf(), ziweiLayersNow(chartOf(), PLACE, NOW)])
    vi.setSystemTime(new Date('2049-07-01T12:34:56Z'))
    const second = JSON.stringify([chartOf(), ziweiLayersNow(chartOf(), PLACE, NOW)])
    expect(second).toBe(first)
  })

  it('only ziweiLayersNow has a clock default, and it is a parameter', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    expect(ziweiLayersNow(chartOf(), PLACE)).toEqual(ziweiLayersNow(chartOf(), PLACE, NOW))
    const root = join(process.cwd(), 'src/lib/ziwei')
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) =>
      f.endsWith('.ts')
    )
    expect(files.length).toBeGreaterThan(20)
    const clockReads = files.flatMap((file) =>
      readFileSync(join(root, file), 'utf8')
        .split('\n')
        .filter((line) => /Date\.now|new Date\(\)|Math\.random|performance\.|console\./.test(line))
        .map((line) => `${file}: ${line.trim()}`)
    )
    expect(clockReads).toEqual(['layers.ts: now: Date = new Date()'])
  })

  it('a chart is plain JSON, and the layers work on a stored copy', () => {
    const chart = chartOf()
    const stored = JSON.parse(JSON.stringify(chart)) as ZiweiChart
    expect(stored).toEqual(chart)
    expect(ziweiLayersNow(stored, PLACE, NOW)).toEqual(ziweiLayersNow(chart, PLACE, NOW))
    expect(ziweiMonths(stored, 2027)).toEqual(ziweiMonths(chart, 2027))
  })

  it('does not change its input or share state between charts', () => {
    const input = Object.freeze({ ...EXAMPLE })
    const options = Object.freeze({ leapMonth: 'next' as const })
    const before = JSON.stringify(calculateZiweiChart(input, options))
    chartOf({ birthDate: '2001-01-30', gender: 'female' }, { transformations: 'zhongzhou' })
    expect(JSON.stringify(calculateZiweiChart(input, options))).toBe(before)
  })

  it('stamps the engine version on both kinds of result', () => {
    expect(Number.isInteger(ZIWEI_ENGINE_VERSION)).toBe(true)
    expect(chartOf().engineVersion).toBe(ZIWEI_ENGINE_VERSION)
    expect(calculateZiweiChart({ ...EXAMPLE, birthTime: null })).toMatchObject({
      engineVersion: ZIWEI_ENGINE_VERSION,
    })
  })
})

describe('every item has an id and three names', () => {
  type Named = { id: string; ko: string; en: string; hanja: string }
  function* named(value: unknown): Generator<Named> {
    if (Array.isArray(value)) {
      for (const item of value) yield* named(item)
    } else if (value && typeof value === 'object') {
      if ('id' in value) yield value as Named
      yield* named(Object.values(value))
    }
  }
  const results = [
    ...['1990-06-15', '2023-04-10', '2024-02-09', '1991-11-05'].flatMap((birthDate) => {
      const chart = chartOf({ birthDate }, { unspecifiedGender: 'both' })
      return [chart, ziweiLayersNow(chart, PLACE, NOW), ziweiDecade(chart, known(chart.decades)[2])]
    }),
    chartOf({ gender: null }),
    calculateZiweiChart({ ...EXAMPLE, birthTime: null }),
    listZiweiCandidates({ ...EXAMPLE, birthTime: null }),
  ]

  it('Korean in Hangul, English without Korean, hanja filled in, stable ids', () => {
    let count = 0
    for (const item of named(results)) {
      count++
      expect(item.id).toMatch(/^[\w:+.-]+$/)
      expect(item.ko, item.id).toMatch(/[가-힣]/)
      expect(item.en, item.id).toMatch(/[A-Za-z]/)
      expect(item.en, item.id).not.toMatch(/[가-힣]/)
      expect(item.hanja, item.id).toMatch(/\p{Script=Han}/u)
      expect(item.hanja, item.id).not.toMatch(/[가-힣]/)
    }
    expect(count).toBeGreaterThan(5000)
  })

  it('one id always means one name, also where Korean readings collide', () => {
    const names = new Map<string, string>()
    for (const { id, ko, en, hanja } of named(results)) {
      // Notices, flights and candidates carry the facts of their own chart in the text.
      if (/^(natal|flight|year_|month_|day_|hour_|decade_|childhood_)/.test(id)) continue
      if (id.includes(':')) continue
      const text = `${ko}|${en}|${hanja}`
      expect(names.get(id) ?? text, id).toBe(text)
      names.set(id, text)
    }
    const byKo = Object.values(STARS).filter((s) => s.ko === '천월')
    expect(byKo.map((s) => s.hanja)).toEqual(['天鉞', '天月'])
  })

  it('star, stem, branch and pillar ids are unique, and star names are not repeated', () => {
    const stars = Object.entries(STARS)
    expect(stars.every(([key, s]) => key === s.id)).toBe(true)
    expect(stars).toHaveLength(69)
    expect(new Set(stars.map(([, s]) => s.hanja)).size).toBe(69)
    expect(new Set(stars.map(([, s]) => s.en)).size).toBe(69)
    const pillars = Array.from({ length: 60 }, (_, i) => pillarOf(i % 10, i % 12))
    expect(new Set([...STEMS, ...BRANCHES, ...pillars].map((x) => x.id)).size).toBe(82)
    expect(pillars.map((p) => p.index)).toEqual(Array.from({ length: 60 }, (_, i) => i))
  })

  it('ids inside one chart list are unique', () => {
    const chart = chartOf()
    const lists = [
      chart.palaces,
      chart.palaces.flatMap((p) => p.stars),
      chart.transformations,
      chart.flights,
      chart.childhood,
      known(chart.decades),
      chart.combinations,
      chart.rings.suiqian.items,
      ...chart.combinations.map((c) => c.formedBy),
    ]
    for (const list of lists) {
      const ids = list.map((x: { id: string }) => x.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })
})

describe('options', () => {
  it('the documented default is the first value of each list, and the chart reports it', () => {
    const first = Object.fromEntries(
      Object.entries(ZIWEI_OPTION_VALUES).map(([key, values]) => [key, values[0]])
    )
    expect(DEFAULT_ZIWEI_OPTIONS).toEqual(first)
    expect(chartOf().options).toEqual(DEFAULT_ZIWEI_OPTIONS)
    expect(chartOf({}, { leapMonth: undefined }).options).toEqual(DEFAULT_ZIWEI_OPTIONS)
  })

  it('refuses an unknown option or value', () => {
    expect(() => resolveZiweiOptions({ leapMonth: 'maybe' as never })).toThrow(/invalid/)
    expect(() => resolveZiweiOptions({ leap: 'split' } as never)).toThrow(/invalid/)
    expect(() => resolveZiweiOptions({ toString: 'x' } as never)).toThrow(/invalid/)
  })

  it('every other value changes some chart, and leaves the default one alone', () => {
    const births = [
      { birthDate: '1990-06-15' },
      { birthDate: '2023-03-22' },
      { birthDate: '2023-04-10' },
      { birthDate: '2024-02-09' },
      { birthDate: '2024-02-09', birthTime: '23:45' },
      { birthDate: '2012-05-25', birthTime: '11:25', gender: 'female' as const },
      { birthDate: '1991-11-05', birthTime: '11:25', gender: null },
      { birthDate: '2022-06-15', gender: null },
    ]
    const cast = (options: Partial<ZiweiOptions>) =>
      births.map((b) => {
        const { options: _o, notices: _n, transformationTable: _t, ...rest } = chartOf(b, options)
        return JSON.stringify(rest)
      })
    const base = cast({})
    for (const [key, values] of Object.entries(ZIWEI_OPTION_VALUES)) {
      expect(cast({ [key]: values[0] })).toEqual(base)
      for (const value of values.slice(1)) {
        expect(cast({ [key]: value }), `${key}=${value}`).not.toEqual(base)
      }
    }
  })

  it('star options move only the stars they name', () => {
    // 1990 is 庚午, month 5: 天馬 by year 申, by month 申. 1991 辛未, month 5 (午): 巳, then 申.
    const xin = { birthDate: '1991-06-20' }
    expect(starAt(chartOf(xin), 'tianma')).toBe('巳')
    expect(starAt(chartOf(xin, { tianmaBy: 'birth-month' }), 'tianma')).toBe('申')
    // 辛: 魁 午 鉞 寅 today, the other way round in the 全書 e-text.
    const at = (chart: ZiweiChart) => [starAt(chart, 'tiankui'), starAt(chart, 'tianyue_noble')]
    expect(at(chartOf(xin))).toEqual(['午', '寅'])
    expect(at(chartOf(xin, { kuiYue: 'quanshu' }))).toEqual(['寅', '午'])
    // 丙 and 丁: 亥酉 today, 亥戌 in the e-text.
    const bing = { birthDate: '1986-06-20' }
    expect(at(chartOf(bing))).toEqual(['亥', '酉'])
    expect(at(chartOf(bing, { kuiYue: 'quanshu' }))).toEqual(['亥', '戌'])
    // 中州派: life master by birth-year branch (未 武曲), 天傷 and 天使 swapped for yin-year men.
    const zhongzhou = chartOf(xin, { lifeMasterBy: 'birth-year', tianshangTianshi: 'zhongzhou' })
    expect(zhongzhou.lifeMaster.hanja).toBe('武曲')
    const palaceOf = (id: string) =>
      zhongzhou.palaces.find((p) => p.stars.some((s) => s.id === id))?.id
    expect([palaceOf('tianshang'), palaceOf('tianshi')]).toEqual(['health', 'friends'])
  })
})

describe('speed', () => {
  /** Best of five rounds, so a busy machine does not fail the check. */
  const fastest = (perRound: number, run: (i: number) => void): number => {
    const rounds = Array.from({ length: 5 }, () => {
      const start = performance.now()
      for (let i = 0; i < perRound; i++) run(i)
      return (performance.now() - start) / perRound
    })
    return Math.min(...rounds)
  }

  // Measured about 1 ms, 4 ms and 9 ms. The limits leave room for a slow test machine.
  it('a chart takes a few milliseconds, all layers and an unknown hour some more', () => {
    const chart = chartOf()
    const born = (i: number) => ({ birthDate: `19${50 + (i % 50)}-06-15` })
    expect(fastest(20, (i) => chartOf(born(i)))).toBeLessThan(20)
    const target = (i: number) => `20${27 + (i % 20)}-05-05`
    const layers = (i: number) => [
      ziweiLayersAt(chart, target(i)),
      ziweiHourAt(chart, target(i), 3),
    ]
    expect(fastest(10, layers)).toBeLessThan(60)
    const unknown = (i: number) => calculateZiweiChart({ ...EXAMPLE, ...born(i), birthTime: null })
    expect(fastest(5, unknown)).toBeLessThan(150)
  }, 30_000)
})
