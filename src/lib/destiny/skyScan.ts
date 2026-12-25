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
import { addDaysYmd, dayStartUtcMs, ymdInTz } from '@/lib/destiny/fullDate'

const DAY_MS = 86_400_000
const JD_UNIX_EPOCH = 2440587.5
/** 이분 정밀도(JD) — 1분. */
const JD_EPS = 1 / 1440
/** 메모 상한 — 천체 ~11개 × 몇 개의 시작 날짜. */
const MEMO_MAX = 64
/** 한 표본 열의 길이(일) — 12개월 창 + 여유. 14일 창도 같은 열의 앞부분을 쓴다. */
export const SERIES_DAYS = 370
/** 긴 동안은 이만큼씩 끊어 본다(slowExactsIn). */
const SCAN_DAYS = 365

/** 느린 트랜짓 천체(정확각 12개월 목록·in-orb 줄 상한 제외). 교점 이름은 엔진 설정을 따른다. */
export function slowBodies(): string[] {
  return ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', nodeName()]
}
/** 달·날 줄에 적는 느린 행성 — slowBodies 에서 교점을 뺀 것(교점은 방향이라 줄마다 적을 일이 아니다). */
export const SLOW_PLANETS = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const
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

const nodeSteps = new WeakMap<SkySample[], SkySample[]>()

/**
 * 진교점용 6시간 간격 표본 — 진교점은 하루 안에도 흔들려 한 각을 두 번 지나므로 하루 간격이면 그 두
 * 번이 통째로 빠진다. 하루 표본 열마다 한 번 만든다. 천체력 실패면 하루 표본 그대로.
 */
