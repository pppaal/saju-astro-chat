/**
 * 빠른 천체의 '그날 정확한' 접촉 — 달·태양·수성·금성·화성이 본명 점과 메이저 각(0·60·90·120·180°)을
 * 이루는 정확한 순간과, 그 순간의 현지(출생지 존) 날짜·시각.
 *
 * 왜: 트랜짓 추출기의 창은 정오 샘플 '오브 안 연속 구간'이라 태양·수성·금성은 5~12일, 화성은 몇 주
 * 동안 같은 신호다. 하루의 이유(day cross v2)는 *그날* 일어난 사실만 써야 하므로, 각이 정확히 맞는
 * 순간이 그 현지 날짜 안에 드는 접촉만 고른다. 시각을 분 단위로 알면 'around 10:38 am (Seoul time)'
 * 처럼 확인 가능한 문장이 된다.
 *
 * 방법: 범위 전체를 2시간 격자로 샘플(천체당 한 번)하고, (천체, 본명 점, 각, 방향)마다
 * f(t) = 황경차 − 각 의 부호가 바뀌는 칸을 찾아 1분까지 이분한다. 달은 2시간에 ~1.1°, 화성 역행
 * 정지점도 격자 한 칸 안에서 두 번 교차하지 않는다. 황경은 Swiss Ephemeris(트랜짓 차트와 같은
 * swe_calc_ut · SEFLG_SPEED). 테스트는 longitudeAt 을 주입해 천체력 없이 검증한다.
 *
 * 순수: 시계를 읽지 않고, 같은 입력이면 같은 출력.
 */
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import { getPlanetList, extractSwissLongitude } from '@/lib/astrology/foundation/shared'
import { utcOffsetMinutesAt } from '@/lib/datetime/resolveBirthInstant'
import { inferAspectPolarity } from './aspect-polarity'
import type { Polarity } from './types'

export type FastBody = 'Moon' | 'Sun' | 'Mercury' | 'Venus' | 'Mars'
export type MajorAspect = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition'

export const FAST_BODIES: readonly FastBody[] = ['Moon', 'Sun', 'Mercury', 'Venus', 'Mars']

const ASPECT_ANGLE: Record<MajorAspect, number> = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposition: 180,
}
const ASPECTS = Object.keys(ASPECT_ANGLE) as MajorAspect[]

export interface ExactContact {
  body: FastBody
  /** 본명 점 이름 — 엔진 차트 이름 그대로('Sun'…'Pluto', 'Ascendant', 'MC'). */
  target: string
  aspect: MajorAspect
  /** 정확한 순간(UTC ISO, 분 단위). */
  at: string
  /** 그 순간의 현지 날짜 'YYYY-MM-DD'(출생지 존 — 그리드와 같은 날짜 기준). */
  date: string
  /** 그 순간의 현지 시각 'HH:MM'(24시간). */
  time: string
  /** 움직이는 천체의 홀사인 하우스(1–12). 출생시각 미상이면 null. */
  house: number | null
  /** inferAspectPolarity(aspect, body, target) — 엔진 트랜짓과 같은 규칙. */
  polarity: Polarity
}

export interface NatalPoint {
  name: string
  longitude: number
}

export interface ExactContactsInput {
  /** 본명 점(10행성 + 시각을 알면 ASC·MC). 호출부가 고른다(시각 미상이면 달도 뺀다). */
  points: readonly NatalPoint[]
  /** 홀사인 하우스 기준 ASC 황경. 출생시각 미상이면 null(하우스 없음). */
  ascLongitude: number | null
  timeZone: string
  /** 현지 날짜 범위(포함) 'YYYY-MM-DD'. */
  firstDate: string
  lastDate: string
  /** 테스트 주입점 — (천체, UTC ms) → 황경(°). 기본은 Swiss Ephemeris. */
  longitudeAt?: (body: FastBody, utcMs: number) => number
}

const MINUTE = 60_000
/** 샘플 격자 — 2시간(달 ~1.1°). 달 위상(lunations)도 같은 격자를 쓴다. */
export const SKY_GRID_STEP = 2 * 60 * MINUTE
const STEP = SKY_GRID_STEP

