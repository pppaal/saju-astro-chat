/**
 * Independent saju calendar references: sexagenary year/month pillars from first
 * principles, 節 instants from a fresh Sun (tests/accuracy/lib/sky.ts), void pairs (旬空),
 * civil birthdays and the local-mean-solar day turn. No engine code is called.
 *
 *  - year pillar: 1984 is 甲子; the saju year turns at 立春 (Sun 315°).
 *  - month pillar: the 寅 month of 1984 is 丙寅 (五虎遁: 甲/己 years open with 丙寅); months
 *    turn at the 節 (Sun 285° + 30°k, 小寒 = 丑) and advance one place a month.
 *  - void pair: the two branches its 旬 (ten-day run from a 甲 day) does not reach.
 */
import * as sky from './sky'

const DAY_MS = 86_400_000
export const STEMS = '甲乙丙丁戊己庚辛壬癸'
export const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const yearPillar = (sajuYear: number): string => sky.pillarOfIndex(sajuYear - 1984)

/** Instant of the Sun reaching `lon` near a UTC instant. */
const termNear = (lon: number, nearMs: number): number => sky.crossingMs('Sun', lon, nearMs, 4)

/** Civil date (zone) of the Sun reaching `lon` in the given calendar year's crossing near Feb 4 (立春). */
export function termDate(year: number, lon: number, timeZone: string): string {
  return sky.ymdIn(termNear(lon, Date.UTC(year, 1, 4, 12)), timeZone)
}

/** Solar longitude of the 節 that opens the month of a branch (丑 285°, 寅 315°, …, 子 255°). */
export const termLongitudeOfBranch = (branch: string): number =>
  (285 + 30 * ((BRANCHES.indexOf(branch) - 1 + 12) % 12)) % 360

/** The 節 instant opening the month of `branch`, near a civil date. */
export const termInstantFor = (branch: string, nearYmd: string): number =>
  termNear(termLongitudeOfBranch(branch), Date.parse(`${nearYmd}T12:00:00Z`))

/** Month pillar in force on a civil date in a zone (the month opens on the civil date of its 節). */
export function monthPillarOn(ymd: string, timeZone: string): string {
  const dayEnd = sky.wallToMs(sky.addDaysYmd(ymd, 1), '00:00', timeZone) - 1
  const lon = sky.lonAt('Sun', dayEnd)
  const k = Math.floor(((((lon - 285) % 360) + 360) % 360) / 30) // 0 = 丑 (小寒) … 11 = 子 (大雪)
  const branchIdx = (1 + k) % 12
  let year = Number(ymd.slice(0, 4))
  if (termNear(315, Date.UTC(year, 1, 4, 12)) > dayEnd) year -= 1
  const m = (branchIdx - 2 + 12) % 12 // 0 = 寅 … 11 = 丑
  return sky.pillarOfIndex(2 + 12 * (year - 1984) + m)
}

export const weekdayOf = (ymd: string): string => WEEKDAYS[new Date(`${ymd}T12:00:00Z`).getUTCDay()]

/** 旬空: the two branches the ten-day run of a day pillar does not reach. */
export function voidPair(dayPillar: string): string[] {
  const i = sky.sexagenaryIndex(dayPillar)
  const b0 = (i - (i % 10)) % 12
  return [BRANCHES[(b0 + 10) % 12], BRANCHES[(b0 + 11) % 12]]
}

/** Textbook elements: stems pair up 木火土金水, branches by season. */
export const ELEMENT_OF_STEM: Record<string, string> = Object.fromEntries(
  [...'甲乙丙丁戊己庚辛壬癸'].map((s, i) => [
    s,
    ['Wood', 'Fire', 'Earth', 'Metal', 'Water'][Math.floor(i / 2)],
  ])
)
export const ELEMENT_OF_BRANCH: Record<string, string> = {
  寅: 'Wood',
  卯: 'Wood',
  巳: 'Fire',
  午: 'Fire',
  申: 'Metal',
  酉: 'Metal',
  亥: 'Water',
  子: 'Water',
  辰: 'Earth',
  未: 'Earth',
  戌: 'Earth',
  丑: 'Earth',
}

/** Civil birthday of age N (Feb 29 → Mar 1 in common years, the engine's documented rule). */
export function civilBirthday(birthDate: string, age: number): string {
  const [y, m, d] = birthDate.split('-').map(Number)
  return new Date(Date.UTC(y + age, m - 1, d)).toISOString().slice(0, 10)
}

/** Days in a tropical year — the 3 days = 1 year daeun conversion (independent of the engine constant). */
export const TROPICAL_YEAR_DAYS = 365.2422

/**
 * The precise first daeun turn (F4): the birth instant plus the distance to the nearest 節
 * in the run direction (forward: the next 節 after birth; backward: the last one before it),
 * at 3 days = 1 year with no rounding. 節 = Sun at 15° + 30°k (立春 315°, 驚蟄 345°, …).
 */
export function daeunStartMs(birthMs: number, forward: boolean): number {
  const lon0 = sky.lonAt('Sun', birthMs)
  const k = (lon0 - 15) / 30
  const target = (((15 + 30 * (forward ? Math.ceil(k) : Math.floor(k))) % 360) + 360) % 360
  const approxDays = ((((target - lon0) % 360) + 540) % 360) - 180 // signed, |…| ≤ 30°
  const term = sky.crossingMs('Sun', target, birthMs + (approxDays / 0.9856) * DAY_MS, 4)
  const diff = forward ? term - birthMs : birthMs - term
  return birthMs + (diff * TROPICAL_YEAR_DAYS) / 3
}

/** Completed years on a civil date. */
export function ageOn(birthDate: string, todayYmd: string): number {
  let age = Number(todayYmd.slice(0, 4)) - Number(birthDate.slice(0, 4))
  while (age > 0 && civilBirthday(birthDate, age) > todayYmd) age--
  return age
}

/**
 * Civil 'HH:MM' inside the birth date at which the saju day turns (23:00 local mean solar
 * time at `longitude`), or null when no turn falls inside that civil day.
 */
export function meanSolarDayTurn(ymd: string, longitude: number, timeZone: string): string | null {
  for (const d0 of [sky.addDaysYmd(ymd, -1), ymd]) {
    const [y, m, d] = d0.split('-').map(Number)
    const t = Date.UTC(y, m - 1, d, 23, 0) - (longitude / 15) * 3_600_000
    if (sky.ymdIn(t, timeZone) === ymd) return sky.hmIn(t + 30_000, timeZone)
  }
  return null
}

export const minutesOf = (hm: string | null): number =>
  hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : Number.NaN

export { DAY_MS }
