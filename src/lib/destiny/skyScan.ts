/**
 * 하늘 스캔(A2) — 트랜짓 정확각·정지 순간을 한 번의 천체력 표본에서 찾는다.
 *
 * 천체마다 하루 한 번(UTC 정오) swe_calc_ut(SEFLG_SPEED) 표본을 뽑아 프로세스 안에 메모한다
 * (천체|시작 UTC 날짜 키, 최대 64개). 운명상담사의 빠른 행성 14일 정확각(D6)·느린 행성 12개월
 * 정확각과 정지(D7)·궁합의 두 사람(C6)이 같은 표본을 나눠 쓴다 — 본명 대상만 다르다.
 * 표본 사이에서 부호가 바뀌면(정확각 지점까지의 거리, 또는 속도) 그 사이를 새 swe_calc_ut 로
 * 1분까지 이분해 순간을 찾고, 그 순간을 줄의 시계(tz)의 민용 날짜로 적는다 — 정오 표본 날짜가
 * 아니다. 판정 없음: 언제 정확한지·역행 중인지만.
 *
 * 결정론: 창은 호출자가 넘긴 순간(fromMs·toMs)뿐 — 시계를 읽지 않는다.
 */
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import {
  extractLongitudeSpeed,
  extractSwissLongitude,
  getPlanetList,
} from '@/lib/astrology/foundation/shared'
import { isPlaceDependentPoint } from '@/lib/astrology/foundation/placeMask'
import type { AspectType, Chart, PlanetBase } from '@/lib/astrology/foundation/types'
import { variesOverBirthDay } from '@/lib/destiny/natalMoonRange'
import { ymdInTz } from '@/lib/destiny/fullDate'

const DAY_MS = 86_400_000
const JD_UNIX_EPOCH = 2440587.5
/** 이분 정밀도(JD) — 1분. */
const JD_EPS = 1 / 1440
/** 메모 상한 — 천체 ~11개 × 몇 개의 시작 날짜. */
const MEMO_MAX = 64
/** 한 표본 열의 길이(일) — 12개월 창 + 여유. 14일 창도 같은 열의 앞부분을 쓴다. */
export const SERIES_DAYS = 370

/** 느린 트랜짓 천체(정확각 12개월 목록·in-orb 줄 상한 제외). 교점 이름은 엔진 설정을 따른다. */
export function slowBodies(): string[] {
  return ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', nodeName()]
}
/** 빠른 트랜짓 천체(14일 정확각 목록). 달은 하루 ~13° 라 넣지 않는다. */
export const FAST_BODIES = ['Sun', 'Mercury', 'Venus', 'Mars'] as const
/** 정지를 보는 천체 — 해·달은 역행하지 않고 교점의 '정지'는 흔들림이다. */
export const STATION_BODIES = [
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
] as const

/** 주요 각과 그 각도. */
export const MAJOR_ASPECTS: ReadonlyArray<readonly [AspectType, number]> = [
  ['conjunction', 0],
  ['sextile', 60],
  ['square', 90],
  ['trine', 120],
  ['opposition', 180],
]

/** 엔진의 교점 이름(설정에 따라 'True Node' 또는 'Mean Node'). */
export function nodeName(): string {
  return Object.keys(getPlanetList()).find((k) => k.endsWith('Node')) ?? 'True Node'
}

/** 교점인가(정지·역행 표지를 쓰지 않는다 — 평균 운동이 늘 역행). */
export function isNode(name: string): boolean {
  return name === 'True Node' || name === 'Mean Node'
}

export interface SkySample {
  jd: number
  lon: number
  speed: number
}

/** 그 순간(JD UT)의 황경·속도 — 트랜짓 차트와 같은 swe_calc_ut(SEFLG_SPEED). */
export function bodyAt(body: string, jd: number): SkySample | null {
  const id = getPlanetList()[body]
  if (typeof id !== 'number') return null
  const sw = getSwisseph()
  const res = sw.swe_calc_ut(jd, id, sw.SEFLG_SPEED)
  if ('error' in res) return null
  const speed = extractLongitudeSpeed(res)
  return typeof speed === 'number' ? { jd, lon: extractSwissLongitude(res), speed } : null
}