function nodeSeries(body: string, series: SkySample[]): SkySample[] {
  const hit = nodeSteps.get(series)
  if (hit) return hit
  const out: SkySample[] = []
  for (let i = 0; i < series.length; i++) {
    out.push(series[i])
    if (i === series.length - 1) break
    for (const q of [0.25, 0.5, 0.75]) {
      const s = bodyAt(body, series[i].jd + q * (series[i + 1].jd - series[i].jd))
      if (!s) return series
      out.push(s)
    }
  }
  nodeSteps.set(series, out)
  return out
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

/** 한 사람의 본명 차트와 마스크(시각·장소 미상이면 앵글 없음, 시각 미상이면 달 없음). */
export interface NatalSkySide {
  chart: Chart
  placeUnreliable: boolean
  timeUnknown: boolean
}

const KEY_POINTS: ReadonlySet<string> = new Set([
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Ascendant',
  'MC',
])

/** 달·날 줄에 적는 본명 점 — 사람의 삶에서 바로 읽히는 일곱 점(마스크 적용). */
export const keyTargets = (side: NatalSkySide): NatalTarget[] =>
  natalTargets(side.chart, [], side).filter((t) => KEY_POINTS.has(t.name))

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
 * 이 동안의 자리를 읽지 못하는 천체가 있으면 던진다 — findExacts 는 그 천체를 말없이 건너뛰어, 닿는 날이 없는
 * 것처럼 보인다. slowExactsIn 과 같은 날에서 끊어 읽으므로 표본은 그 스캔이 다시 쓴다.
 */
export function needPlaces(
  bodies: readonly string[],
  { from, through }: { from: string; through: string },
  timeZone: string
): void {
  for (let d = from; d <= through; d = addDaysYmd(d, SCAN_DAYS)) {
    const lost = bodies.filter((b) => !skySeries(b, dayStartUtcMs(d, timeZone)))
    if (lost.length) throw new Error(`no places for ${lost.join(', ')} from ${d}`)
  }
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
  const daily = skySeries(body, fromMs)
  if (!daily) return []
  const node = isNode(body)
  const series = node ? nodeSeries(body, daily) : daily
  const perDay = (series.length - 1) / (daily.length - 1)
  const [i0, i1] = sampleRange(daily, fromMs, toMs).map((i) => i * perDay)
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
  out.sort((x, y) => x.instantMs - y.instantMs)
  if (!node) return out
  // 진교점이 같은 날 같은 각을 두 번 지나면 날짜는 하나다 — 이른 순간만 남긴다.
  const days = new Set<string>()
  return out.filter((h) => {
    const key = `${h.aspect}|${h.target}|${h.ymd}`
    if (days.has(key)) return false
    days.add(key)
    return true
  })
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

/** 출생시각 미상 달의 하루 범위(출생일 00:00 → 23:59 로 달이 지나는 호) — 황경(°). */
export interface NatalArc {
  startLon: number
  endLon: number
  /** 정오 값(시간 미상 차트의 앵커) — 'noon exact' 날짜용. */
  noonLon: number
}

/** 호 안(시작점에서 앞으로 끝점까지)에 있는가 — 0°/360° 를 넘는 호도 그대로. */
export function inArc(lon: number, arc: { startLon: number; endLon: number }): boolean {
  const span = (((arc.endLon - arc.startLon) % 360) + 360) % 360
  const off = (((lon - arc.startLon) % 360) + 360) % 360
  return off <= span
}

export type RangeEvent =
  | { kind: 'enter'; instantMs: number; ymd: string }
  | { kind: 'leave'; instantMs: number; ymd: string }
  | { kind: 'noonExact'; instantMs: number; ymd: string; retro: boolean }

export interface RangeHit {
  body: string
  aspect: AspectType
  /** 창 시작(fromMs) 순간에 이미 범위 안. */
  inAtStart: boolean
  /** 들어옴·나감·정오 값 정확 — 시간 순. */
  events: RangeEvent[]
}

/**
 * [fromMs, toMs) 동안 body 가 범위(호)의 *어느 점*과 주요 각을 정확히 이루는 때 — 범위에 들어오고
 * 나가는 순간(호의 양 끝점과의 정확)과 정오 값과의 정확. 출생시각 미상 달(하루 12°+)처럼 한
 * 도수로 날짜를 못 박는 점의 트랜짓을 '창'으로 싣는다(판정 없음). 창이 없는 (천체, 각)은 빠진다.
 * 결정론: 창은 넘겨받은 순간뿐.
 */
export function findArcWindows(
  body: string,
  arc: NatalArc,
  fromMs: number,
  toMs: number,
  timeZone: string
): RangeHit[] {
  const series = skySeries(body, fromMs)
  if (!series) return []
  const [i0, i1] = sampleRange(series, fromMs, toMs)
  const startSample = bodyAt(body, msToJd(fromMs))
  if (!startSample) return []
  const out: RangeHit[] = []
  for (const [aspect, angle] of MAJOR_ASPECTS) {
    // 트랜짓 황경 L 이 이 각으로 닿는 본명 점 — 합·대립은 한 점, 나머지는 양쪽.
    const offsets = angle === 0 || angle === 180 ? [angle] : [angle, -angle]
    const inside = (lon: number) => offsets.some((o) => inArc(lon + o, arc))
    const sign = (s: SkySample) => (inside(s.lon) ? 1 : -1)
    const events: RangeEvent[] = []
    let prevIn = inside(startSample.lon)
    for (let i = i0; i < i1; i++) {
      const cur = inside(series[i + 1].lon)
      const was = inside(series[i].lon)
      if (cur === was) continue
      const jd = bisect(body, series[i].jd, series[i + 1].jd, sign)
      const ms = jdToMs(jd)
      if (ms < fromMs || ms >= toMs) continue
      // 창 시작 이후의 실제 전환만(창 시작 직전 표본과의 전환은 inAtStart 가 이미 담는다).
      const entering = cur
      if (entering === prevIn) continue
      prevIn = entering
      events.push({ kind: entering ? 'enter' : 'leave', instantMs: ms, ymd: ymdInTz(ms, timeZone) })
    }
    for (const h of findExacts(
      body,
      [{ name: 'Moon', lon: arc.noonLon, varies: true }],
      fromMs,
      toMs,
      timeZone
    ))
      if (h.aspect === aspect)
        events.push({ kind: 'noonExact', instantMs: h.instantMs, ymd: h.ymd, retro: h.retro })
    const inAtStart = inside(startSample.lon)
    if (!inAtStart && !events.length) continue
    events.sort((a, b) => a.instantMs - b.instantMs)
    out.push({ body, aspect, inAtStart, events })
  }
  return out
}

/** 무거운 접촉 — 합·긴장·대립. */
const HARD_ASPECTS: ReadonlyArray<readonly [AspectType, number]> = MAJOR_ASPECTS.filter(
  ([a]) => a === 'conjunction' || a === 'square' || a === 'opposition'
)

/** 한 대상과의 무거운 각 오브 창 — [enterMs, leaveMs). 창 시작에 이미 안이면 startsIn. */
export interface HardWindow {
  body: string
  aspect: AspectType
  target: string
  varies: boolean
  enterMs: number
  leaveMs: number
  /** fromMs 순간에 이미 오브 안. */
  startsIn: boolean
  /** toMs 까지 오브를 벗어나지 않음. */
  open: boolean
}

/**
 * [fromMs, toMs) 동안 body 가 대상 점들과 합·긴장·대립을 orb° 안에서 이루는 창 전부(대상·각별,
 * 시작 순). 경계 순간은 이분으로 1분까지. 판정 없음 — 오브 안에 있는 동안만 적는다.
 */
export function findHardWindows(
  body: string,
  targets: NatalTarget[],
  fromMs: number,
  toMs: number,
  orb: number
): HardWindow[] {
  const series = skySeries(body, fromMs)
  if (!series) return []
  const [i0, i1] = sampleRange(series, fromMs, toMs)
  const start = bodyAt(body, msToJd(fromMs))
  if (!start) return []
  const out: HardWindow[] = []
  for (const t of targets) {
    for (const [aspect, angle] of HARD_ASPECTS) {
      const points =
        angle === 0 || angle === 180
          ? [(t.lon + angle) % 360]
          : [(t.lon + angle) % 360, (t.lon - angle + 360) % 360]
      for (const p of points) {
        const margin = (s: SkySample) => orb - Math.abs(signedArc(s.lon, p))
        let inside = margin(start) >= 0
        let enterMs = fromMs
        let startsIn = inside
        for (let i = i0; i < i1; i++) {
          const was = margin(series[i]) >= 0
          const now = margin(series[i + 1]) >= 0
          if (was === now) continue
          const ms = jdToMs(bisect(body, series[i].jd, series[i + 1].jd, margin))
          if (ms <= fromMs || ms >= toMs || now === inside) continue
          if (now) enterMs = ms
          else {
            out.push({
              body,
              aspect,
              target: t.name,
              varies: t.varies,
              enterMs,
              leaveMs: ms,
              startsIn,
              open: false,
            })
            startsIn = false
          }
          inside = now
        }
        if (inside)
          out.push({
            body,
            aspect,
            target: t.name,
            varies: t.varies,
            enterMs,
            leaveMs: toMs,
            startsIn,
            open: true,
          })
      }
    }
  }
  return out.sort((a, b) => a.enterMs - b.enterMs)
}

/**
 * 달 줄들이 덮는 구간에서 느린 행성이 그 사람의 본명 점과 정확한 각을 이루는 순간 — == 시기 ==의 느린
 * 정확각과 같은 스캔(skyScan.findExacts), 날짜는 timeZone 의 민용 날짜. 한 번에 370일까지만 볼 수 있어
 * 1년씩 끊어 잇는다.
 */
export function slowExactsIn(
  side: NatalSkySide,
  rows: ReadonlyArray<{ from: string; through: string }>,
  timeZone: string
): ExactHit[] {
  if (!rows.length) return []
  const targets = keyTargets(side)
  const end = addDaysYmd(rows[rows.length - 1].through, 1)
  const out: ExactHit[] = []
  for (let from = rows[0].from; from < end; from = addDaysYmd(from, SCAN_DAYS)) {
    const next = addDaysYmd(from, SCAN_DAYS)
    const [t0, t1] = [from, next < end ? next : end].map((d) => dayStartUtcMs(d, timeZone))
    for (const body of SLOW_PLANETS) out.push(...findExacts(body, targets, t0, t1, timeZone))
  }
  return out
}

/** 느린 행성(목성 빼고)이 본명 점과 힘든 각으로 닿아 있는 동안 — 그 사람의 시계로 적은 첫날과 마지막 날. */
export interface HardRun {
  body: string
  aspect: AspectType
  target: string
  varies: boolean
  from: string
  through: string
}
/** 닿아 있다고 보는 거리(°) — 트랜짓 줄 · 느린 구간과 같다. */
const RUN_ORB = 3

/**
 * 달 줄들이 덮는 구간에서 토성 · 천왕성 · 해왕성 · 명왕성이 본명 점과 결합 · 긴장 · 맞은편으로 닿아 있는 동안.
 * 정확한 날만 보면 닿아 있는 채로 지나가는 달이 빈 달로 보인다. 구간은 SERIES_DAYS 일 이내여야 한다(열두 달).
 * 처음부터 닿아 있거나 끝까지 닿아 있으면 구간의 첫날 · 마지막 날로 적는다.
 */
export function slowHardRunsIn(
  side: NatalSkySide,
  rows: ReadonlyArray<{ from: string; through: string }>,
  timeZone: string
): HardRun[] {
  if (!rows.length) return []
  const targets = keyTargets(side)
  const [first, last] = [rows[0].from, rows[rows.length - 1].through]
  const [t0, t1] = [first, addDaysYmd(last, 1)].map((d) => dayStartUtcMs(d, timeZone))
  return SLOW_PLANETS.filter((body) => body !== 'Jupiter').flatMap((body) =>
    findHardWindows(body, targets, t0, t1, RUN_ORB).map((w) => ({
      body: w.body,
      aspect: w.aspect,
      target: w.target,
      varies: w.varies,
      from: w.startsIn ? first : ymdInTz(w.enterMs, timeZone),
      through: w.open ? last : ymdInTz(w.leaveMs, timeZone),
    }))
  )
}