const n360 = (x: number) => ((x % 360) + 360) % 360
/** −180 < x ≤ 180 */
const n180 = (x: number) => {
  const y = n360(x)
  return y > 180 ? y - 360 : y
}

/** Swiss Ephemeris 황경 — 트랜짓 차트와 같은 swe_calc_ut · SEFLG_SPEED. 목성 · 토성은 본명 위치용(daySky). */
export function sweLongitudeAt(body: FastBody | 'Jupiter' | 'Saturn', utcMs: number): number {
  const sw = getSwisseph()
  const id = getPlanetList()[body]
  if (typeof id !== 'number') throw new Error(`unknown body ${body}`)
  const jd = utcMs / 86_400_000 + 2_440_587.5
  return extractSwissLongitude(sw.swe_calc_ut(jd, id, sw.SEFLG_SPEED))
}

/**
 * 격자 순간의 황경 기억 — 하늘은 누구에게나 같다. 격자는 절대 시각(2시간 배수)이라 같은 달을 여는
 * 사람은 모두 같은 ~1,900 개를 계산했다(새 사람 한 달 계산의 약 1/6). 한 번 계산한 값은 그 서버가
 * 다시 쓴다. 입력(천체 · 순간)이 답을 정하므로 결과는 같다. 격자 밖(이분법의 분)은 기억하지 않는다.
 * 약 한 해치를 넘으면 비우고 다시 채운다.
 */
const GRID_LON_MAX = 24_000
const gridLon = new Map<FastBody, Map<number, number>>()
let gridLonSize = 0

export function skyLongitudeAt(body: FastBody, utcMs: number): number {
  if (utcMs % SKY_GRID_STEP !== 0) return sweLongitudeAt(body, utcMs)
  const hit = gridLon.get(body)?.get(utcMs)
  if (hit !== undefined) return hit
  const lon = sweLongitudeAt(body, utcMs)
  if (gridLonSize >= GRID_LON_MAX) {
    gridLon.clear()
    gridLonSize = 0
  }
  const byTime = gridLon.get(body) ?? new Map<number, number>()
  if (byTime.size === 0) gridLon.set(body, byTime)
  byTime.set(utcMs, lon)
  gridLonSize++
  return lon
}

/** 현지 벽시계 자정(또는 `hour` 시) → UTC ms. 자정이 서머타임 공백이면 그 뒤 첫 순간. */
export function localHourUtc(dateIso: string, timeZone: string, hour = 0): number {
  const naive = Date.parse(`${dateIso}T00:00:00.000Z`) + hour * 60 * MINUTE
  // offset 은 하루에 한 번 이상 바뀌지 않는다 — 두 번 반복하면 수렴.
  let t = naive - utcOffsetMinutesAt(naive, timeZone) * MINUTE
  t = naive - utcOffsetMinutesAt(t, timeZone) * MINUTE
  return t
}

