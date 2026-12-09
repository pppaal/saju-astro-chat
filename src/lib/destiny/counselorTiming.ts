/**
 * 운명상담사 점성 타이밍 줄 — 엔진의 날짜 달린 사실만 싣는다(판정 없음).
 *
 * 판정(좋다/나쁘다·점수·교차 판단)은 상담 LLM 이 한다. 여기서는 캘린더와 *같은 엔진 출력*을
 * 사주 줄과 같은 날짜 축(보는 사람의 날짜 · 출생 tz)에 맞춰 읽기 쉽게 적을 뿐이다:
 *  - A13 트랜짓: 오늘(출생 tz 정오) 오브 ≤3° 인 트랜짓 — 접근/분리, 그리고 오늘 정오 뒤 같은
 *    3° 창 안에서 일어나는 일을 시간 순으로: 정확(정확각 통과)·정지(역행·순행 전환 — 그 뒤의
 *    접근/분리, 정확각에 못 미치고 돌아서면 그 순간의 오브)·3° 이탈. 모두 순간(정확·정지·이탈)을
 *    천체력으로 좁혀 출생 tz 민용 날짜로 적는다 — 정오 표본 날짜가 아니다(정오 뒤 정지는 그날).
 *    창은 머리말의 3° 그대로다(캘린더 astro-transit run 은 행성별로 더 넓은 오브라 쓰지 않는다).
 *    달은 하루 ~13° 라 한 줄만 '(오늘)' 로 싣는다.
 *  - A08 ZR(정신점): L1·L2 기간과 정점/결 풀림 표지 — 캘린더 astro-zr 추출기 그대로
 *    (getActiveZRSub 의 정수 나이 경로는 L2 를 잘못 고르므로 쓰지 않는다).
 *  - A21 생애주기: calculateOuterPlanetMilestones 의 실측 마디 중 통과 창이 오늘~24개월과 겹치는 것.
 *
 * 마스킹: 출생시각 미상 → 달 줄(트랜짓 달·본명 달 대상)·진행 달 회귀·ZR 없음, 하루 ≥0.5° 움직이는
 * 본명 점(태양·수성·금성·화성 등)은 '~'(출생일 중 변동 — orb·날짜 근사). 출생시각 또는 출생지 미상
 * (placeUnreliable) → 앵글·앵글 파생점(ASC·MC·행운점·버텍스) 대상 줄과 ZR 없음.
 * 결정론: '지금'은 넘겨받은 today / dayAnchor 뿐 — 계산 안에서 시계를 읽지 않는다.
 */

import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { createCache } from '@/lib/calendar-engine/cache'
import { getCachedTransitChart } from '@/lib/calendar-engine/ephe-cache'
import astroZRExtractor from '@/lib/calendar-engine/extractors/astro-zr'
import { maxDailyAccel, maxDailyMotion } from '@/lib/calendar-engine/extractors/shared/noonRuns'
import { calculateOuterPlanetMilestones } from '@/lib/calendar-engine/lifecycle/outerMilestones'
import type { AstroLifecycleEventKind } from '@/lib/calendar-engine/lifecycle/astroLifecycle'
import { addDays } from '@/lib/calendar-engine/periodPillars'
import type { CalendarRange } from '@/lib/calendar-engine/types'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import { findTransitAspects } from '@/lib/astrology/foundation/transit'
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import {
  extractLongitudeSpeed,
  extractSwissLongitude,
  getPlanetList,
  isoToJD,
} from '@/lib/astrology/foundation/shared'
import { isPlaceDependentPoint } from '@/lib/astrology/foundation/placeMask'
import { angleDiff } from '@/lib/astrology/foundation/utils'
import {
  ASPECT_ANGLES,
  type AspectType,
  type Chart,
  type PlanetBase,
} from '@/lib/astrology/foundation/types'
import { getDateComponentsInTimezone } from '@/lib/datetime'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { variesOverBirthDay } from '@/lib/destiny/natalMoonRange'
import { logger } from '@/lib/logger'

type Locale = 'ko' | 'en'

