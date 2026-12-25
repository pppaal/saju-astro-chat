import { calculateZiweiChart, type ZiweiBirthInput, type ZiweiChart } from '@/lib/ziwei'
import type { ZiweiByDirection, ZiweiOptions } from '@/lib/ziwei'
import { castChart } from '@/lib/ziwei/chart'
import { branchAt, pillarOf } from '@/lib/ziwei/data/ganzhi'
import { GENDERS } from '@/lib/ziwei/data/labels'
import type { StarId } from '@/lib/ziwei/data/stars'
import { resolveZiweiOptions } from '@/lib/ziwei/options'

export const B = '子丑寅卯辰巳午未申酉戌亥'
export const S = '甲乙丙丁戊己庚辛壬癸'
export const mod12 = (n: number): number => ((n % 12) + 12) % 12

/** Synthetic birth used as the worked example in docs/doctrine/ziwei.md §11. */
export const EXAMPLE: ZiweiBirthInput = {
  birthDate: '1990-06-15',
  birthTime: '10:30',
  gender: 'male',
  timezone: 'Asia/Seoul',
  longitude: 126.978,
}

export function chartOf(
  input: Partial<ZiweiBirthInput> = {},
  options: Partial<ZiweiOptions> = {}
): ZiweiChart {
  const result = calculateZiweiChart({ ...EXAMPLE, ...input }, options)
  if (result.status !== 'ok') throw new Error(`no chart: ${result.reason.id}`)
  return result.chart
}

/** Chart straight from the numbers the rules read, so every combination can be reached. */
export function castFrom(
  n: {
    yearStem: number
    yearBranch: number
    month: number
    day: number
    hour: number
    gender?: 'male' | 'female' | null
  },
  options: Partial<ZiweiOptions> = {}
): ZiweiChart {
  const lunar = {
    id: 'lunar_test',
    ko: '',
    en: '',
    hanja: '',
    year: 1984,
    month: n.month,
    day: n.day,
    leap: false,
    calendar: 'korean' as const,
  }
  const gender = n.gender === undefined ? 'male' : n.gender
  return castChart(
    {
      instant: '',
      timezone: '',
      civilDate: '1984-02-02',
      chartDate: '1984-02-02',
      solarTime: '',
      hour: branchAt(n.hour),
      lunar,
      month: n.month,
      yearPillar: pillarOf(n.yearStem, n.yearBranch),
    },
    gender && GENDERS[gender],
    resolveZiweiOptions(options)
  )
}

/** Branch character of a star, or null when it is not placed. */
export function starAt(chart: ZiweiChart, id: StarId): string | null {
  const palace = chart.palaces.find((p) => p.stars.some((s) => s.id === id))
  return palace ? palace.branch.hanja : null
}

/** Value of a direction-dependent part of a chart that has a gender. */
export function known<T>(part: ZiweiByDirection<T>): T {
  if (part.status !== 'known') throw new Error(`expected a known direction, got ${part.status}`)
  return part.value
}

/** Small fixed-seed generator: the same synthetic births on every run. */
export function seeded(seed: number): (limit: number) => number {
  let state = seed
  return (limit) => {
    state = (state * 1103515245 + 12345) % 2147483648
    return Math.floor((state / 2147483648) * limit)
  }
}