export const msToJd = (ms: number) => ms / DAY_MS + JD_UNIX_EPOCH
export const jdToMs = (jd: number) => Math.round((jd - JD_UNIX_EPOCH) * DAY_MS)

const memo = new Map<string, SkySample[]>()

/**
 * fromMs 가 든 UTC 날짜의 전날 정오부터 하루 간격 표본 SERIES_DAYS+3 개. 같은 UTC 날짜에서
 * 시작하는 창(서울·LA 의 같은 하루 등)은 같은 열을 쓴다. 천체력 실패면 null.
 */
export function skySeries(body: string, fromMs: number): SkySample[] | null {
  const d0 = new Date(fromMs).toISOString().slice(0, 10)
  const key = `${body}|${d0}|${SERIES_DAYS}`
  const hit = memo.get(key)
  if (hit) return hit
  const startMs = Date.parse(`${d0}T12:00:00.000Z`) - DAY_MS
  const out: SkySample[] = []
  for (let i = 0; i < SERIES_DAYS + 3; i++) {
    const s = bodyAt(body, msToJd(startMs + i * DAY_MS))
    if (!s) return null
    out.push(s)
  }
  if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value as string)
  memo.set(key, out)
  return out
}

/** 테스트용 — 메모 비우기. */
export function clearSkySeriesMemo(): void {
  memo.clear()
}

/** 부호 있는 각거리 (lon − point), −180..180. */
export const signedArc = (lon: number, point: number) => ((((lon - point) % 360) + 540) % 360) - 180

