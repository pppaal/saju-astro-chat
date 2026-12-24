/** Made-up people for the tests of the yearly report. */
import type { YearReportInput } from '@/lib/destiny/yearReport/facts'

export const NOW = new Date('2026-12-23T18:00:00Z')
export const YEAR = 2027

const at = (latitude: number, longitude: number, timezone: string) => ({
  latitude,
  longitude,
  timezone,
  userTimezone: timezone,
})
export const CITIES = [
  at(39.74, -104.99, 'America/Denver'),
  at(33.45, -112.07, 'America/Phoenix'),
  at(40.71, -74.01, 'America/New_York'),
  at(41.88, -87.63, 'America/Chicago'),
  at(34.05, -118.24, 'America/Los_Angeles'),
  at(47.61, -122.33, 'America/Los_Angeles'),
  at(29.76, -95.37, 'America/Chicago'),
  at(25.76, -80.19, 'America/New_York'),
  at(37.57, 126.98, 'Asia/Seoul'),
] as const

export function person(
  birthDate: string,
  birthTime: string | null,
  gender: 'female' | 'male' | 'other',
  city: (typeof CITIES)[number]
): YearReportInput {
  return {
    birthDate,
    birthTime,
    birthTimeUnknown: birthTime === null,
    gender,
    ...city,
  } as YearReportInput
}

/** A and B are the two people of the approved samples. */
export const A = person('1994-08-19', '09:55', 'female', CITIES[0])
export const B = person('1988-11-03', null, 'male', CITIES[1])
/** Seventeen on January 1, 2027. */
export const YOUNG = person('2009-04-12', '15:20', 'male', CITIES[3])
export const LATER = person('1965-06-27', '07:40', 'female', CITIES[7])

/** Small, fixed random numbers: the same people in every run. */
export function randomOf(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** n made-up births between two years, one in five without a birth time. */
export function births(seed: number, n: number, from = 1946, to = 2007): YearReportInput[] {
  const next = randomOf(seed)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]
  const two = (x: number) => String(x).padStart(2, '0')
  return Array.from({ length: n }, () => {
    const year = from + Math.floor(next() * (to - from + 1))
    const date = `${year}-${two(1 + Math.floor(next() * 12))}-${two(1 + Math.floor(next() * 28))}`
    const time =
      next() < 0.2 ? null : `${two(Math.floor(next() * 24))}:${two(Math.floor(next() * 60))}`
    return person(
      date,
      time,
      pick(['female', 'male', 'female', 'male', 'other'] as const),
      pick(CITIES)
    )
  })
}
