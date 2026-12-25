/**
 * What a sheet must say about somebody's letters, worked out without the engine: pillars from the
 * Sun's place and the day count, relations from the textbook tables. Used by the sheet of one
 * person and the sheet of two.
 */
import * as sky from './sky'
import * as ref from './sajuRef'
import { pairKinds, TRINES } from './relationRef'
import type { Place } from './parseSheet'
import type { SheetCase } from './sheetPeople'

const PLACES: Place[] = ['year', 'month', 'day', 'hour']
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
export const known = (c: SheetCase) =>
  PLACES.filter((p) => p !== 'hour' || !c.person.birthTimeUnknown)

export const KIND: Record<string, string> = {
  combine: 'join',
  union: 'join',
  clash: 'clash',
  punishment: 'friction',
}
/** What the two letters of a period do to the birth letters, from the textbook tables. */
export function meetsRef(
  luck: string,
  natal: Partial<Record<Place, string>>,
  long: boolean
): string[] {
  const out = new Set<string>()
  const branches = Object.values(natal).map((p) => p[1])
  const group = TRINES.find((t) => t.group.includes(luck[1]))!.group
  const full = [...group].every((b) => b === luck[1] || branches.includes(b))
  for (const [place, gz] of Object.entries(natal)) {
    for (const k of pairKinds(luck[0], gz[0], 'stem')) out.add(`${KIND[k]} ${place} ${gz[0]}`)
    const kinds = pairKinds(luck[1], gz[1], 'branch').flatMap((k) => KIND[k] ?? [])
    if (gz[1] !== luck[1] && group.includes(gz[1])) {
      // A half trio needs its middle letter.
      if (full) kinds.push('trio')
      else if ([gz[1], luck[1]].includes(group[1])) kinds.push('half')
    }
    if (long && gz[1] === luck[1] && !kinds.length) kinds.push('same')
    for (const k of kinds) out.add(`${k} ${place} ${gz[1]}`)
  }
  return [...out].sort()
}
