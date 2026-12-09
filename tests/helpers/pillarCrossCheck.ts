/**
 * External 4-pillar cross-check helper (draft for the engine-only PR).
 *
 * Reference = lunar-javascript (6tail, MIT, zero deps, its own 節氣 astronomy), fed so that it applies OUR
 * documented conventions (CONVENTIONS.md §1-§4, docs/SOLAR_TIME_CONVENTION.md):
 *   - year / month: the absolute birth instant vs the 節 instant. lunar-javascript keeps 節氣 in Beijing time,
 *     so it is fed the instant as a UTC+8 wall clock.
 *   - day / hour: local MEAN solar time (UT + longitude x 4 min, no equation of time) fed as the wall clock,
 *     EightChar.setSect(1) = 子初換日 (the day changes at 23:00 mean solar time; 23:00-24:00 takes the next
 *     day's 子 stem).
 *   - longitude omitted: the zone reference point, transcribed here from tzdata zone1970.tab (Asia/Seoul =
 *     126.978 by OD-2), not read from the engine's table.
 * The only shared dependency is tzdata/ICU (wall clock -> UT), which the test cannot avoid.
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { Solar } = require('lunar-javascript') as { Solar: any }

export interface XBirth {
  id: string
  set: 'U' | 'J' | 'Z1' | 'Z2' | 'R'
  date: string
  time: string
  tz: string
  lon: number | null
  gender: 'male' | 'female'
  expect?: string // R cases: 'Y M D H' pinned from lunar-javascript sect 1
  note?: string
}

export const CITIES = [
  { name: 'Seoul', lon: 126.978, tz: 'Asia/Seoul' },
  { name: 'Busan', lon: 129.0756, tz: 'Asia/Seoul' },
  { name: 'Tokyo', lon: 139.6503, tz: 'Asia/Tokyo' },
  { name: 'Shanghai', lon: 121.4737, tz: 'Asia/Shanghai' },
  { name: 'Kashgar', lon: 75.9898, tz: 'Asia/Shanghai' },
  { name: 'Mumbai', lon: 72.8777, tz: 'Asia/Kolkata' },
  { name: 'London', lon: -0.1278, tz: 'Europe/London' },
  { name: 'Madrid', lon: -3.7038, tz: 'Europe/Madrid' },
  { name: 'NewYork', lon: -74.006, tz: 'America/New_York' },
  { name: 'LosAngeles', lon: -118.2437, tz: 'America/Los_Angeles' },
  { name: 'SaoPaulo', lon: -46.6333, tz: 'America/Sao_Paulo' },
  { name: 'Sydney', lon: 151.2093, tz: 'Australia/Sydney' },
] as const

const ZONE_REF_LON: Record<string, number> = {
  'Asia/Seoul': 126.978,
  'Asia/Tokyo': 139.7447,
  'Asia/Shanghai': 121.4667,
  'Asia/Kolkata': 88.3667,
  'Europe/London': -0.1253,
  'Europe/Madrid': -3.6833,
  'America/New_York': -74.0064,
  'America/Los_Angeles': -118.2428,
  'America/Sao_Paulo': -46.6167,
  'Australia/Sydney': 151.2167,
}

/** Named audit cases. Expected = lunar-javascript sect 1 under our conventions (re-derived by the test too). */
export const NAMED: XBirth[] = [
  {
    id: 'R_zi_1990',
    set: 'R',
    date: '1990-12-31',
    time: '23:59',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '庚午 戊子 辛未 戊子',
    note: 'ST-1 (old golden 庚午/丙子)',
  },
  {
    id: 'R_zi_1991',
    set: 'R',
    date: '1991-01-01',
    time: '00:01',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '庚午 戊子 辛未 戊子',
  },
  {
    id: 'R_zi_2000',
    set: 'R',
    date: '2000-06-15',
    time: '23:45',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '庚辰 壬午 乙巳 丙子',
    note: 'ST-1',
  },
  {
    id: 'R_zi_tokyo',
    set: 'R',
    date: '2021-03-05',
    time: '22:50',
    tz: 'Asia/Tokyo',
    lon: 139.6503,
    gender: 'female',
    expect: '辛丑 辛卯 癸丑 壬子',
    note: 'ST-1 east of 135E',
  },
  {
    id: 'R_kdt_1987',
    set: 'R',
    date: '1987-07-20',
    time: '00:15',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '丁卯 丁未 己巳 乙亥',
    note: 'ST-2 KDT',
  },
  {
    id: 'R_madrid_1995',
    set: 'R',
    date: '1995-07-20',
    time: '00:40',
    tz: 'Europe/Madrid',
    lon: -3.7038,
    gender: 'female',
    expect: '乙亥 癸未 辛亥 己亥',
    note: 'ST-2 CEST',
  },
  {
    id: 'R_kashgar_2010',
    set: 'R',
    date: '2010-08-08',
    time: '01:00',
    tz: 'Asia/Shanghai',
    lon: 75.9898,
    gender: 'female',
    expect: '庚寅 甲申 己丑 乙亥',
    note: 'ST-2 Beijing time',
  },
  {
    id: 'R_ipchun_2024',
    set: 'R',
    date: '2024-02-04',
    time: '17:40',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '甲辰 丙寅 戊戌 辛酉',
    note: 'ST-3',
  },
  {
    id: 'R_ipchun_1985',
    set: 'R',
    date: '1985-02-04',
    time: '06:20',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '乙丑 戊寅 甲戌 丁卯',
    note: 'ST-3',
  },
  {
    id: 'R_kmt_1910',
    set: 'R',
    date: '1910-05-10',
    time: '10:00',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '庚戌 辛巳 乙亥 辛巳',
    note: 'ST-7 pre-1940',
  },
  {
    id: 'R_lmt_1905',
    set: 'R',
    date: '1905-03-01',
    time: '08:00',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '乙巳 戊寅 己亥 戊辰',
    note: 'ST-7 LMT era',
  },
  {
    id: 'R_gap_1961',
    set: 'R',
    date: '1961-08-10',
    time: '00:15',
    tz: 'Asia/Seoul',
    lon: 126.978,
    gender: 'female',
    expect: '辛丑 丙申 乙亥 丙子',
    note: 'ST-5 offset gap',
  },
  {
    id: 'R_gap_sp_2018',
    set: 'R',
    date: '2018-11-04',
    time: '00:30',
    tz: 'America/Sao_Paulo',
    lon: -46.6333,
    gender: 'female',
    expect: '戊戌 壬戌 庚子 丙子',
    note: 'ST-5 DST gap',
  },
  {
    id: 'R_overlap_ny_2015',
    set: 'R',
    date: '2015-11-01',
    time: '01:30',
    tz: 'America/New_York',
    lon: -74.006,
    gender: 'female',
    expect: '乙未 丙戌 辛巳 戊子',
    note: 'ST-5 DST overlap',
  },
]