/** f 의 부호가 lo·hi 에서 다를 때 그 경계 순간(JD) — 새 swe_calc_ut 로 1분까지. */
function bisect(body: string, lo: number, hi: number, f: (s: SkySample) => number): number {
  const sLo = bodyAt(body, lo)
  if (!sLo) return (lo + hi) / 2
  const fLo = f(sLo) >= 0
  while (hi - lo > JD_EPS) {
    const mid = (lo + hi) / 2
    const s = bodyAt(body, mid)
    if (!s) break
    if (f(s) >= 0 === fLo) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** 본명 대상 점 — 트랜짓 줄(transitRows)과 같은 목록·같은 마스크. */
export interface NatalTarget {
  /** 엔진 이름(Sun · True Node · PartOfFortune · Ascendant · MC …). */
  name: string
  lon: number
  /** 출생시각 미상 + 하루 ≥0.5° — 날짜는 정오 값 기준(범례 '~'). */
  varies: boolean
}

/**
 * 트랜짓 대상 본명 점: 행성(+교점) · 추가점(카이런·릴리스·행운점·버텍스) · ASC · MC.
 * placeUnreliable → 앵글·앵글 파생점 없음. timeUnknown → 달 없음(하루 12°+ 범위라 날짜가
 * 무의미), 빠른 점은 varies.
 */
export function natalTargets(
  chart: Chart,
  extraPoints: PlanetBase[],
  opts: { placeUnreliable: boolean; timeUnknown: boolean }
): NatalTarget[] {
  const pts: PlanetBase[] = [...chart.planets, ...extraPoints]
  if (chart.ascendant) pts.push(chart.ascendant)
  if (chart.mc) pts.push(chart.mc)
  const seen = new Set<string>()
  const out: NatalTarget[] = []
  for (const p of pts) {
    if (!p || seen.has(p.name) || typeof p.longitude !== 'number') continue
    seen.add(p.name)
    if (opts.placeUnreliable && isPlaceDependentPoint(p.name)) continue
    if (opts.timeUnknown && p.name === 'Moon') continue
    out.push({
      name: p.name,
      lon: p.longitude,
      varies: opts.timeUnknown && variesOverBirthDay(p.name, p.speed),
    })
  }
  return out
}

export interface ExactHit {
  body: string
  aspect: AspectType
  target: string
  varies: boolean
  instantMs: number
  /** 순간의 tz 민용 날짜. */
  ymd: string
  /** 그 순간 역행 중(속도 < 0). 교점은 늘 false(평균 운동이 역행이라 표지하지 않는다). */
  retro: boolean
}

/** 순간(ms)이 든 표본 구간의 인덱스 범위 — 표본 i 와 i+1 사이가 [fromMs, toMs) 와 겹치는 것. */
function sampleRange(series: SkySample[], fromMs: number, toMs: number): [number, number] {
  const t0 = jdToMs(series[0].jd)
  const i0 = Math.max(0, Math.floor((fromMs - t0) / DAY_MS))
  const i1 = Math.min(series.length - 1, Math.ceil((toMs - t0) / DAY_MS))
  return [i0, i1]
}

/**
 * [fromMs, toMs) 안에서 body 가 대상 점들과 주요 각을 정확히 이루는 순간 전부(시간 순).
 * 창은 SERIES_DAYS 일 이내.
 */
export function findExacts(
  body: string,
  targets: NatalTarget[],
  fromMs: number,
  toMs: number,
  timeZone: string
): ExactHit[] {
  const series = skySeries(body, fromMs)
  if (!series) return []
  const [i0, i1] = sampleRange(series, fromMs, toMs)
  const node = isNode(body)
  const out: ExactHit[] = []
  for (const t of targets) {
    for (const [aspect, angle] of MAJOR_ASPECTS) {
      const points =
        angle === 0 || angle === 180
          ? [(t.lon + angle) % 360]
          : [(t.lon + angle) % 360, (t.lon - angle + 360) % 360]
      for (const p of points) {
        for (let i = i0; i < i1; i++) {
          const a = signedArc(series[i].lon, p)
          const b = signedArc(series[i + 1].lon, p)
          if (a >= 0 === b >= 0 || Math.abs(a) >= 90 || Math.abs(b) >= 90) continue
          const jd = bisect(body, series[i].jd, series[i + 1].jd, (s) => signedArc(s.lon, p))
          const ms = jdToMs(jd)
          if (ms < fromMs || ms >= toMs) continue
          const s = bodyAt(body, jd)
          out.push({
            body,
            aspect,
            target: t.name,
            varies: t.varies,
            instantMs: ms,
            ymd: ymdInTz(ms, timeZone),
            retro: !node && !!s && s.speed < 0,
          })
        }
      }
    }
  }
  return out.sort((x, y) => x.instantMs - y.instantMs)
}

export interface StationHit {
  body: string
  /** R = 역행으로 돈다, D = 순행으로 돈다. */
  kind: 'R' | 'D'
  instantMs: number
  ymd: string
  lon: number
}

/** [fromMs, toMs) 안의 정지(속도 부호가 바뀌는 순간) — 해·달·교점은 없음. */
export function findStations(
  body: string,
  fromMs: number,
  toMs: number,
  timeZone: string
): StationHit[] {
  if (!(STATION_BODIES as readonly string[]).includes(body)) return []
  const series = skySeries(body, fromMs)
  if (!series) return []
  const [i0, i1] = sampleRange(series, fromMs, toMs)
  const out: StationHit[] = []
  for (let i = i0; i < i1; i++) {
    const a = series[i].speed
    const b = series[i + 1].speed
    if (a >= 0 === b >= 0) continue
    const jd = bisect(body, series[i].jd, series[i + 1].jd, (s) => s.speed)
    const ms = jdToMs(jd)
    if (ms < fromMs || ms >= toMs) continue
    const s = bodyAt(body, jd)
    out.push({
      body,
      kind: b < 0 ? 'R' : 'D',
      instantMs: ms,
      ymd: ymdInTz(ms, timeZone),
      lon: s?.lon ?? series[i].lon,
    })
  }
  return out
}
