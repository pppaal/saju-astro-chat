/**
 * The days that the site calendar marks "Take it easy" for one person, month by month. The new yearly
 * report must not call such a day a good one. Same calculation, same day zone, same marks as /calendar;
 * nothing is stored here for a visitor who only looks.
 */
import type { YearReportBirthSnapshot } from '@/lib/destiny/yearReport/input'
import type { EasyDayLoader } from '@/lib/destiny/twoReports'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import type { BirthInput } from '../calendar/loadTierData'
import { loadPlainMonth, natalLoader } from '../calendar/plainMonthServer'

/** The calendar knows two sexes, as in its own birth form. */
const calendarBirth = (s: YearReportBirthSnapshot): BirthInput => ({
  birthDate: s.birthDate,
  birthTime: s.birthTime ?? resolveBirthTimeAnchor('', true).time,
  gender: s.gender === 'female' ? 'female' : 'male',
  latitude: s.latitude ?? defaultLatitudeFor(s.birthTz),
  longitude: s.longitude ?? defaultLongitudeFor(s.birthTz),
  timeZone: s.birthTz,
  birthTimeUnknown: s.timeUnknown,
  birthCityUnknown: s.cityUnknown,
})

const doNotStore = () => {}

export function yearEasyDays(snapshot: YearReportBirthSnapshot, now: Date): EasyDayLoader {
  const birth = calendarBirth(snapshot)
  const chart = natalLoader(birth, now, doNotStore)
  let natal: ReturnType<typeof chart> | undefined
  return async (ym) => {
    const month = await loadPlainMonth({
      birth,
      natal: () => (natal ??= chart()),
      ym,
      // The marks are the same in both languages.
      locale: 'en',
      timeUnknown: snapshot.timeUnknown,
      now,
      deferWrite: doNotStore,
      dayZone: snapshot.datesTz,
    })
    return new Set(month.days.flatMap(({ iso, k }) => (k === 'easy' ? [iso] : [])))
  }
}
