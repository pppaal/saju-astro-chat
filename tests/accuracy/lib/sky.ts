/**
 * Independent sky and calendar references for the counselor accuracy checks.
 *
 * Every helper here recomputes a value from first principles, so a test can compare
 * an engine value against it instead of against another engine value:
 *  - positions come from a fresh `swe_calc_ut` call on the Swiss Ephemeris binding
 *    (the astronomical source itself, not an engine wrapper such as natalToJD);
 *  - a UTC instant becomes a Julian day by plain arithmetic (UTC vs UT1 < 1 s);
 *  - civil dates in a zone come from `Intl.DateTimeFormat`, not from the engine's
 *    timezone helpers.
 *
 * Import this module only from a test file that unmocks swisseph
 * (`vi.unmock('swisseph')` and `vi.unmock('@/lib/astrology/foundation/ephe')`), after
 * `tests/helpers/realEphemeris` has confirmed the native module loads.
 */
import { getSwisseph } from '@/lib/astrology/foundation/ephe'

export const DAY_MS = 86_400_000
const JD_UNIX_EPOCH = 2440587.5

const swe = (): any => getSwisseph()

const BODY_IDS: Record<string, number> = {
  Sun: 0,
  Moon: 1,
  Mercury: 2,
  Venus: 3,
  Mars: 4,
  Jupiter: 5,
  Saturn: 6,
  Uranus: 7,
  Neptune: 8,
  Pluto: 9,
  'Mean Node': 10,
  'True Node': 11,
  'North Node': 11,
  Chiron: 15,
}

export const jdOfMs = (ms: number): number => ms / DAY_MS + JD_UNIX_EPOCH
export const msOfJd = (jd: number): number => (jd - JD_UNIX_EPOCH) * DAY_MS

/** Fresh ecliptic longitude (deg, 0..360) and speed (deg/day) of a body at a UTC instant. */
export function bodyAt(body: string, ms: number): { lon: number; speed: number } {
  const id = BODY_IDS[body]
  if (id === undefined) throw new Error(`sky.bodyAt: unknown body ${body}`)
  const sw = swe()
  const r = sw.swe_calc_ut(jdOfMs(ms), id, sw.SEFLG_SPEED)
  if (!r || 'error' in r) throw new Error(`swe_calc_ut failed for ${body}: ${r?.error}`)
  return { lon: r.longitude as number, speed: r.longitudeSpeed as number }
}

export const lonAt = (body: string, ms: number): number => bodyAt(body, ms).lon

/** Signed shortest arc a − b in degrees, −180..180. */
export const signedArc = (a: number, b: number): number => ((((a - b) % 360) + 540) % 360) - 180

/**
 * The instant (ms) near `nearMs` when `body` reaches ecliptic longitude `target`, found by
 * bisection on the signed arc. Only for bodies that move forward through the bracket
 * (the Sun always; the Moon over less than a day).
 */
export function crossingMs(
  body: string,
  target: number,
  nearMs: number,
  halfWindowDays = 3
): number {
  const f = (ms: number) => signedArc(lonAt(body, ms), target)
  let lo = nearMs - halfWindowDays * DAY_MS
  let hi = nearMs + halfWindowDays * DAY_MS
  if (f(lo) > 0 || f(hi) < 0) throw new Error(`crossingMs: ${body} ${target}° not bracketed`)
  for (let i = 0; i < 60 && hi - lo > 100; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) < 0) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Civil date 'YYYY-MM-DD' of a UTC instant in an IANA zone (Intl, not the engine). */
export function ymdIn(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Local wall clock 'HH:MM' of a UTC instant in an IANA zone. */
export function hmIn(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('hour')}:${get('minute')}`
}

/**
 * UTC instant of a local wall clock in a zone (first match on an overlap; a gap time
 * resolves with the offset in force just before the gap). Independent of the engine's
 * resolveBirthInstant: it searches the zone offset with Intl.
 */
export function wallToMs(ymd: string, hm: string, timeZone: string): number {
  const [y, mo, d] = ymd.split('-').map(Number)
  const [h, mi] = hm.split(':').map(Number)
  const naive = Date.UTC(y, mo - 1, d, h, mi)
  const offsetAt = (ms: number) => {
    const p = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(new Date(ms))
    const g = (t: string) => Number(p.find((x) => x.type === t)?.value)
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - ms
  }
  const candidates = [...new Set([offsetAt(naive - DAY_MS), offsetAt(naive + DAY_MS)])]
    .map((o) => naive - o)
    .filter((t) => offsetAt(t) === naive - t)
    .sort((a, b) => a - b)
  if (candidates.length) return candidates[0]
  return naive - offsetAt(naive - 3 * 3_600_000)
}

/** 'YYYY-MM-DD' + n days. */
export const addDaysYmd = (ymd: string, n: number): string =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)

/** Solar longitude of the 節 that opens saju month `termIndex` (1 = 小寒 285°, 2 = 立春 315°, …). */
export const termLongitude = (termIndex: number): number => (285 + (termIndex - 1) * 30) % 360

const STEMS = '甲乙丙丁戊己庚辛壬癸'
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'

/**
 * Sexagenary day pillar of a civil date from three published anchors, not from the
 * engine formula: 1949-10-01 甲子, 2000-01-01 戊午, 2026-12-07 乙卯. Each anchor must agree
 * with the others (checked by the iljin test), then any date counts whole days from one.
 */
export const DAY_PILLAR_ANCHORS: Array<[string, string]> = [
  ['1949-10-01', '甲子'],
  ['2000-01-01', '戊午'],
  ['2026-12-07', '乙卯'],
]
export function sexagenaryIndex(pillar: string): number {
  const s = STEMS.indexOf(pillar[0])
  const b = BRANCHES.indexOf(pillar[1])
  if (s < 0 || b < 0 || (s - b) % 2 !== 0) throw new Error(`not a sexagenary pillar: ${pillar}`)
  for (let i = 0; i < 60; i++) if (i % 10 === s && i % 12 === b) return i
  throw new Error('unreachable')
}
export const pillarOfIndex = (i: number): string =>
  `${STEMS[((i % 60) + 60) % 10]}${BRANCHES[((i % 60) + 60) % 12]}`
export function dayPillarByAnchor(ymd: string, anchor = DAY_PILLAR_ANCHORS[0]): string {
  const days = Math.round(
    (Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${anchor[0]}T00:00:00Z`)) / DAY_MS
  )
  return pillarOfIndex(sexagenaryIndex(anchor[1]) + days)
}

export const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const
export const signOf = (lon: number): string => SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)]