function localParts(utcMs: number, timeZone: string): { date: string; time: string } {
  const local = new Date(utcMs + utcOffsetMinutesAt(utcMs, timeZone) * MINUTE)
  const iso = local.toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

function addDays(dateIso: string, n: number): string {
  return new Date(Date.parse(`${dateIso}T00:00:00.000Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10)
}

/**
 * 범위 안 모든 '그날 정확한' 빠른 천체 접촉 — 순간 순서(같으면 천체·본명 점·각 생성 순서)로 정렬.
 */
export function exactFastContacts(input: ExactContactsInput): ExactContact[] {
  const { points, ascLongitude, timeZone, firstDate, lastDate } = input
  const lonAt = input.longitudeAt ?? skyLongitudeAt
  const t0 = localHourUtc(firstDate, timeZone)
  const t1 = localHourUtc(addDays(lastDate, 1), timeZone)
  if (!(t1 > t0) || points.length === 0) return []

  // 격자는 범위가 아니라 절대 시각(UTC 에포크의 2시간 배수)에 맞춘다 — 그래야 1일 빌드와 월
  // 빌드가 같은 교차를 같은 칸에서 같은 분으로 찾는다(범위 불변, rangeInvariance).
  const grid: number[] = []
  for (let t = Math.floor(t0 / STEP) * STEP; t < t1 + STEP; t += STEP) grid.push(t)

  const ascSign = ascLongitude === null ? null : Math.floor(n360(ascLongitude) / 30)
  const out: ExactContact[] = []

  for (const body of FAST_BODIES) {
    const lons = grid.map((t) => lonAt(body, t))
    for (const pt of points) {
      for (const aspect of ASPECTS) {
        const angle = ASPECT_ANGLE[aspect]
        // 0°·180° 는 한 방향, 나머지는 앞뒤 두 방향(예: 본명 점 ±90°).
        const dirs = angle === 0 || angle === 180 ? [1] : [1, -1]
        for (const dir of dirs) {
          const target = pt.longitude + dir * angle
          const f = (lon: number) => n180(lon - target)
          for (let i = 0; i + 1 < grid.length; i++) {
            const fa = f(lons[i])
            const fb = f(lons[i + 1])
            // 부호 변화 + 작은 차(±180° 경계를 넘는 가짜 변화 제외).
            if (fa === 0 || Math.sign(fa) === Math.sign(fb) || Math.abs(fb - fa) >= 90) continue
            let a = grid[i]
            let b = grid[i + 1]
            let va = fa
            let vb = fb
            while (b - a > MINUTE) {
              const m = Math.floor((a + b) / 2 / MINUTE) * MINUTE
              if (m <= a || m >= b) break
              const vm = f(lonAt(body, m))
              if (vm === 0 || Math.sign(vm) !== Math.sign(va)) {
                b = m
                vb = vm
              } else {
                a = m
                va = vm
              }
            }
            // 교차를 낀 두 분 중 각이 더 맞는 쪽 — 오차 30초 안.
            const at = Math.abs(va) < Math.abs(vb) ? a : b
            if (at < t0 || at >= t1) continue
            const { date, time } = localParts(at, timeZone)
            const house =
              ascSign === null
                ? null
                : ((Math.floor(n360(lonAt(body, at)) / 30) - ascSign + 12) % 12) + 1
            out.push({
              body,
              target: pt.name,
              aspect,
              at: new Date(at).toISOString().slice(0, 16) + 'Z',
              date,
              time,
              house,
              polarity: inferAspectPolarity(aspect, body, pt.name),
            })
          }
        }
      }
    }
  }

  // 안정 정렬 — 같은 분이면 생성 순서(천체 → 본명 점 입력 순서 → 각 → 방향)를 지킨다.
  return out.sort((x, y) => x.at.localeCompare(y.at))
}

/**
 * 본명 점 고르기 — 10행성(노드 제외), 출생시각·출생지를 알면 ASC·MC. 출생시각 미상이면 달도 뺀다:
 * 본명 달 위치가 최대 ~6.5° 불확실해 하루 단위 접촉으로는 믿을 수 없다.
 */
export function dayScaleNatalPoints(args: {
  planets: ReadonlyArray<{ name: string; longitude: number }>
  ascendant?: { longitude: number } | null
  mc?: { longitude: number } | null
  /** ASC·MC 를 믿을 수 있나(출생시각·출생지 모두 앎). */
  anglesKnown: boolean
  /** 본명 달을 믿을 수 있나(출생시각 앎). */
  moonKnown: boolean
}): NatalPoint[] {
  const pts: NatalPoint[] = args.planets
    .filter((p) => TEN_PLANETS.has(p.name) && Number.isFinite(p.longitude))
    .filter((p) => args.moonKnown || p.name !== 'Moon')
    .map((p) => ({ name: p.name, longitude: p.longitude }))
  if (args.anglesKnown) {
    if (args.ascendant && Number.isFinite(args.ascendant.longitude))
      pts.push({ name: 'Ascendant', longitude: args.ascendant.longitude })
    if (args.mc && Number.isFinite(args.mc.longitude))
      pts.push({ name: 'MC', longitude: args.mc.longitude })
  }
  return pts
}

const TEN_PLANETS: ReadonlySet<string> = new Set([
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
])
