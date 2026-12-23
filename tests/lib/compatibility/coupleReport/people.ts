/** Made-up people for the tests of the couple report. Nobody here exists. */
import type {
  CoupleKind,
  CouplePersonInput,
  CoupleReportInput,
  CoupleReportOptions,
} from '@/lib/compatibility/coupleReport/types'

/** Wednesday, December 23, 2026, one in the afternoon in New York. */
export const NOW = new Date('2026-12-23T18:00:00Z')
export const OPTIONS: CoupleReportOptions = { now: NOW, timeZone: 'America/New_York' }

export const CITIES = [
  ['New York', 40.71, -74.01, 'America/New_York'],
  ['Boston', 42.36, -71.06, 'America/New_York'],
  ['Miami', 25.76, -80.19, 'America/New_York'],
  ['Atlanta', 33.75, -84.39, 'America/New_York'],
  ['Chicago', 41.88, -87.63, 'America/Chicago'],
  ['Houston', 29.76, -95.37, 'America/Chicago'],
  ['Minneapolis', 44.98, -93.27, 'America/Chicago'],
  ['Denver', 39.74, -104.99, 'America/Denver'],
  ['Phoenix', 33.45, -112.07, 'America/Phoenix'],
  ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'],
  ['Seattle', 47.61, -122.33, 'America/Los_Angeles'],
  ['Honolulu', 21.31, -157.86, 'Pacific/Honolulu'],
  ['Toronto', 43.65, -79.38, 'America/Toronto'],
  ['Mexico City', 19.43, -99.13, 'America/Mexico_City'],
  ['London', 51.51, -0.13, 'Europe/London'],
  ['Mumbai', 19.08, 72.88, 'Asia/Kolkata'],
  ['Seoul', 37.57, 126.98, 'Asia/Seoul'],
  ['Sydney', -33.87, 151.21, 'Australia/Sydney'],
] as const

export type CityName = (typeof CITIES)[number][0]

export function placeOf(city: CityName): NonNullable<CouplePersonInput['place']> {
  const [label, latitude, longitude, timeZone] = CITIES.find(([name]) => name === city)!
  return { label, latitude, longitude, timeZone }
}

export const person = (
  name: string | null,
  birthDate: string,
  birthTime: string | null = null,
  city: CityName | null = null
): CouplePersonInput => ({ name, birthDate, birthTime, place: city && placeOf(city) })

export const MAYA = person('Maya', '1993-04-17', '07:40', 'Chicago')
export const ETHAN = person('Ethan', '1991-10-02', '21:15', 'Denver')
export const DANA = person('Dana', '1987-12-05', null, 'Boston')
export const LUIS = person('Luis', '1985-06-23', null, 'Miami')
export const RUTH = person('Ruth', '2001-11-19', '09:10', 'Atlanta')
export const OMAR = person('Omar', '2002-05-06', '23:30', 'Minneapolis')

/** The three samples of the plan and one for a crush. The first one filled in the form. */
export const SAMPLES: Readonly<
  Record<'dating' | 'married' | 'friends' | 'crush', CoupleReportInput>
> = {
  dating: { kind: 'dating', people: [MAYA, ETHAN] },
  married: { kind: 'married', people: [DANA, LUIS] },
  friends: { kind: 'friends', people: [RUTH, OMAR] },
  crush: { kind: 'crush', people: [ETHAN, MAYA] },
}

/** Numbers between 0 and 1, always the same ones for the same start. */
export function dice(start: number): () => number {
  let a = (20261223 ^ Math.imul(start + 1, 0x9e3779b1)) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const YEAR_MS = 365.2425 * 86_400_000
export type Ages = 'adults' | 'minors' | 'mixed'

/** Pair number `index`: ages 18 to 70 and at most 15 years apart, or with one or two under 18. */
export function randomPair(
  index: number,
  options: { ages?: Ages; times?: 'both' | 'first' | 'none'; cities?: boolean } = {}
): [CouplePersonInput, CouplePersonInput] {
  const { ages = 'adults', times = 'both', cities = true } = options
  const next = dice(index)
  const old = 18.05 + next() * 52
  const near =
    Math.max(18.05, old - 15) + next() * (Math.min(70, old + 15) - Math.max(18.05, old - 15))
  const young = () => 5 + next() * 12.9
  const [ageA, ageB] =
    ages === 'adults' ? [old, near] : ages === 'minors' ? [young(), young()] : [old, young()]
  const one = (name: string, age: number, timed: boolean): CouplePersonInput => {
    const [city] = CITIES[Math.floor(next() * CITIES.length)]
    const minute = Math.floor(next() * 1440)
    const two = (part: number) => String(part).padStart(2, '0')
    return person(
      name,
      new Date(NOW.getTime() - age * YEAR_MS).toISOString().slice(0, 10),
      timed ? `${two(Math.floor(minute / 60))}:${two(minute % 60)}` : null,
      cities ? city : null
    )
  }
  return [one('Alma', ageA, times !== 'none'), one('Bruno', ageB, times === 'both')]
}

export const inputOf = (
  kind: CoupleKind,
  [first, second]: [CouplePersonInput, CouplePersonInput]
): CoupleReportInput => ({ kind, people: [first, second] })