function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const MIN = 60_000
const H = 3_600_000
const DAY = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')

function wallOf(ms: number, tz: string): { date: string; time: string } {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  const p = Object.fromEntries(
    f
      .formatToParts(new Date(ms))
      .filter((x) => x.type !== 'literal')
      .map((x) => [x.type, x.value])
  )
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${pad(Number(p.hour) % 24)}:${p.minute}` }
}

const JIE = [
  '立春',
  '惊蛰',
  '清明',
  '立夏',
  '芒种',
  '小暑',
  '立秋',
  '白露',
  '寒露',
  '立冬',
  '大雪',
  '小寒',
]
function jieUtcMs(year: number, name: string): number {
  const s = Solar.fromYmd(year, 6, 1).getLunar().getJieQiTable()[name]
  return (
    Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond()) -
    8 * H
  )
}

/** Seeded sample. scale 1 = 300 random births (100 U + 150 J + 25 Z1 + 25 Z2) + the named cases. */
export function buildSample(scale = 1, seed = 20261206): XBirth[] {
  const rnd = mulberry32(seed)
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1))
  const out: XBirth[] = []
  const g = () => (rnd() < 0.5 ? 'male' : 'female') as 'male' | 'female'
  const u0 = Date.UTC(1901, 0, 1)
  const u1 = Date.UTC(2049, 11, 31)
  for (let i = 0; i < 100 * scale; i++) {
    const c = pick(CITIES)
    const ms = Math.floor((u0 + rnd() * (u1 - u0)) / MIN) * MIN
    out.push({
      id: `U${i}`,
      set: 'U',
      ...wallOf(ms, c.tz),
      tz: c.tz,
      lon: rnd() < 0.2 ? null : c.lon,
      gender: g(),
    })
  }
  for (let i = 0; i < 150 * scale; i++) {
    const c = pick(CITIES)
    const jie = jieUtcMs(int(1901, 2049), pick(JIE))
    const ms = Math.floor((jie + int(-60, 60) * MIN) / MIN) * MIN
    out.push({
      id: `J${i}`,
      set: 'J',
      ...wallOf(ms, c.tz),
      tz: c.tz,
      lon: rnd() < 0.1 ? null : c.lon,
      gender: g(),
    })
  }
  for (let i = 0; i < 25 * scale; i++) {
    const c = pick(CITIES)
    const day = Date.UTC(int(1901, 2049), int(0, 11), int(1, 28))
    const ut = day + int(23 * 60, 25 * 60 - 1) * MIN - c.lon * 240_000
    out.push({
      id: `Z1${i}`,
      set: 'Z1',
      ...wallOf(Math.floor(ut / MIN) * MIN, c.tz),
      tz: c.tz,
      lon: c.lon,
      gender: g(),
    })
  }
  const Z2 = [
    {
      c: 'Seoul',
      years: [1948, 1949, 1950, 1951, 1955, 1956, 1957, 1958, 1959, 1960, 1987, 1988],
      months: [6, 7, 8],
    },
    { c: 'Busan', years: [1955, 1956, 1987, 1988], months: [6, 7, 8] },
    { c: 'Madrid', years: null, months: [5, 6, 7, 8, 9] },
    { c: 'Kashgar', years: null, months: null },
    { c: 'London', years: null, months: [6, 7, 8] },
    { c: 'LosAngeles', years: null, months: [6, 7, 8] },
  ] as const
  for (let i = 0; i < 25 * scale; i++) {
    const z = pick(Z2)
    const c = CITIES.find((x) => x.name === z.c)!
    const y = z.years ? pick(z.years) : int(1975, 2049)
    const mo = z.months ? pick(z.months) : int(1, 12)
    const d = new Date(Date.UTC(y, mo - 1, int(1, 28)) + int(23 * 60, 25 * 60 - 1) * MIN)
    out.push({
      id: `Z2${i}`,
      set: 'Z2',
      date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
      tz: c.tz,
      lon: c.lon,
      gender: g(),
    })
  }
  return [...out, ...NAMED]
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function tzOffSec(ms: number, tz: string): number {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    fmtCache.set(tz, f)
  }
  const p = Object.fromEntries(
    f
      .formatToParts(new Date(ms))
      .filter((x) => x.type !== 'literal')
      .map((x) => [x.type, Number(x.value)])
  )
  return (
    (Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) -
      Math.floor(ms / 1000) * 1000) /
    1000
  )
}
/** Civil wall clock -> UT instant, RFC 5545 "compatible" (overlap: earlier; gap: shift forward). */
function resolveWall(date: string, time: string, tz: string): number {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const wall = Date.UTC(y, mo - 1, d, h, mi)
  const offs = new Set([tzOffSec(wall - DAY, tz), tzOffSec(wall, tz), tzOffSec(wall + DAY, tz)])
  const valid: number[] = []
  for (const o of offs) {
    const ut = wall - o * 1000
    if (tzOffSec(ut, tz) === o) valid.push(ut)
  }
  return valid.length ? Math.min(...valid) : wall - tzOffSec(wall - DAY, tz) * 1000
}
const parts = (ms: number) => {
  const d = new Date(ms)
  return [
    d.getUTCFullYear(),
    d.getUTCMonth() + 1,
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
  ] as const
}
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export interface Ref {
  pillars: [string, string, string, string]
  termDistSec: number
  boundaryMin: number
  lmtHour23: boolean
  civilDate: string
  lmtDate: string
  ziDate: string
}
export function reference(b: XBirth, dX = 0, dL = 0): Ref {
  const X0 = resolveWall(b.date, b.time, b.tz)
  const X = X0 + dX
  const l8 = Solar.fromYmdHms(...parts(X + 8 * H)).getLunar()
  const ec8 = l8.getEightChar()
  let termDist = Infinity
  for (const [k, s] of Object.entries<any>(l8.getJieQiTable())) {
    if (!JIE.includes(k) && !['LI_CHUN', 'DA_XUE', 'XIAO_HAN'].includes(k)) continue
    const t =
      Date.UTC(
        s.getYear(),
        s.getMonth() - 1,
        s.getDay(),
        s.getHour(),
        s.getMinute(),
        s.getSecond()
      ) -
      8 * H
    termDist = Math.min(termDist, Math.abs(X - t))
  }
  const lon = typeof b.lon === 'number' ? b.lon : ZONE_REF_LON[b.tz]
  const L = X0 + lon * 240_000 + dL
  const wl = parts(L)
  const ec1 = Solar.fromYmdHms(...wl)
    .getLunar()
    .getEightChar()
  ec1.setSect(1)
  const m = wl[3] * 60 + wl[4] + wl[5] / 60
  let bd = Infinity
  for (let k = -1; k <= 25; k += 2) bd = Math.min(bd, Math.abs(m - k * 60))
  return {
    pillars: [ec8.getYear(), ec8.getMonth(), ec1.getDay(), ec1.getTime()],
    termDistSec: termDist / 1000,
    boundaryMin: bd,
    lmtHour23: wl[3] === 23,
    civilDate: b.date,
    lmtDate: ymd(L),
    ziDate: ymd(L + H),
  }
}

export type Verdict = 'ok' | 'allowed:term-minute' | 'allowed:shichen-rounding' | `FAIL:${string}`
/**
 * An exception is allowed only when the engine's answer IS the reference answer for an input moved by less
 * than its resolution: instant +-120 s for year/month (both 節 tables are minute-level; measured max gap
 * 86 s), mean solar time +-60 s for day/hour (the engine rounds the longitude correction to whole minutes).
 */
export function verdicts(b: XBirth, engine: string[], ref: Ref): Verdict[] {
  const out: Verdict[] = []
  const ymBad = engine[0] !== ref.pillars[0] || engine[1] !== ref.pillars[1]
  const dhBad = engine[2] !== ref.pillars[2] || engine[3] !== ref.pillars[3]
  if (ymBad) {
    const ok =
      ref.termDistSec <= 120 &&
      [-120_000, -60_000, 60_000, 120_000].some((dX) => {
        const r = reference(b, dX, 0)
        return r.pillars[0] === engine[0] && r.pillars[1] === engine[1]
      })
    out.push(ok ? 'allowed:term-minute' : 'FAIL:year-month')
  }
  if (dhBad) {
    const ok =
      ref.boundaryMin < 1 &&
      [-60_000, 60_000].some((dL) => {
        const r = reference(b, 0, dL)
        return r.pillars[2] === engine[2] && r.pillars[3] === engine[3]
      })
    // Diagnose with the solar time the engine actually used (its whole-minute rounding can sit across 23:00).
    const cands =
      ref.boundaryMin < 1 ? [ref, reference(b, 0, 60_000), reference(b, 0, -60_000)] : [ref]
    if (ok) out.push('allowed:shichen-rounding')
    else if (cands.some((r) => r.lmtHour23 && r.civilDate === r.lmtDate))
      out.push('FAIL:ST-1 late-zi')
    else if (cands.some((r) => !r.lmtHour23 && r.civilDate !== r.ziDate))
      out.push('FAIL:ST-2 civil-vs-solar day')
    else out.push('FAIL:day-hour')
  }
  return out.length ? out : ['ok']
}
