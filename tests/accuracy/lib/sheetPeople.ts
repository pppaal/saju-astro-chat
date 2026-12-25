/**
 * Made-up births for the counselor sheet: the same seed gives the same people. Every mix occurs:
 * birth time or city unknown, sex not given, children and very old people, both halves of the globe.
 */
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import type { SheetPerson } from '@/lib/destiny/sheetRows'

const PLACES: Array<[string, number, number]> = [
  ['Asia/Seoul', 37.57, 126.98],
  ['Asia/Seoul', 35.18, 129.08],
  ['America/Los_Angeles', 34.05, -118.24],
  ['America/New_York', 40.71, -74.01],
  ['America/Chicago', 46.79, -92.1],
  ['America/Sao_Paulo', -23.55, -46.63],
  ['Europe/London', 51.51, -0.13],
  ['Asia/Kolkata', 19.08, 72.88],
  ['Australia/Sydney', -33.87, 151.21],
]

/** Small seeded generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SheetCase {
  person: SheetPerson
  now: Date
  viewerTimeZone: string
}

export function sheetCases(count: number, seed: number): SheetCase[] {
  const rnd = seeded(seed)
  const int = (from: number, to: number) => from + Math.floor(rnd() * (to - from + 1))
  const two = (n: number) => String(n).padStart(2, '0')
  return Array.from({ length: count }, (_, i): SheetCase => {
    const [timeZone, lat, lon] = PLACES[int(0, PLACES.length - 1)]
    const birthTimeUnknown = i % 4 === 1
    const birthCityUnknown = i % 5 === 2
    // Every eighth is a child or a teenager on the day of the question.
    const birthDate = `${i % 8 === 5 ? int(2011, 2024) : int(1938, 2008)}-${two(int(1, 12))}-${two(int(1, 28))}`
    return {
      person: {
        birthDate,
        birthTime: birthTimeUnknown ? '12:00' : `${two(int(0, 23))}:${two(int(0, 59))}`,
        birthTimeUnknown,
        birthCityUnknown,
        sex: i % 6 === 3 ? null : rnd() < 0.5 ? 'female' : 'male',
        timeZone,
        latitude: birthCityUnknown ? defaultLatitudeFor(timeZone) : lat,
        longitude: birthCityUnknown ? defaultLongitudeFor(timeZone) : lon,
      },
      now: new Date(Date.UTC(int(2026, 2031), int(0, 11), int(1, 28), int(0, 23), int(0, 59))),
      viewerTimeZone: rnd() < 0.7 ? timeZone : PLACES[int(0, PLACES.length - 1)][0],
    }
  })
}
export const describeCase = (c: SheetCase) =>
  `${c.person.birthDate} ${c.person.birthTimeUnknown ? 'time unknown' : c.person.birthTime} ${c.person.timeZone}${c.person.birthCityUnknown ? ' city unknown' : ''} ${c.person.sex ?? 'sex unknown'}, asked ${c.now.toISOString()} in ${c.viewerTimeZone}`
