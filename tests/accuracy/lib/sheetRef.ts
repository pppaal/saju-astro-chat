/**
 * What the tables must say about somebody's letters, worked out without the engine: pillars from the
 * Sun's place and the day count. Used by the tables of one person and of two.
 */
import * as sky from './sky'
import * as ref from './sajuRef'
import type { SheetCase } from './sheetPeople'

type Place = 'year' | 'month' | 'day' | 'hour'
const wrap = (n: number, m: number) => ((n % m) + m) % m

export const birthMsOf = (c: SheetCase, hm = c.person.birthTime) =>
  sky.wallToMs(c.person.birthDate, hm, c.person.timeZone)

/** Four pillars from first principles: solar terms from the Sun, the day from 23:00 local mean time. */
export function pillarsRef(c: SheetCase, hm = c.person.birthTime): Record<Place, string> {
  const ms = birthMsOf(c, hm)
  const local = new Date(ms + (c.person.longitude / 15) * 3_600_000)
  const hour = local.getUTCHours()
  const date = local.toISOString().slice(0, 10)
  const day = sky.dayPillarByAnchor(hour >= 23 ? sky.addDaysYmd(date, 1) : date)
  const k = Math.floor(wrap(sky.lonAt('Sun', ms) - 285, 360) / 30) // 0 = month of the Ox
  let year = Number(c.person.birthDate.slice(0, 4))
  if (ref.termInstantFor('寅', `${year}-02-04`) > ms) year -= 1
  const month = sky.pillarOfIndex(2 + 12 * (year - 1984) + wrap(k - 1, 12))
  const branch = Math.floor((hour + 1) / 2) % 12
  const stem = ((ref.STEMS.indexOf(day[0]) % 5) * 2 + branch) % 10
  return {
    year: ref.yearPillar(year),
    month,
    day,
    hour: ref.STEMS[stem] + ref.BRANCHES[branch],
  }
}
