/**
 * Made-up births at the edges of the calculation, for the check of the raw tables: 29 February, the hours
 * around midnight, the days the saju year turns, newborns and people of a hundred, the day before and the
 * day of an 18th birthday, both ends of the globe.
 */
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import { sheetCases, type SheetCase } from './sheetPeople'

const PLACE = {
  Seoul: ['Asia/Seoul', 37.57, 126.98],
  Chicago: ['America/Chicago', 41.88, -87.63],
  Sydney: ['Australia/Sydney', -33.87, 151.21],
  Ushuaia: ['America/Argentina/Ushuaia', -54.8, -68.3],
  Tromso: ['Europe/Oslo', 69.65, 18.96],
  Svalbard: ['Arctic/Longyearbyen', 78.22, 15.64],
} as const

type Edge = [
  birthDate: string,
  birthTime: string,
  place: keyof typeof PLACE,
  sex: SheetPerson['sex'],
  asked: string,
]
const EDGES: Edge[] = [
  // 29 February, asked in a year without one.
  ['1960-02-29', '08:10', 'Chicago', 'female', '2026-02-28'],
  ['2000-02-29', '23:45', 'Seoul', 'male', '2027-03-01'],
  // Around midnight.
  ['1978-06-14', '00:00', 'Seoul', 'male', '2026-12-26'],
  ['1978-06-14', '23:59', 'Chicago', 'female', '2026-12-31'],
  ['1991-11-02', '23:20', 'Seoul', 'female', '2027-01-01'],
  ['1991-11-02', '00:20', 'Seoul', 'male', '2027-02-03'],
  // The saju year turns in the first days of February.
  ['1985-02-03', '23:50', 'Seoul', 'female', '2027-02-04'],
  ['1985-02-04', '06:15', 'Seoul', 'male', '2027-02-05'],
  ['1993-02-05', '03:30', 'Sydney', 'female', '2028-02-04'],
  // From the day of birth to a hundred.
  ['2026-12-25', '10:40', 'Chicago', 'male', '2026-12-26'],
  ['2025-12-26', '04:05', 'Seoul', 'female', '2026-12-26'],
  ['2008-12-27', '15:30', 'Sydney', 'male', '2026-12-26'],
  ['2008-12-26', '15:30', 'Sydney', 'female', '2026-12-26'],
  ['1941-07-09', '05:55', 'Chicago', 'female', '2026-12-26'],
  ['1931-03-21', '19:00', 'Seoul', 'male', '2026-12-26'],
  ['1927-01-02', '12:30', 'Chicago', 'male', '2026-12-26'],
  ['1926-12-20', '21:10', 'Seoul', 'female', '2026-12-26'],
  // Where houses are hard to count.
  ['1989-06-21', '02:00', 'Tromso', 'female', '2027-06-21'],
  ['1974-12-21', '13:00', 'Svalbard', 'male', '2026-12-21'],
  ['1966-01-15', '18:45', 'Ushuaia', 'female', '2027-07-15'],
]

export const edgeCases = (): SheetCase[] =>
  EDGES.map(([birthDate, birthTime, place, sex, asked]) => {
    const [timeZone, latitude, longitude] = PLACE[place]
    return {
      person: {
        birthDate,
        birthTime,
        birthTimeUnknown: false,
        birthCityUnknown: false,
        sex,
        timeZone,
        latitude,
        longitude,
      },
      now: new Date(`${asked}T17:00:00Z`),
      viewerTimeZone: timeZone,
    }
  })
/** The edges and as many others as it takes. */
export const manyCases = (count: number, seed: number): SheetCase[] => {
  const edges = edgeCases()
  return [...edges, ...sheetCases(count - edges.length, seed)]
}