const MAJOR: AspectType[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition']
/** 싣는 트랜짓 오브 상한(°)·줄 수 — 예전 slim 과 같은 값. */
const TRANSIT_ORB_MAX = 3.0
const TRANSIT_TOP = 10
/** 정지를 보지 않는 천체 — 해·달은 역행하지 않고, 교점의 '정지'는 흔들림이다. */
const NO_STATION = new Set(['Sun', 'Moon', 'True Node', 'Mean Node'])
/** 생애주기 창 — 오늘부터 24개월. */
const LIFECYCLE_MONTHS = 24

/** 엔진 점 이름 → 타이밍 줄의 짧은 이름(astroSlim 과 같은 표기). */
const SHORT_POINT: Record<string, string> = {
  'True Node': 'Node',
  'Mean Node': 'Node',
  PartOfFortune: 'Fortune',
}

export interface CounselorAstroTimingInput {
  birthDate: string
  birthTime: string
  gender: 'male' | 'female'
  birthTimeUnknown?: boolean
  birthCityUnknown?: boolean
  latitude: number
  longitude: number
  timeZone: string
  /** 보는 사람의 오늘 'YYYY-MM-DD' — 사주 줄과 같은 날짜 축. */
  today: string
  /** 그 날짜의 출생 tz 정오(counselorDayAnchor) — 캘린더 셀이 트랜짓을 재는 순간. */
  dayAnchor: Date
  /** 본명 차트(meta 포함 — B1). */
  chart: Chart
  /** 본명 추가점(Chiron · Lilith · PartOfFortune · Vertex) — 트랜짓 대상에 합친다. */
  extraPoints: PlanetBase[]
  /** 출생시각 또는 출생지 미상 — ASC·MC·하우스(와 그 파생점)를 믿을 수 없다. */
  placeUnreliable: boolean
  locale: Locale
}

export interface CounselorAstroTiming {
  /** 머리말 + 트랜짓 줄(없으면 빈 배열). */
  transits: string[]
  zr: string | null
  lifecycle: string | null
}

/** 오늘 정오 뒤 3° 창 안에서 일어나는 일 — 순간을 천체력으로 좁혀 읽은 출생 tz 민용 날짜. */
export type TransitEvent =
  /** 정확각 통과(오브 0). 지나면 분리. */
  | { kind: 'exact'; day: string }
  /**
   * 정지(역행↔순행 전환)와 그 뒤의 접근/분리. 정확각에 못 미치고 돌아서면(→ 분리) 그 순간의
   * 오브(orb)가 그 통과에서 가장 가까운 값이다.
   */
  | { kind: 'station'; day: string; applyingAfter: boolean; orb: number }

/** 한 트랜짓 줄의 원자료 — 포매팅과 분리해 순수 함수로 검증한다. */
export interface TransitRow {
  transit: string
  natal: string
  /**
   * 출생시각 미상이고 본명 점이 출생일 하루 동안 크게(≥0.5°) 움직인다 — orb·날짜가 정오 앵커
   * 기준 근사라 '~' 를 붙인다(범례: 출생일 중 변동).
   */
  natalVaries?: boolean
  type: AspectType
  orb: number
  applying: boolean
  /** 오늘 정오 뒤, 3° 를 벗어나기 전까지의 정확·정지(시간 순). */
  events?: TransitEvent[]
  /** 3° 를 벗어나는 순간의 출생 tz 날짜(탐색 상한 안에서 못 찾으면 없음). */
  inOrbTo?: string
}

/** 한 타임라인 — 보는 사람의 해 안이면 MM-DD, 아니면 YYYY-MM-DD. */
function dayLabel(ymd: string, today: string): string {
  return ymd.slice(0, 4) === today.slice(0, 4) ? ymd.slice(5) : ymd
}

function localDateIn(at: Date, timeZone: string): string {
  const p = getDateComponentsInTimezone(at, timeZone)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

function plusMonths(ymd: string, months: number): string {
  const y = Number(ymd.slice(0, 4))
  const m = Number(ymd.slice(5, 7)) - 1 + months
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}${ymd.slice(7)}`
}

const point = (name: string, l: Locale) => timingLabels.point(SHORT_POINT[name] ?? name, l)

/**
 * 트랜짓 줄 포맷(순수). 달 줄은 오늘 한 순간의 값이라 상태·창 없이 '(today)' 만 붙인다.
 * 나머지: 지금 접근/분리 → 정확·정지(→ 그 뒤 접근/분리) 시간 순 → 3° 를 벗어나는 날.
 */
export function formatTransitRows(rows: TransitRow[], locale: Locale, today: string): string[] {
  if (!rows.length) return []
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const out = [L('트랜짓 (오브≤3°):', 'transits (orb≤3°):')]
  for (const r of rows) {
    const natal = `${r.natalVaries ? '~' : ''}${point(r.natal, locale)}`
    const head = `  ${point(r.transit, locale)}(t) ${timingLabels.aspect(r.type, locale)} ${natal} ${r.orb.toFixed(1)}°`
    if (r.transit === 'Moon') {
      out.push(`${head} ${L('(오늘)', '(today)')}`)
      continue
    }
    const parts: string[] = [r.applying ? L('접근', 'applying') : L('분리', 'separating')]
    // 이어지는 정확 통과(교점의 흔들림 등)는 한 항목에 날짜를 쉼표로 잇는다.
    let exactRun: string[] | null = null
    const flushExact = () => {
      if (exactRun) parts.push(L(`정확 ${exactRun.join(', ')}`, `exact ${exactRun.join(', ')}`))
      exactRun = null
    }
    for (const e of r.events ?? []) {
      const d = dayLabel(e.day, today)
      if (e.kind === 'exact') {
        ;(exactRun ??= []).push(d)
        continue
      }
      flushExact()
      if (e.applyingAfter) {
        parts.push(L(`정지 ${d} → 접근`, `station ${d} → applying`))
      } else {
        // 정확각에 못 미치고 돌아섬 — 그 순간의 오브가 이 통과의 최소.
        const o = `${e.orb.toFixed(1)}°`
        parts.push(L(`정지 ${d} (${o}) → 분리`, `station ${d} (${o}) → separating`))
      }
    }
    flushExact()
    if (r.inOrbTo)
      parts.push(
        L(`${dayLabel(r.inOrbTo, today)}까지 오브 내`, `in orb to ${dayLabel(r.inOrbTo, today)}`)
      )
    out.push(`${head} ${parts.join(' · ')}`)
  }
  return out
}

/** 3° 창 탐색 상한(일) — 외행성의 3° 창(길면 3년 남짓)을 넉넉히 덮는다. 건너뛰기라 싸다. */
const SCAN_CAP_DAYS = 4400
/** 순간 이분 정밀도(JD) — 1분. 날짜만 필요하다. */
const JD_EPS = 1 / 1440
const JD_UNIX_EPOCH = 2440587.5
const DAY_MS = 86_400_000

/** 그 순간의 황경·속도 — noonPlanetPosition·트랜짓 차트와 같은 swe_calc_ut(SEFLG_SPEED). */
function bodyAt(planet: string, jd: number): { lon: number; speed: number } | null {
  const id = getPlanetList()[planet]
  if (typeof id !== 'number') return null
  const sw = getSwisseph()
  const res = sw.swe_calc_ut(jd, id, sw.SEFLG_SPEED)
  if ('error' in res) return null
  const speed = extractLongitudeSpeed(res)
  return typeof speed === 'number' ? { lon: extractSwissLongitude(res), speed } : null
}

interface ScanSample {
  jd: number
  lon: number
  speed: number
  /** 정확각 지점까지의 부호 있는 거리(°, −180..180). |d| = orb. */
  d: number
}

/**
 * 오늘 정오부터 3° 창 끝까지 — 정확(정확각 통과)·정지·이탈 순간을 찾아 출생 tz 날짜로.
 *
 * 정오 표본을 건너뛰며 걷는다: 하루 최대 이동(vmax)으로 min(|d|, 3−|d|)/vmax 일 안에는 정확각도
 * 3° 경계도 못 넘고, 하루 최대 가속(acc)으로 |속도|/acc 일 안에는 정지가 없다(noonRuns 의
 * extendRun 과 같은 원리). 무언가 바뀐 하루는 그 안을 이분해 순간을 1분 안으로 좁힌다 —
 * 정오 표본 날짜가 아니라 그 순간의 민용 날짜다(정오 뒤 정지는 그날, 앞이면 그날).
 * 해·달·교점은 정지를 보지 않는다(NO_STATION). 결정론: 오늘 날짜에서만 시작한다.
 */
function scanWindow(
  planet: string,
  target: number,
  today: string,
  timeZone: string
): { events: TransitEvent[]; exitDay?: string } {
  const dOf = (lon: number) => ((((lon - target) % 360) + 540) % 360) - 180
  const at = (jd: number): ScanSample | null => {
    const b = bodyAt(planet, jd)
    return b ? { jd, lon: b.lon, speed: b.speed, d: dOf(b.lon) } : null
  }
  const noon = (day: string) => at(isoToJD(`${day}T12:00:00`, timeZone))
  /** f 의 부호가 lo 와 hi 에서 다를 때 그 경계 순간. */
  const bisect = (lo: number, hi: number, f: (s: ScanSample) => number): number => {
    const fLo = Math.sign(f(at(lo)!))
    while (hi - lo > JD_EPS) {
      const mid = (lo + hi) / 2
      const s = at(mid)
      if (!s) break
      if (Math.sign(f(s)) === fLo) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }
  const civil = (jd: number) =>
    localDateIn(new Date(Math.round((jd - JD_UNIX_EPOCH) * DAY_MS)), timeZone)

  const tracksStation = !NO_STATION.has(planet)
  const vmax = maxDailyMotion(planet)
  const acc = maxDailyAccel(planet)
  const events: TransitEvent[] = []
  let cur = noon(today)
  if (!cur || Math.abs(cur.d) > TRANSIT_ORB_MAX) return { events }
  const flips = (a: ScanSample, b: ScanSample) => ({
    exit: Math.abs(b.d) > TRANSIT_ORB_MAX,
    exact: b.d >= 0 !== a.d >= 0 && Math.abs(a.d) < 90 && Math.abs(b.d) < 90,
    station: tracksStation && b.speed >= 0 !== a.speed >= 0,
  })
  let off = 0
  while (off < SCAN_CAP_DAYS) {
    const absD = Math.abs(cur.d)
    let k = Math.floor(Math.min(absD, TRANSIT_ORB_MAX - absD) / vmax)
    if (tracksStation) k = acc ? Math.min(k, Math.floor(Math.abs(cur.speed) / acc)) : 1
    k = Math.max(1, Math.min(k, SCAN_CAP_DAYS - off))
    let next = noon(addDays(today, off + k))
    if (!next) return { events }
    let f = flips(cur, next)
    if (k > 1 && (f.exit || f.exact || f.station)) {
      // 최대 이동·가속 가정이 깨진 경우(모의 천체력 등) — 하루씩 다시 걷는다.
      k = 1
      next = noon(addDays(today, off + 1))
      if (!next) return { events }
      f = flips(cur, next)
    }
    const found: Array<{ jd: number; ev: TransitEvent | null }> = []
    if (f.station) {
      const jd = bisect(cur.jd, next.jd, (s) => s.speed)
      const s = at(jd)
      if (s)
        found.push({
          jd,
          ev: {
            kind: 'station',
            day: civil(jd),
            // 정지 뒤 방향(next 의 속도 부호)이 정확각 쪽이면 접근.
            applyingAfter: s.d * next.speed < 0,
            orb: Math.abs(s.d),
          },
        })
    }
    if (f.exact) {
      const jd = bisect(cur.jd, next.jd, (s) => s.d)
      found.push({ jd, ev: { kind: 'exact', day: civil(jd) } })
    }
    if (f.exit) {
      const jd = bisect(cur.jd, next.jd, (s) => Math.abs(s.d) - TRANSIT_ORB_MAX)
      found.push({ jd, ev: null })
    }
    found.sort((a, b) => a.jd - b.jd)
    for (const x of found) {
      if (!x.ev) return { events, exitDay: civil(x.jd) }
      events.push(x.ev)
    }
    cur = next
    off += k
  }
  return { events }
}

/** 정확각 지점 — 합 = 본명, 대립 = 맞은편, 그 밖은 본명 ± 각 중 지금 트랜짓에 가까운 쪽. */
function aspectTarget(natalLon: number, transitLon: number, angle: number): number {
  if (angle === 0 || angle === 180) return (natalLon + angle) % 360
  const a = (natalLon + angle) % 360
  const b = (natalLon - angle + 360) % 360
  return angleDiff(transitLon, a) <= angleDiff(transitLon, b) ? a : b
}

async function transitRows(
  input: CounselorAstroTimingInput,
  natal: NatalContext,
  cache: ReturnType<typeof createCache>
): Promise<TransitRow[]> {
  const { today, timeZone } = input
  const timeUnknown = !!input.birthTimeUnknown
  // 오늘 정오 하늘 — 캘린더 셀과 같은 순간(같은 캐시 키).
  const sky = await getCachedTransitChart({
    iso: `${today}T12:00:00`,
    latitude: natal.astro.location.latitude,
    longitude: natal.astro.location.longitude,
    timeZone,
    inMemoryCache: cache,
  })
  const natalChart: Chart = {
    ...natal.astro.chart,
    planets: [...natal.astro.chart.planets, ...(natal.astro.extraPoints ?? [])],
  }
  const natalSpeed = new Map(natalChart.planets.map((p) => [p.name, p.speed]))
  const hits = findTransitAspects(sky, natalChart, MAJOR)
    .filter((a) => a.orb <= TRANSIT_ORB_MAX)
    .filter((a) => !(input.placeUnreliable && isPlaceDependentPoint(a.natalPoint)))
    // 시각 미상 — 본명 달은 하루 ~13° 범위라 달이 낀 줄은 싣지 않는다.
    .filter((a) => !(timeUnknown && (a.transitPlanet === 'Moon' || a.natalPoint === 'Moon')))
    .sort((a, b) => a.orb - b.orb)
  let moonKept = false
  const picked = hits
    .filter((a) => {
      if (a.transitPlanet !== 'Moon') return true
      if (moonKept) return false
      moonKept = true
      return true
    })
    .slice(0, TRANSIT_TOP)

  return picked.map((a) => {
    const row: TransitRow = {
      transit: a.transitPlanet,
      natal: a.natalPoint,
      type: a.type as AspectType,
      orb: a.orb,
      applying: a.isApplying,
    }
    if (timeUnknown && variesOverBirthDay(a.natalPoint, natalSpeed.get(a.natalPoint)))
      row.natalVaries = true
    if (a.transitPlanet === 'Moon') return row
    const angle = ASPECT_ANGLES[a.type as AspectType]
    const target = aspectTarget(a.to.longitude, a.from.longitude, angle)
    const { events, exitDay } = scanWindow(a.transitPlanet, target, today, timeZone)
    if (events.length) row.events = events
    if (exitDay) row.inOrbTo = exitDay
    return row
  })
}

interface ZrPeriod {
  level: 1 | 2
  sign: string
  start: string
  end: string
  peak: boolean
  loosing: boolean
}

/** ZR 정신점 L1·L2 한 줄(순수). */
export function formatZrLine(periods: ZrPeriod[], locale: Locale, today: string): string | null {
  if (!periods.length) return null
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const parts = periods.map((p) => {
    const tags = [
      p.peak ? L('정점', 'peak') : '',
      p.loosing ? L('결 풀림', 'loosing of the bond') : '',
    ]
      .filter(Boolean)
      .join(', ')
    return `L${p.level} ${timingLabels.sign(p.sign, locale)} ${dayLabel(p.start, today)}~${dayLabel(p.end, today)}${tags ? ` (${tags})` : ''}`
  })
  return `${L('ZR 영혼', 'ZR Spirit')}: ${parts.join(' · ')}`
}

/**
 * 순간 경계 기간의 출생 tz 날짜 창 — 시작 = 시작 순간의 민용 날짜, 끝 = 다음 기간이 시작하는
 * 날의 전날(포함). 사주 기간 줄(월운 12-07~2027-01-04 · 다음 2027-01-05부터 — 절입 순간의 민용
 * 날짜가 새 기간의 첫날)과 같은 규칙·같은 '~' 뜻이다(끝 포함, 겹침 없음).
 */
export function periodDaysIn(
  startIso: string,
  endIso: string,
  timeZone: string
): { start: string; end: string } {
  return {
    start: localDateIn(new Date(startIso), timeZone),
    end: addDays(localDateIn(new Date(endIso), timeZone), -1),
  }
}

async function zrPeriods(
  natal: NatalContext,
  range: CalendarRange,
  cache: ReturnType<typeof createCache>,
  today: string,
  timeZone: string
): Promise<ZrPeriod[]> {
  const signals = await astroZRExtractor.extract({ natal, range, cache })
  const out: ZrPeriod[] = []
  for (const level of [1, 2] as const) {
    // 기간 신호(event 없음)만 — 정점·결 풀림은 같은 창의 표지로 접는다.
    const cands = signals.filter((s) => {
      const d = s.evidence?.detail as { lot?: string; level?: number; event?: string } | undefined
      return d?.lot === 'Spirit' && d.level === level && !d.event
    })
    // 경계가 오늘 안에 있으면 두 기간이 범위에 걸린다 — 날짜 창(periodDaysIn)이 오늘을 품은 쪽
    // (경계 날은 새 기간 — 찍힌 창과 고른 기간이 어긋나지 않는다).
    const withDays = cands.map((s) => ({
      s,
      days: periodDaysIn(s.active.start, s.active.end, timeZone),
    }))
    const hit =
      withDays.find(({ days }) => days.start <= today && today <= days.end) ??
      withDays[withDays.length - 1]
    if (!hit) continue
    const sig = hit.s
    const d = sig.evidence?.detail as {
      sign: string
      isPeak?: boolean
      isLoosingOfTheBond?: boolean
    }
    // 기간 경계는 순간(생일 정오 UTC + 년 × 365.25일) — UTC 날짜를 자르지 않고 출생 tz 날짜로.
    const days = hit.days
    out.push({
      level,
      sign: d.sign,
      start: days.start,
      end: days.end,
      peak: !!d.isPeak,
      loosing: !!d.isLoosingOfTheBond,
    })
  }
  return out
}

const LIFECYCLE_LABEL: Record<AstroLifecycleEventKind, [string, string]> = {
  jupiter_return_1: ['첫 목성 회귀', '1st Jupiter return'],
  jupiter_return_2: ['두 번째 목성 회귀', '2nd Jupiter return'],
  jupiter_return_3: ['세 번째 목성 회귀', '3rd Jupiter return'],
  jupiter_return_5: ['다섯 번째 목성 회귀', '5th Jupiter return'],
  saturn_return_1: ['첫 토성 회귀', '1st Saturn return'],
  saturn_return_2: ['두 번째 토성 회귀', '2nd Saturn return'],
  progressed_lunar_1: ['진행 달 회귀', 'progressed Moon return'],
  pluto_square_pluto: ['명왕성 본명 사각', 'Pluto square natal Pluto'],
  uranus_opposition: ['천왕성 본명 대립', 'Uranus opposition natal Uranus'],
  neptune_square: ['해왕성 본명 사각', 'Neptune square natal Neptune'],
  chiron_return: ['카이런 회귀', 'Chiron return'],
  uranus_return: ['천왕성 회귀', 'Uranus return'],
}

export interface LifecycleEntry {
  kind: AstroLifecycleEventKind
  /** 첫 정확 통과의 출생 tz 날짜. */
  exact: string
  /** 같은 묶음의 마지막 정확 통과(한 번만 지나면 exact 와 같다). */
  lastExact: string
  /** 통과 창(정확각 1° 안) 시작·끝의 출생 tz 날짜. */
  windowStart: string
  windowEnd: string
}

/** 생애주기 한 줄(순수). */
export function formatLifecycleLine(
  entries: LifecycleEntry[],
  locale: Locale,
  today: string
): string | null {
  if (!entries.length) return null
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const parts = entries.map((e) => {
    const [ko, en] = LIFECYCLE_LABEL[e.kind]
    const last =
      e.lastExact !== e.exact
        ? L(
            `, 마지막 통과 ${dayLabel(e.lastExact, today)}`,
            `, last pass ${dayLabel(e.lastExact, today)}`
          )
        : ''
    const win = `${dayLabel(e.windowStart, today)}~${dayLabel(e.windowEnd, today)}`
    return `${L(ko, en)} ${dayLabel(e.exact, today)}${last} (${L(`오브 ${win}`, `in orb ${win}`)})`
  })
  return `${L('생애주기', 'life cycle')}: ${parts.join(' · ')}`
}

async function lifecycleEntries(
  input: CounselorAstroTimingInput,
  natal: NatalContext
): Promise<LifecycleEntry[]> {
  const milestones = await calculateOuterPlanetMilestones(natal)
  const until = plusMonths(input.today, LIFECYCLE_MONTHS)
  const tz = input.timeZone
  return milestones
    .filter((m) => !(input.birthTimeUnknown && m.kind === 'progressed_lunar_1'))
    .map((m) => ({
      kind: m.kind,
      exact: m.exactDateISO,
      lastExact: localDateIn(new Date(m.lastExactAt), tz),
      windowStart: localDateIn(new Date(m.window.start), tz),
      windowEnd: localDateIn(new Date(m.window.end), tz),
      at: Date.parse(m.exactAt),
    }))
    .filter((e) => e.windowStart <= until && e.windowEnd >= input.today)
    .sort((a, b) => a.at - b.at)
    .map(({ at: _at, ...e }) => e)
}

/**
 * 상담사 점성 타이밍 줄(A13 트랜짓 · A08 ZR · A21 생애주기). 부분 실패는 그 줄만 빠진다
 * (warn 로그) — 본명·다른 타이밍 줄은 그대로 나간다.
 */
export async function buildCounselorAstroTiming(
  input: CounselorAstroTimingInput
): Promise<CounselorAstroTiming> {
  const empty: CounselorAstroTiming = { transits: [], zr: null, lifecycle: null }
  let natal: NatalContext
  try {
    // 캘린더와 같은 NatalContext — Prisma 영속 캐시(getOrBuildNatalContext) 없이 직접 짓는다.
    const built = await buildNatalContext(
      {
        birthDate: input.birthDate,
        birthTime: input.birthTime,
        gender: input.gender,
        latitude: input.latitude,
        longitude: input.longitude,
        timeZone: input.timeZone,
        birthTimeUnknown: input.birthTimeUnknown,
        birthCityUnknown: input.birthCityUnknown,
        now: input.dayAnchor,
      },
      { astroChart: input.chart }
    )
    // 트랜짓 대상 추가점 — 줄의 B1 포인트와 같은 값(앵글 파생점은 장소를 믿을 때만).
    const extraPoints = input.extraPoints.filter(
      (p) => !(input.placeUnreliable && isPlaceDependentPoint(p.name))
    )
    natal = { ...built, astro: { ...built.astro, extraPoints } }
  } catch (err) {
    logger.warn('[counselorTiming] natal context unavailable — astro timing lines omitted', {
      err: err instanceof Error ? err.message : String(err),
    })
    return empty
  }

  const cache = createCache()
  const range: CalendarRange = {
    start: `${input.today}T00:00:00.000Z`,
    end: `${input.today}T23:59:59.999Z`,
    granularity: 'day',
  }
  const out: CounselorAstroTiming = { ...empty }

  try {
    out.transits = formatTransitRows(
      await transitRows(input, natal, cache),
      input.locale,
      input.today
    )
  } catch (err) {
    logger.warn('[counselorTiming] transit rows failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  // ZR 은 정신점(ASC 기반 lot, 낮/밤 공식)에서 시작 — 시각·장소·섹트를 다 알 때만.
  if (!input.birthTimeUnknown && !input.placeUnreliable && natal.astro.sect != null) {
    try {
      out.zr = formatZrLine(
        await zrPeriods(natal, range, cache, input.today, input.timeZone),
        input.locale,
        input.today
      )
    } catch (err) {
      logger.warn('[counselorTiming] ZR line failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  try {
    out.lifecycle = formatLifecycleLine(
      await lifecycleEntries(input, natal),
      input.locale,
      input.today
    )
  } catch (err) {
    logger.warn('[counselorTiming] life-cycle line failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }
  return out
}
