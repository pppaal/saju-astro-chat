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
 *  - D6·D7 정확각 목록(skyScan): 빠른 행성(해·수·금·화) 14일, 느린 행성(목성~명왕성·교점) 12개월의
 *    본명 점 정확각 순간과 12개월 정지(수성~명왕성). in-orb 줄에 이미 찍힌 정확은 다시 싣지 않는다.
 *
 * 날짜는 모두 YYYY-MM-DD(fullDate) — 기간은 포함 끝 없이 'from'·'next … from'·'leaves orb'.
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
import {
  calculateFourthJupiterReturn,
  calculateOuterPlanetMilestones,
  type LifeMilestoneKind,
} from '@/lib/calendar-engine/lifecycle/outerMilestones'
import { addDays } from '@/lib/calendar-engine/periodPillars'
import type { CalendarRange } from '@/lib/calendar-engine/types'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import { findTransitAspects } from '@/lib/astrology/foundation/transit'
import { isoToJD } from '@/lib/astrology/foundation/shared'
import { isPlaceDependentPoint } from '@/lib/astrology/foundation/placeMask'
import { angleDiff, ZODIAC_SIGNS } from '@/lib/astrology/foundation/utils'
import type { MoonPhase } from '@/lib/astrology/foundation/electional'
import { moonOnDate, type MoonOnDate } from '@/lib/calendar-engine/lunations'
import {
  ASPECT_ANGLES,
  type AspectType,
  type Chart,
  type PlanetBase,
} from '@/lib/astrology/foundation/types'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { moonRangeOverBirthDay, variesOverBirthDay } from '@/lib/destiny/natalMoonRange'
import { addDaysYmd, dayStartUtcMs, ymdInTz } from '@/lib/destiny/fullDate'
import {
  bodyAt,
  FAST_BODIES,
  findArcWindows,
  findExacts,
  findHardWindows,
  findStations,
  natalTargets,
  slowBodies,
  STATION_BODIES,
  type ExactHit,
  type HardWindow,
  type RangeHit,
  type StationHit,
} from '@/lib/destiny/skyScan'
import { logger } from '@/lib/logger'

type Locale = 'ko' | 'en'

const MAJOR: AspectType[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition']
/** 싣는 트랜짓 오브 상한(°)·줄 수 — 예전 slim 과 같은 값. 느린 천체(목성~명왕성·교점) 줄은
 * 상한 밖이어도 늘 싣는다(D1) — 상한은 달·빠른 행성 줄에만 걸린다. */
const TRANSIT_ORB_MAX = 3.0
const TRANSIT_TOP = 10
/** 빠른 행성 정확각 창(일)·느린 행성 정확각·정지 창(일). */
const FAST_EXACT_DAYS = 14
const SLOW_EXACT_DAYS = 365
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
  /**
   * 보는 사람의 현지 날짜 'YYYY-MM-DD'(today 와 다를 수 있음). 다르면 달 줄은 '(오늘)' 대신
   * 계산한 날짜(today)를 단다 — (오늘)/(내일) 표지는 보는 사람 날짜를 따른다(H4 후속).
   */
  viewerToday?: string
  /**
   * 보는 사람의 tz — '오늘 행성' 줄의 삭·상현·망·하현을 달력처럼 보는 사람의 하루로 센다(없으면
   * timeZone). 날짜가 같아도 tz 가 다를 수 있어 viewerToday 와 따로 받는다.
   */
  viewerTimeZone?: string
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
  /**
   * 그날 하늘 한 줄 — 달 사인·위상 + 본명에 가장 센 트랜짓 접촉(엔진이 고른다). 달 접촉이 오브
   * 안에 없어도 늘 싣는다(점성만 '오늘 어때?' 답의 재료 — 사주는 DAILY 14일 줄이 있다).
   */
  today: string | null
  /** 머리말 + 느린 행성(목성~명왕성·교점)의 트랜짓 줄(없으면 빈 배열). */
  transits: string[]
  /** 머리말 + 며칠이면 지나가는 천체(해·달·수성·금성·화성)의 트랜짓 줄 — 하루를 묻는 턴에만 싣는다. */
  dayTransits: string[]
  /** 머리말 + 빠른 행성 14일 정확각(날짜별 한 줄). */
  fastExacts: string[]
  /** 머리말 + 느린 행성 12개월 정확각(천체·각·대상별 한 줄). */
  slowExacts: string[]
  /** 머리말 + 무거운 느린 접촉 구간(토성~명왕성, 천체별 한 줄). 없으면 빈 배열. */
  heavyRuns: string[]
  /** 무거운 창을 삶의 영역별로 묶은 항목(둘 다 모드의 '한눈에' 영역 줄 끝 — skyByArea). */
  skyAreas: Partial<Record<SkyArea, string[]>>
  /** 출생시각 미상 — 느린 천체 × ~달 범위 창(머리말 + 줄). 시각을 알면 빈 배열. */
  moonArc: string[]
  /** 12개월 정지 한 줄. */
  stations: string | null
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

const localDateIn = (at: Date, timeZone: string): string => ymdInTz(at, timeZone)

function plusMonths(ymd: string, months: number): string {
  const y = Number(ymd.slice(0, 4))
  const m = Number(ymd.slice(5, 7)) - 1 + months
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}${ymd.slice(7)}`
}

const point = (name: string, l: Locale) => timingLabels.point(SHORT_POINT[name] ?? name, l)

/**
 * 상승점·중천점의 맞은편 — 4차 블라인드(chat10 r5, KO): '명왕성 [대립] 상승점'을 '명왕성이 짝의 자리를
 * 맞은편에서 누른다'로 거꾸로 읽었다. 상승점과 마주 선 행성은 짝의 자리(하강점) 위에, 중천점과 마주 선
 * 행성은 집의 자리(천저) 위에 있다 — 그 쉬운 이름을 줄에 붙여 모델이 옮기게 한다(규칙 대신 데이터).
 */
export function oppositeAngleGloss(target: string, aspect: string, locale: Locale): string | null {
  if (String(aspect).toLowerCase() !== 'opposition') return null
  if (target === 'Ascendant' || target === 'ASC')
    return locale === 'ko' ? '짝의 자리' : 'partnership point'
  if (target === 'MC') return locale === 'ko' ? '집의 자리' : 'home point'
  return null
}

/**
 * 느린 구간·하늘 줄(궁합 커플 달 줄 포함)의 대상 이름 — 관계어를 붙인 점('[긴장] 금성' / '[square] Venus', 시간 미상 변동
 * 점은 '~'), 맞은편 앵글은 그 자리 위('짝의 자리 위' / 'on the partnership point'). 스타일 C 사실
 * 점검(KO): 관계어 없이 '토성 … (금성)'만 적으니 사각을 '토성이 금성 위에'로, '(짝의 자리)'를 '짝의
 * 자리 맞은편'으로 읽었다 — 관계를 줄에 적어 모델이 옮기게 한다.
 */
export function skyTargetLabel(
  target: string,
  varies: boolean,
  aspect: string,
  locale: Locale
): string {
  const g = oppositeAngleGloss(target, aspect, locale)
  if (g) return locale === 'ko' ? `${g} 위` : `on the ${g}`
  return `${timingLabels.aspect(aspect, locale)} ${varies ? '~' : ''}${point(target, locale)}`
}

const HARD_ASPECT_SET = new Set(['conjunction', 'square', 'opposition'])

/**
 * 트랜짓 줄 포맷(순수). 달 줄은 오늘 한 순간의 값이라 상태·창 없이 '(today)' 만 붙인다 — 단
 * 보는 사람 날짜(viewerToday)가 today 와 다르면 '(today)' 대신 그 값을 잰 날짜 '(YYYY-MM-DD)'
 * (H4 후속: (오늘)/(내일) 표지는 보는 사람 날짜 기준이라, 출생 tz 날짜에 '오늘'을 달면 DAILY 와
 * 어긋난다).
 * 나머지: 지금 접근/분리 → 정확·정지(→ 그 뒤 접근/분리) 시간 순 → 3° 를 벗어나는 날
 * ('leaves orb <날짜>' — 이탈 순간의 민용 날짜). 날짜는 모두 YYYY-MM-DD.
 */
export function formatTransitRows(
  rows: TransitRow[],
  locale: Locale,
  today?: string,
  viewerToday?: string
): string[] {
  if (!rows.length) return []
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const out = [L('트랜짓 (오브≤3°):', 'transits (orb≤3°):')]
  const moonTag =
    today && viewerToday && viewerToday !== today ? `(${today})` : L('(오늘)', '(today)')
  for (const r of rows) {
    const natal = `${r.natalVaries ? '~' : ''}${point(r.natal, locale)}`
    const head = `  ${point(r.transit, locale)}(t) ${timingLabels.aspect(r.type, locale)} ${natal} ${r.orb.toFixed(1)}°`
    if (r.transit === 'Moon') {
      out.push(`${head} ${moonTag}`)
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
      const d = e.day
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
    if (r.inOrbTo) parts.push(L(`${r.inOrbTo} 오브 이탈`, `leaves orb ${r.inOrbTo}`))
    const g = oppositeAngleGloss(r.natal, r.type, locale)
    if (g) parts.push(L(`${g} 위`, `on the ${g}`))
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

/** 한 사람의 in-orb 트랜짓 줄 입력(A7) — 궁합도 같은 함수로 사람마다 부른다. */
export interface TransitRowsInput {
  /** 본명 차트(행성 + 교점 + ASC/MC). */
  chart: Chart
  /** 본명 추가점(카이런·릴리스·행운점·버텍스) — 트랜짓 대상에 합친다. */
  extraPoints: PlanetBase[]
  /** 트랜짓 차트 좌표(행성 황경엔 영향 없음 — 캘린더 셀과 같은 캐시 키). */
  latitude: number
  longitude: number
  /** 줄의 시계 — 정오 표본·순간의 민용 날짜. */
  timeZone: string
  /** 그 시계의 오늘 'YYYY-MM-DD'. */
  today: string
  placeUnreliable: boolean
  timeUnknown: boolean
}

/**
 * D1 캡(순수) — 오브 순 hits 에서 느린 행성(목성~명왕성·교점) 줄은 캡 없이 전부 남는다. 캡
 * (TRANSIT_TOP)이 자르는 건 달·빠른 행성 줄뿐: 그 줄은 오브 순위가 TRANSIT_TOP 안일 때만(LEAN 과
 * 같은 순위 규칙 — 빠른 행성 줄 수는 그대로, 예전에 잘리던 느린 줄만 돌아온다). 달은 한 줄.
 */
export function pickTransitHits<T extends { transitPlanet: string }>(
  hits: T[],
  slow: ReadonlySet<string>,
  top: number = TRANSIT_TOP
): T[] {
  let moonKept = false
  let rank = 0
  return hits.filter((a) => {
    if (slow.has(a.transitPlanet)) {
      rank++
      return true
    }
    if (a.transitPlanet === 'Moon') {
      if (moonKept) return false
      moonKept = true
    }
    if (rank >= top) return false
    rank++
    return true
  })
}

/**
 * 오늘(timeZone 정오) 오브 ≤3° 트랜짓 줄 — 오브 순. 느린 천체(목성~명왕성·교점) 줄은 늘 싣고,
 * 달 줄은 하나, 달·빠른 행성 줄은 오브 순위 TRANSIT_TOP 안일 때만(D1 — pickTransitHits).
 * slowOnly 면 느린 천체 줄만(궁합 C6).
 */
export async function transitRowsFor(
  input: TransitRowsInput,
  opts: { slowOnly?: boolean; cache?: ReturnType<typeof createCache> } = {}
): Promise<TransitRow[]> {
  const { today, timeZone, timeUnknown } = input
  // 오늘 정오 하늘 — 캘린더 셀과 같은 순간(같은 캐시 키).
  const sky = await getCachedTransitChart({
    iso: `${today}T12:00:00`,
    latitude: input.latitude,
    longitude: input.longitude,
    timeZone,
    inMemoryCache: opts.cache ?? createCache(),
  })
  const natalChart: Chart = {
    ...input.chart,
    planets: [
      ...input.chart.planets,
      ...input.extraPoints.filter((p) => !(input.placeUnreliable && isPlaceDependentPoint(p.name))),
    ],
  }
  const natalSpeed = new Map(natalChart.planets.map((p) => [p.name, p.speed]))
  const slow = new Set(slowBodies())
  const hits = findTransitAspects(sky, natalChart, MAJOR)
    .filter((a) => a.orb <= TRANSIT_ORB_MAX)
    .filter((a) => !(input.placeUnreliable && isPlaceDependentPoint(a.natalPoint)))
    // 시각 미상 — 본명 달은 하루 ~13° 범위라 달이 낀 줄은 싣지 않는다.
    .filter((a) => !(timeUnknown && (a.transitPlanet === 'Moon' || a.natalPoint === 'Moon')))
    .filter((a) => !opts.slowOnly || slow.has(a.transitPlanet))
    .sort((a, b) => a.orb - b.orb)
  const picked = pickTransitHits(hits, slow)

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

/** 정확 키 'body|aspect|target|YYYY-MM-DD' — in-orb 줄에 찍힌 정확은 정확각 목록에서 뺀다(R8). */
export const exactKey = (body: string, aspect: string, target: string, ymd: string) =>
  `${body}|${aspect}|${target}|${ymd}`

/**
 * in-orb 줄이 이미 싣는 정확 키 집합. today 를 주면 in-orb 줄이 있는 쌍의 '오늘' 정확도 넣는다 —
 * 오늘 이미 지난 정확(줄은 분리 0.1°)은 그 줄이 이미 말한다.
 */
export function printedExactKeys(rows: TransitRow[], today?: string): Set<string> {
  const out = new Set<string>()
  for (const r of rows) {
    if (today) out.add(exactKey(r.transit, r.type, r.natal, today))
    for (const e of r.events ?? [])
      if (e.kind === 'exact') out.add(exactKey(r.transit, r.type, r.natal, e.day))
  }
  return out
}

const hitLabel = (h: ExactHit, locale: Locale) =>
  `${point(h.body, locale)}(t) ${timingLabels.aspect(h.aspect, locale)} ${h.varies ? '~' : ''}${point(h.target, locale)}`

/**
 * 빠른 행성 정확각(D6, 순수) — 날짜별 한 줄, 그날 안은 순간 순. 역행 중 정확이면 ' R'.
 * hits 는 이미 창·중복이 걸러진 것.
 */
export function formatFastExactLines(hits: ExactHit[], locale: Locale, _today?: string): string[] {
  if (!hits.length) return []
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const byDay = new Map<string, string[]>()
  for (const h of [...hits].sort((a, b) => a.instantMs - b.instantMs)) {
    const items = byDay.get(h.ymd) ?? []
    items.push(`${hitLabel(h, locale)}${h.retro ? ' R' : ''}`)
    byDay.set(h.ymd, items)
  }
  return [
    L(`빠른 행성 정확각 (${FAST_EXACT_DAYS}일):`, `fast exacts (${FAST_EXACT_DAYS} days):`),
    ...[...byDay].map(([d, items]) => `  ${d} ${items.join(' · ')}`),
  ]
}

/**
 * 느린 행성 정확각 줄(D7·C6, 순수) — 천체마다 한 줄, 그 안은 (각·대상)별 창 안의 정확 날짜
 * 전부(역행 통과는 R), 항목은 첫 날짜 순, 줄은 slowBodies() 순. 같은 각이 같은 날짜들로 여러
 * 대상에 걸리면(본명 합 — 태양·천왕성 0.0°) 묶는다. 운명·궁합 상담사가 같은 문법을 쓴다
 * (천체 이름을 줄마다 반복하지 않는다 — 토큰).
 *   '  Jupiter(t): [square] Pluto 2027-03-02 R, 2027-05-25 · [trine] Sun/Uranus 2027-09-09'
 */
export function slowExactRowsByBody(hits: ExactHit[], locale: Locale): string[] {
  type Item = { first: number; aspect: string; targets: string[]; dates: string[] }
  const byPair = new Map<string, Item & { body: string }>()
  for (const h of [...hits].sort((a, b) => a.instantMs - b.instantMs)) {
    const key = `${h.body}|${h.aspect}|${h.target}`
    const it = byPair.get(key) ?? {
      body: h.body,
      first: h.instantMs,
      aspect: h.aspect,
      targets: [`${h.varies ? '~' : ''}${point(h.target, locale)}`],
      dates: [],
    }
    it.dates.push(`${h.ymd}${h.retro ? ' R' : ''}`)
    byPair.set(key, it)
  }
  const byBody = new Map<string, Map<string, Item>>()
  for (const it of byPair.values()) {
    const items = byBody.get(it.body) ?? new Map<string, Item>()
    const mk = `${it.aspect}|${it.dates.join(',')}`
    const m = items.get(mk)
    if (m) m.targets.push(...it.targets)
    else
      items.set(mk, {
        first: it.first,
        aspect: it.aspect,
        targets: [...it.targets],
        dates: it.dates,
      })
    byBody.set(it.body, items)
  }
  const order = slowBodies()
  return [...byBody]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([body, items]) => {
      const parts = [...items.values()]
        .sort((x, y) => x.first - y.first)
        .map(
          (i) =>
            `${timingLabels.aspect(i.aspect, locale)} ${i.targets.join('/')} ${i.dates.join(', ')}`
        )
      return `  ${point(body, locale)}(t): ${parts.join(' · ')}`
    })
}

/** 느린 행성 정확각 블록(D7, 순수) — 헤더 + slowExactRowsByBody. hits 는 이미 창·중복이 걸러진 것. */
export function formatSlowExactLines(hits: ExactHit[], locale: Locale, _today?: string): string[] {
  if (!hits.length) return []
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  return [
    L(
      `느린 행성 정확각 (12개월, 천체별; R = 역행 통과):`,
      `slow exacts (12 months, by body; R = retrograde pass):`
    ),
    ...slowExactRowsByBody(hits, locale),
  ]
}

/** 느린 구간의 천체 — 토성·천왕성·해왕성·명왕성(목성은 키우는 쪽, 교점은 방향이라 뺀다). */
export const HEAVY_BODIES = ['Saturn', 'Uranus', 'Neptune', 'Pluto'] as const
/** 느린 구간의 대상 — 본명 행성·앵글·카이런(교점·릴리스·행운점·버텍스는 뺀다). */
const HEAVY_SKIP_TARGETS = new Set(['True Node', 'Mean Node', 'Lilith', 'PartOfFortune', 'Vertex'])
/** 이 일수보다 짧은 틈은 한 구간으로 잇는다(3주). */
export const HEAVY_GAP_DAYS = 21

/** 한 천체의 느린 구간 — 창들을 틈 HEAVY_GAP_DAYS 일 이하로 이은 것. 대상은 들어온 순. */
export interface HeavyRun {
  body: string
  startMs: number
  endMs: number
  startsIn: boolean
  open: boolean
  targets: string[]
  /** 닿는 점마다의 제 기간(들어온 순). 구간의 시작과 끝은 여러 점을 이은 것이라 한 점의 기간이 아니다. */
  parts?: ContactSpan[]
}

/** 한 점(라벨)에 닿아 있는 동안 — 같은 점의 창은 틈 HEAVY_GAP_DAYS 일 이하면 잇는다. */
export interface ContactSpan {
  label: string
  startMs: number
  endMs: number
  startsIn: boolean
  open: boolean
}

function addContact(parts: ContactSpan[], label: string, w: HardWindow): void {
  const last = [...parts].reverse().find((p) => p.label === label)
  if (last && w.enterMs <= last.endMs + HEAVY_GAP_DAYS * DAY_MS) {
    if (w.leaveMs >= last.endMs) {
      last.endMs = w.leaveMs
      last.open = w.open
    }
    return
  }
  parts.push({
    label,
    startMs: w.enterMs,
    endMs: w.leaveMs,
    startsIn: w.startsIn,
    open: w.open,
  })
}

/** 'now~2027-04-05' / '지금~2027-04-05' — 창 끝까지 열려 있으면 '2027-12-16 이후까지'. */
function spanText(
  s: Pick<ContactSpan, 'startMs' | 'endMs' | 'startsIn' | 'open'>,
  ko: boolean,
  timeZone: string,
  lastDay: string
): string {
  const from = s.startsIn ? (ko ? '지금' : 'now') : ymdInTz(s.startMs, timeZone)
  const to = s.open ? (ko ? `${lastDay} 이후까지` : `past ${lastDay}`) : ymdInTz(s.endMs, timeZone)
  return `${from}~${to}`
}

/** 창 → 천체별 구간(순수). 창은 아무 순서여도 된다. */
export function heavyRunsOf(windows: readonly HardWindow[], locale: Locale): HeavyRun[] {
  const out: HeavyRun[] = []
  for (const body of HEAVY_BODIES) {
    const ws = windows.filter((w) => w.body === body).sort((a, b) => a.enterMs - b.enterMs)
    let cur: HeavyRun | null = null
    for (const w of ws) {
      const label = skyTargetLabel(w.target, w.varies, w.aspect, locale)
      if (cur && w.enterMs <= cur.endMs + HEAVY_GAP_DAYS * DAY_MS) {
        if (w.leaveMs >= cur.endMs) {
          cur.endMs = w.leaveMs
          cur.open = w.open
        }
        if (!cur.targets.includes(label)) cur.targets.push(label)
        addContact((cur.parts ??= []), label, w)
        continue
      }
      cur = {
        body,
        startMs: w.enterMs,
        endMs: w.leaveMs,
        startsIn: w.startsIn,
        open: w.open,
        targets: [label],
        parts: [],
      }
      addContact(cur.parts!, label, w)
      out.push(cur)
    }
  }
  return out
}

/**
 * 한 구간 안에서 그 천체가 그 점(라벨)과 이루는 첫 무거운 정확 날짜 — ' 2027-01-22' 꼴(없으면 '').
 * 느린 구간 줄과 영역별 하늘 항목이 같은 규칙으로 점 뒤에 정점을 적는다.
 */
function firstPeakIn(
  peaks: readonly ExactHit[],
  run: { body: string; startMs: number; endMs: number },
  label: string,
  locale: Locale
): string {
  let best: ExactHit | null = null
  for (const h of peaks) {
    if (h.body !== run.body || !HARD_ASPECT_SET.has(String(h.aspect).toLowerCase())) continue
    if (h.instantMs < run.startMs || h.instantMs > run.endMs) continue
    if (skyTargetLabel(h.target, h.varies, h.aspect, locale) !== label) continue
    if (!best || h.instantMs < best.instantMs) best = h
  }
  return best ? ` ${best.ymd}` : ''
}

/**
 * 느린 구간 줄(순수) — 3차 블라인드(chat10 r3): 접촉 하나의 'leaves orb' 를 그 행성의 무게가 걷히는
 * 날로 읽었다(토성 긴장 목성이 2/24 에 빠지는 날 토성은 금성에 정확, 이어 카이런·해왕성·달). 천체마다
 * 본명 점과의 합·긴장·대립(3°)이 이어지는 구간을 엔진이 묶는다.
 * 4차(r5): 한 구간에 대상이 여럿이면 모델이 첫 대상의 정점(1/17·1/22)을 금성(사랑, 정점 2/24)에도
 * 붙였다 — peaks(느린 행성 정확각)를 주면 대상마다 그 구간 안의 첫 정확 날짜를 옆에 적는다.
 * 데이터의 이름은 '느린 구간 / slow runs' — '무거운'은 계산이 아니라 해석이라 줄에 적지 않는다.
 * 답이 구간 전체의 날짜를 접촉 하나의 기간으로 읽어서(contest 3), 닿는 점이 둘 이상이면 점마다 제
 * 기간을 적는다.
 *   '  Saturn(t): now~2027-04-05 (Jupiter now~2027-02-24 exact 2027-01-22, Venus 2027-01-22~2027-04-05 exact 2027-02-24)'
 */
export function formatHeavyRunLines(
  runs: readonly HeavyRun[],
  locale: Locale,
  timeZone: string,
  lastDay: string,
  peaks: readonly ExactHit[] = []
): string[] {
  if (!runs.length) return []
  const ko = locale === 'ko'
  const byBody = new Map<string, string[]>()
  const contact = (r: HeavyRun, label: string): string => {
    const peak = firstPeakIn(peaks, r, label, locale)
    const parts = (r.parts ?? []).filter((p) => p.label === label)
    if (r.targets.length < 2 || !parts.length) return `${label}${peak}`
    const own = parts.map((p) => spanText(p, ko, timeZone, lastDay)).join(ko ? ', ' : ' and ')
    return `${label} ${own}${peak ? `${ko ? ' 정확' : ' exact'}${peak}` : ''}`
  }
  for (const r of runs) {
    const items = byBody.get(r.body) ?? []
    items.push(
      `${spanText(r, ko, timeZone, lastDay)} (${r.targets.map((t) => contact(r, t)).join(', ')})`
    )
    byBody.set(r.body, items)
  }
  return [
    ko
      ? '느린 구간 (A~B = A부터 B까지; 토성·천왕성·해왕성·명왕성이 본명 행성·앵글·카이런과 결합·긴장·대립 3° 안; 3주 안의 틈은 이음):'
      : 'slow runs (A~B = from A through B; Saturn, Uranus, Neptune or Pluto conjunct, square or opposite a natal planet, angle or Chiron within 3°; gaps under 3 weeks joined):',
    ...[...byBody].map(([b, items]) => `  ${point(b, locale)}(t): ${items.join(' · ')}`),
  ]
}

/**
 * 무거운 접촉이 닿는 삶의 영역(사주 '한눈에'의 영역과 같은 이름) — 4차 블라인드(chat10 r5): 둘 다 모드
 * 답이 사주 달 판정과 하늘을 한 영역으로 묶지 못했다('사주도 같다' — 그달 사주는 사랑에 온기, 하늘은
 * 금성을 누름; 권한 11월 창 안의 토성-중천점 무게 누락; 6월 창 위의 해왕성-목성 누락). 엔진이 무거운
 * 창을 영역별로 묶어 '한눈에'의 그 영역 줄 끝에 '행성 …'로 붙인다. 점 → 영역(프롬프트의 쉬운 뜻과
 * 같다): 금성·상승점 맞은편(짝의 자리) → 연애와 인간관계, 중천점·본명 토성·목성 → 일, 달·중천점
 * 맞은편(집의 자리) → 집과 가족. 질문이 가장 많이 묻는 세 영역만(나 자신 쪽 — 태양·화성·상승점 — 은 줄이
 * 길어지기만 해 뺐다; 느린 구간 블록엔 그대로 있다). 나머지 점(수성·외행성·카이런)은 영역 없음.
 */
export type SkyArea = 'people' | 'work' | 'home'
export function skyAreaOf(target: string, aspect: string): SkyArea | null {
  const opp = String(aspect).toLowerCase() === 'opposition'
  switch (target) {
    case 'Venus':
      return 'people'
    case 'Ascendant':
    case 'ASC':
      return opp ? 'people' : null
    case 'MC':
      return opp ? 'home' : 'work'
    case 'Moon':
      return 'home'
    case 'Saturn':
    case 'Jupiter':
      return 'work'
    default:
      return null
  }
}

/**
 * 영역별 하늘 항목(순수) — 영역·천체·닿는 점마다 창을 3주 안의 틈으로 이어 'Saturn 2027-10-06~past
 * 2027-12-16 (MC)' / '토성 2027-10-06~2027-12-16 이후까지 (중천점)'. 맞은편 앵글은 쉬운 이름만('짝의
 * 자리'). 같은 행성이 두 점에 닿으면 항목도 둘이다 — 이어 붙인 기간을 답이 한 접촉의 기간으로 읽었다.
 * 스타일 C 사실 점검: 일의 하늘(토성-목성, 지금~2/24)을 말하며 토성 느린 구간 전체의 끝(4/5)과
 * 다른 줄의 정점을 끌어왔다 — peaks 를 주면 점마다 그 영역 구간 안의 첫 정확 날짜를 옆에 적어
 * ('토성 지금~2027-02-24 (목성 2027-01-22)') 그 영역의 시작·끝·정점이 한 항목에 있게 한다.
 */
export function skyByArea(
  windows: readonly HardWindow[],
  locale: Locale,
  timeZone: string,
  lastDay: string,
  peaks: readonly ExactHit[] = []
): Partial<Record<SkyArea, string[]>> {
  const ko = locale === 'ko'
  const byArea = new Map<SkyArea, Array<ContactSpan & { body: string }>>()
  const sorted = [...windows].sort((a, b) => a.enterMs - b.enterMs)
  for (const body of HEAVY_BODIES) {
    const parts = new Map<SkyArea, ContactSpan[]>()
    for (const w of sorted) {
      const area = w.body === body ? skyAreaOf(w.target, w.aspect) : null
      if (!area) continue
      const own = parts.get(area) ?? []
      addContact(own, skyTargetLabel(w.target, w.varies, w.aspect, locale), w)
      parts.set(area, own)
    }
    for (const [area, own] of parts) {
      byArea.set(area, [...(byArea.get(area) ?? []), ...own.map((p) => ({ ...p, body }))])
    }
  }
  const out: Partial<Record<SkyArea, string[]>> = {}
  for (const [area, contacts] of byArea) {
    out[area] = contacts
      .sort((a, b) => a.startMs - b.startMs)
      .map(
        (c) =>
          `${point(c.body, locale)} ${spanText(c, ko, timeZone, lastDay)} (${c.label}${firstPeakIn(peaks, c, c.label, locale)})`
      )
  }
  return out
}

/**
 * 출생시각 미상 ~달 트랜짓 창(F2, 순수) — 달은 출생일 하루 12°+ 를 움직여 정확 날짜 목록(natalTargets)
 * 에서 빠진다. 대신 느린 천체가 그 범위의 *어느 점*과 각을 이루는 동안을 창으로 적는다: 창 시작에
 * 이미 안이면 'in range now', 들어오고 나가는 날, 정오 값(다른 ~ 점과 같은 기준)과의 정확 날짜.
 * 'leaves range' 가 없으면 12개월 끝까지 범위 안이다(머리말). 판정 없음.
 *   '  Neptune(t) [square] ~Moon: in range now · noon exact 2027-04-23'
 */
export function formatMoonArcLines(hits: RangeHit[], locale: Locale, label = ''): string[] {
  if (!hits.length) return []
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const order = slowBodies()
  const first = (h: RangeHit) => (h.inAtStart ? -Infinity : (h.events[0]?.instantMs ?? Infinity))
  const rows = [...hits]
    .sort((a, b) => order.indexOf(a.body) - order.indexOf(b.body) || first(a) - first(b))
    .map((h) => {
      const parts: string[] = h.inAtStart ? [L('지금 범위 안', 'in range now')] : []
      for (const e of h.events) {
        if (e.kind === 'enter') parts.push(L(`범위 진입 ${e.ymd}`, `enters range ${e.ymd}`))
        else if (e.kind === 'leave') parts.push(L(`범위 이탈 ${e.ymd}`, `leaves range ${e.ymd}`))
        else parts.push(L(`정오 정확 ${e.ymd}`, `noon exact ${e.ymd}`) + (e.retro ? ' R' : ''))
      }
      return `  ${point(h.body, locale)}(t) ${timingLabels.aspect(h.aspect, locale)} ~${point('Moon', locale)}: ${parts.join(' · ')}`
    })
  const who = label ? `${label} ` : ''
  return [
    L(
      `${who}~달 느린 트랜짓 (12개월; 범위 안 = 출생일 ~달 범위의 어느 점과 정확한 각, 범위 이탈이 없으면 12개월 끝까지 안; 정오 정확 = 정오 값과의 정확):`,
      `${who}slow transits to ~Moon (12 months; in range = exact to some point of the birth-day ~Moon range, no "leaves range" = in range to the end; noon exact = exact to its noon value):`
    ),
    ...rows,
  ]
}

/**
 * ~달 창 원자료(F2) — 출생일의 달 범위(출생 tz 00:00→23:59)와 느린 천체의 하늘 표본(skyScan 메모 공유).
 * 날짜는 줄의 시계(rowTz). 천체력 실패면 빈 배열.
 */
export function moonArcHits(input: {
  birthDate: string
  latitude: number
  longitude: number
  birthTz: string
  rowTz: string
  today: string
}): RangeHit[] {
  const [y, m, d] = input.birthDate.split('-').map(Number)
  const range = moonRangeOverBirthDay({
    year: y,
    month: m,
    date: d,
    latitude: input.latitude,
    longitude: input.longitude,
    timeZone: input.birthTz,
  })
  if (!range) return []
  const arc = {
    startLon: range.start.longitude,
    endLon: range.end.longitude,
    noonLon: range.noon.longitude,
  }
  const from = dayStartUtcMs(input.today, input.rowTz)
  const to = dayStartUtcMs(addDaysYmd(input.today, SLOW_EXACT_DAYS), input.rowTz)
  return slowBodies().flatMap((b) => findArcWindows(b, arc, from, to, input.rowTz))
}

/** 12개월 정지 한 줄(D7, 순수) — 순간 순. */
export function formatStationsLine(stations: StationHit[], locale: Locale): string | null {
  if (!stations.length) return null
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const items = [...stations]
    .sort((a, b) => a.instantMs - b.instantMs)
    .map((s) => `${point(s.body, locale)} ${s.kind} ${s.ymd}`)
  return `${L('정지 (12개월; R/D = 역행/순행 시작)', 'stations (12 months; R/D = turns retrograde/direct)')}: ${items.join(' · ')}`
}

/** 정확각·정지 원자료(D6·D7) — 한 사람의 본명 대상, 줄의 시계 tz. 하늘 표본은 skyScan 메모 공유. */
export interface SkyExactsInput {
  chart: Chart
  extraPoints: PlanetBase[]
  timeZone: string
  today: string
  placeUnreliable: boolean
  timeUnknown: boolean
}

export function skyExactsFor(
  input: SkyExactsInput,
  opts: { fast?: boolean; slow?: boolean; stations?: boolean } = {
    fast: true,
    slow: true,
    stations: true,
  }
): { fast: ExactHit[]; slow: ExactHit[]; stations: StationHit[] } {
  const targets = natalTargets(input.chart, input.extraPoints, {
    placeUnreliable: input.placeUnreliable,
    timeUnknown: input.timeUnknown,
  })
  const tz = input.timeZone
  const from = dayStartUtcMs(input.today, tz)
  const toFast = dayStartUtcMs(addDaysYmd(input.today, FAST_EXACT_DAYS), tz)
  const toSlow = dayStartUtcMs(addDaysYmd(input.today, SLOW_EXACT_DAYS), tz)
  return {
    fast: opts.fast ? FAST_BODIES.flatMap((b) => findExacts(b, targets, from, toFast, tz)) : [],
    slow: opts.slow ? slowBodies().flatMap((b) => findExacts(b, targets, from, toSlow, tz)) : [],
    stations: opts.stations
      ? STATION_BODIES.flatMap((b) => findStations(b, from, toSlow, tz)).sort(
          (a, b) => a.instantMs - b.instantMs
        )
      : [],
  }
}

/** in-orb 줄에 이미 찍힌 정확을 뺀다(R8). */
export function dropPrintedExacts(hits: ExactHit[], printed: Set<string>): ExactHit[] {
  return hits.filter((h) => !printed.has(exactKey(h.body, h.aspect, h.target, h.ymd)))
}

export interface ZrPeriod {
  level: 1 | 2
  sign: string
  /** 시작 순간의 출생 tz 민용 날짜. */
  start: string
  peak: boolean
  loosing: boolean
  /** 다음 기간의 사인과 시작 날짜(지금 기간이 끝나는 순간의 민용 날짜). */
  next?: { sign: string; start: string }
}

/** ZR 정신점 L1·L2 한 줄(순수) — 'L2 Gemini from 2025-12-31 (peak) · next L2 Cancer from 2027-09-01'. */
export function formatZrLine(periods: ZrPeriod[], locale: Locale, _today?: string): string | null {
  if (!periods.length) return null
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const parts = periods.map((p) => {
    const tags = [
      p.peak ? L('정점', 'peak') : '',
      p.loosing ? L('순서 건너뜀', 'loosing of the bond') : '',
    ]
      .filter(Boolean)
      .join(', ')
    const sign = timingLabels.sign(p.sign, locale)
    const cur = L(`L${p.level} ${sign} ${p.start}부터`, `L${p.level} ${sign} from ${p.start}`)
    const nxt = p.next
      ? L(
          ` · 다음 L${p.level} ${timingLabels.sign(p.next.sign, locale)} ${p.next.start}부터`,
          ` · next L${p.level} ${timingLabels.sign(p.next.sign, locale)} from ${p.next.start}`
        )
      : ''
    return `${cur}${tags ? ` (${tags})` : ''}${nxt}`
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

/** ZR 기간 신호(event 없음) 중 정신점·그 층 — 시작 순 */
function zrPeriodSignals(
  signals: Awaited<ReturnType<typeof astroZRExtractor.extract>>,
  level: 1 | 2
) {
  return signals
    .filter((s) => {
      const d = s.evidence?.detail as { lot?: string; level?: number; event?: string } | undefined
      return d?.lot === 'Spirit' && d.level === level && !d.event
    })
    .sort((a, b) => Date.parse(a.active.start) - Date.parse(b.active.start))
}

async function zrPeriods(
  natal: NatalContext,
  today: string,
  cache: ReturnType<typeof createCache>,
  timeZone: string
): Promise<ZrPeriod[]> {
  // 오늘부터 3년 — L2 는 길어야 30개월이라 다음 L2 가 늘 든다. 다음 L1 은 이 3년 안에 바뀔
  // 때만 싣는다(수십 년 뒤 L1 은 토큰 대비 쓸모가 없다 — LEAN+ 예산).
  const range: CalendarRange = {
    start: `${today}T00:00:00.000Z`,
    end: `${addDaysYmd(today, 3 * 366)}T23:59:59.999Z`,
    granularity: 'day',
  }
  const signals = await astroZRExtractor.extract({ natal, range, cache })
  const out: ZrPeriod[] = []
  for (const level of [1, 2] as const) {
    const cands = zrPeriodSignals(signals, level)
    // 경계가 오늘 안에 있으면 두 기간이 범위에 걸린다 — 날짜 창(periodDaysIn)이 오늘을 품은 쪽
    // (경계 날은 새 기간 — 찍힌 날짜와 고른 기간이 어긋나지 않는다).
    const withDays = cands.map((s) => ({
      s,
      days: periodDaysIn(s.active.start, s.active.end, timeZone),
    }))
    const hitIdx = withDays.findIndex(({ days }) => days.start <= today && today <= days.end)
    const hit = hitIdx >= 0 ? withDays[hitIdx] : undefined
    if (!hit) continue
    const d = hit.s.evidence?.detail as {
      sign: string
      isPeak?: boolean
      isLoosingOfTheBond?: boolean
    }
    // 다음 기간 — 지금 기간이 끝나는 순간에 시작하는 것.
    let nextSig = withDays
      .slice(hitIdx + 1)
      .find(({ s }) => Date.parse(s.active.start) >= Date.parse(hit.s.active.end) - 1000)?.s
    if (!nextSig && level === 2) {
      const endIso = hit.s.active.end
      const more = await astroZRExtractor.extract({
        natal,
        range: {
          start: endIso,
          end: new Date(Date.parse(endIso) + 86_400_000).toISOString(),
          granularity: 'day',
        },
        cache,
      })
      nextSig = zrPeriodSignals(more, level).find(
        (s) => Date.parse(s.active.start) >= Date.parse(endIso) - 1000
      )
    }
    const nd = nextSig?.evidence?.detail as { sign?: string } | undefined
    out.push({
      level,
      sign: d.sign,
      // 기간 경계는 순간(생일 정오 UTC + 년 × 365.25일) — UTC 날짜를 자르지 않고 출생 tz 날짜로.
      start: hit.days.start,
      peak: !!d.isPeak,
      loosing: !!d.isLoosingOfTheBond,
      ...(nextSig && nd?.sign
        ? { next: { sign: nd.sign, start: localDateIn(new Date(nextSig.active.start), timeZone) } }
        : {}),
    })
  }
  return out
}

const LIFECYCLE_LABEL: Record<LifeMilestoneKind, [string, string]> = {
  jupiter_return_1: ['첫 목성 회귀', '1st Jupiter return'],
  jupiter_return_2: ['두 번째 목성 회귀', '2nd Jupiter return'],
  jupiter_return_3: ['세 번째 목성 회귀', '3rd Jupiter return'],
  jupiter_return_4: ['네 번째 목성 회귀', '4th Jupiter return'],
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
  kind: LifeMilestoneKind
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
  _today?: string
): string | null {
  if (!entries.length) return null
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const parts = entries.map((e) => {
    const [ko, en] = LIFECYCLE_LABEL[e.kind]
    const last =
      e.lastExact !== e.exact ? L(`, 마지막 통과 ${e.lastExact}`, `, last pass ${e.lastExact}`) : ''
    // 통과 창(정확각 1° 안) — 포함 끝 없이 들어오는 날과 벗어나는 순간의 날짜.
    const win = L(
      `1° 안 ${e.windowStart}부터 · ${e.windowEnd} 이탈`,
      `within 1° from ${e.windowStart} · leaves ${e.windowEnd}`
    )
    return `${L(ko, en)} ${e.exact}${last} (${win})`
  })
  return `${L('생애주기', 'life cycle')}: ${parts.join(' · ')}`
}

async function lifecycleEntries(
  input: CounselorAstroTimingInput,
  natal: NatalContext
): Promise<LifecycleEntry[]> {
  const fourth = await calculateFourthJupiterReturn(natal)
  const milestones = [...(await calculateOuterPlanetMilestones(natal)), ...(fourth ? [fourth] : [])]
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
 * 상담사 점성 타이밍 줄(A13 트랜짓 · D6/D7 정확각·정지 · A08 ZR · A21 생애주기). 부분 실패는
 * 그 줄만 빠진다(warn 로그) — 본명·다른 타이밍 줄은 그대로 나간다.
 */
// ─── 그날 하늘 한 줄(순수) ─────────────────────────────────────────────────────
const MOON_PHASE_WORD: Record<MoonPhase, { en: string; ko: string }> = {
  new_moon: { en: 'new moon', ko: '삭(새달)' },
  waxing_crescent: { en: 'waxing crescent', ko: '초승달' },
  first_quarter: { en: 'first quarter', ko: '상현달' },
  waxing_gibbous: { en: 'waxing gibbous', ko: '차오르는 달' },
  full_moon: { en: 'full moon', ko: '보름달' },
  waning_gibbous: { en: 'waning gibbous', ko: '기우는 달' },
  last_quarter: { en: 'last quarter', ko: '하현달' },
  waning_crescent: { en: 'waning crescent', ko: '그믐달' },
}
// 가장 센 접촉의 무게 — 느리고 큰 천체 > 빠른 천체, 해·달·앵글 > 개인 행성 > 사회 행성 > 나머지,
// 결합 > 대립·긴장 > 조화 > 협력, 오브가 좁을수록. 달 트랜짓은 위상 줄이 맡으므로 고르지 않는다.
const SKY_BODY_W: Record<string, number> = {
  Pluto: 5,
  Neptune: 5,
  Uranus: 5,
  Saturn: 5,
  Jupiter: 4,
  Mars: 3,
  'True Node': 2,
  'Mean Node': 2,
  Sun: 2,
  Venus: 2,
  Mercury: 2,
}
const NATAL_TARGET_W: Record<string, number> = {
  Sun: 3,
  Moon: 3,
  Ascendant: 3,
  MC: 3,
  Venus: 2,
  Mars: 2,
  Mercury: 2,
  Jupiter: 1,
  Saturn: 1,
}
const ASPECT_W: Record<string, number> = {
  conjunction: 2,
  opposition: 1.5,
  square: 1.5,
  trine: 1,
  sextile: 0.5,
}

/** 오브 안 트랜짓 줄 중 본명에 가장 센 접촉(달 트랜짓 제외) — 같은 무게면 오브가 좁은 쪽. */
export function strongestTransitRow(rows: readonly TransitRow[]): TransitRow | null {
  let best: TransitRow | null = null
  let bestScore = -Infinity
  for (const r of rows) {
    if (r.transit === 'Moon') continue
    const score =
      (SKY_BODY_W[r.transit] ?? 1) +
      (NATAL_TARGET_W[r.natal] ?? 0.5) +
      (ASPECT_W[String(r.type).toLowerCase()] ?? 0.5) -
      r.orb
    if (score > bestScore || (score === bestScore && best && r.orb < best.orb)) {
      best = r
      bestScore = score
    }
  }
  return best
}

/**
 * 위상 낱말 — 정확한 순간이 그날에 있으면 시각까지('full moon at 20:28'). 행의 날짜 기준 tz 와 시각의
 * tz 가 다르면 tz 를, 정오의 달 사인과 그 순간의 사인이 다르면 그 순간의 사인을 함께 적는다.
 */
function moonPhaseText(
  moon: MoonOnDate,
  noonSign: string,
  locale: Locale,
  zoneTag: string | undefined
): string {
  const word = MOON_PHASE_WORD[moon.phase][locale]
  if (!moon.exact) return word
  const sign = timingLabels.sign(ZODIAC_SIGNS[Math.floor(moon.exact.moonLongitude / 30)], locale)
  const zone = zoneTag ? ` (${zoneTag})` : ''
  if (locale === 'ko')
    return `${moon.exact.time}${zone} ${sign === noonSign ? '' : `${sign}자리에서 `}${word}`
  return `${word} at ${moon.exact.time}${zone}${sign === noonSign ? '' : ` in ${sign}`}`
}

/**
 * '오늘 행성' 한 줄(순수) — 정오 하늘의 달 사인·그날의 위상(moonOnDate) + 가장 센 접촉(접근/분리, 다음 정확 날짜).
 * 3° 안 접촉이 없으면 그렇다고 적는다(지어내지 않게).
 */
export function formatTodaySkyLine(a: {
  day: string
  moonLongitude: number
  /** 그날(보는 사람의 현지 날짜)의 위상 — moonOnDate. */
  moon: MoonOnDate
  /** 위상 시각의 tz — 행의 날짜 기준 tz 와 다를 때만 넘긴다. */
  moonZoneTag?: string
  rows: readonly TransitRow[]
  locale: Locale
  /**
   * 그 천체의 느린 구간 — 4차 블라인드(chat10 r5): 가장 센 접촉의 오브 이탈(해왕성-수성 2/15)을 '안개가
   * 걷히는 날'로 읽었는데, 해왕성의 느린 구간(목성, 정확 3/22·11/22)은 2027 끝까지 간다. 그 구간이
   * 이 접촉보다 길면 끝을 같은 줄에 적는다.
   */
  runs?: readonly HeavyRun[]
  timeZone?: string
  lastDay?: string
}): string {
  const ko = a.locale === 'ko'
  const norm = ((a.moonLongitude % 360) + 360) % 360
  const sign = timingLabels.sign(ZODIAC_SIGNS[Math.floor(norm / 30)], a.locale)
  const phase = moonPhaseText(a.moon, sign, a.locale, a.moonZoneTag)
  const head = ko
    ? `오늘 행성 (${a.day}): 달 ${sign}자리, ${phase}`
    : `today's planets (${a.day}): Moon in ${sign}, ${phase}`
  const top = strongestTransitRow(a.rows)
  if (!top) {
    // 달 접촉만 있으면 달뿐이라고(그 줄은 트랜짓 목록에 (오늘)로 있다) — '없음'이라 하지 않는다.
    const moonOnly = a.rows.some((r) => r.transit === 'Moon')
    const none = ko
      ? moonOnly
        ? '출생 차트에 3° 안 접촉은 달뿐'
        : '출생 차트에 3° 안 접촉 없음'
      : moonOnly
        ? 'only the Moon is within 3° of the birth chart'
        : 'no transit within 3° of the birth chart'
    return `${head} · ${none}`
  }
  const natal = `${top.natalVaries ? '~' : ''}${point(top.natal, a.locale)}`
  // 정확 날짜 전부와 오브 이탈 — 3차 블라인드(chat10 r3): 첫 정확만 적으니 '명왕성은 2월 초까지'라고
  // 했다(정확 2/5·8/19·12/13, 이탈 2028-03-31). 그 접촉의 전체 창을 한 줄에.
  const exacts = (top.events ?? []).filter((e) => e.kind === 'exact').map((e) => e.day)
  const state = ko ? (top.applying ? '접근' : '분리') : top.applying ? 'applying' : 'separating'
  const gloss = oppositeAngleGloss(top.natal, top.type, a.locale)
  const tail = [
    state,
    ...(exacts.length ? [`${ko ? '정확' : 'exact'} ${exacts.join(', ')}`] : []),
    ...(top.inOrbTo ? [ko ? `${top.inOrbTo} 오브 이탈` : `leaves orb ${top.inOrbTo}`] : []),
    ...(gloss ? [ko ? `${gloss} 위` : `on the ${gloss}`] : []),
  ].join(', ')
  const contact = `${point(top.transit, a.locale)}(t) ${timingLabels.aspect(top.type, a.locale)} ${natal} ${top.orb.toFixed(1)}° ${tail}`
  // 그 천체의 느린 구간이 이 접촉의 오브 이탈보다 3주 넘게 길면 그 끝(창 끝까지 열려 있으면 '이후까지').
  // 접촉 자체가 창 끝까지 오브 안이면(이탈 날짜 없음) 구간이 더 길 수 없으니 적지 않는다.
  let runNote = ''
  const run =
    a.runs && a.timeZone && a.lastDay && HARD_ASPECT_SET.has(String(top.type).toLowerCase())
      ? a.runs.find((r) => r.body === top.transit && r.startsIn)
      : undefined
  if (run && a.timeZone && a.lastDay && top.inOrbTo) {
    const leaveMs = dayStartUtcMs(top.inOrbTo, a.timeZone)
    const runEndMs = run.open ? dayStartUtcMs(a.lastDay, a.timeZone) : run.endMs
    if (runEndMs - leaveMs > HEAVY_GAP_DAYS * DAY_MS) {
      const end = ymdInTz(run.endMs, a.timeZone)
      const body = point(top.transit, a.locale)
      // 구간의 끝까지 가는 점만 — 먼저 끝나는 점의 이름을 그 끝과 붙이지 않는다.
      const last = (run.parts ?? []).filter((p) => p.endMs === run.endMs).map((p) => p.label)
      const who = (last.length ? last : run.targets).join(', ')
      runNote = ko
        ? ` · ${body}의 느린 구간(${who})은 ${run.open ? `${a.lastDay} 이후까지` : `${end}까지`} 이어짐`
        : ` · ${body}'s slow run (${who}) lasts ${run.open ? `past ${a.lastDay}` : `through ${end}`}`
    }
  }
  return ko
    ? `${head} · 출생 차트에 가장 센 접촉: ${contact}${runNote}`
    : `${head} · strongest contact to the birth chart: ${contact}${runNote}`
}

export async function buildCounselorAstroTiming(
  input: CounselorAstroTimingInput
): Promise<CounselorAstroTiming> {
  const empty: CounselorAstroTiming = {
    today: null,
    transits: [],
    dayTransits: [],
    fastExacts: [],
    slowExacts: [],
    heavyRuns: [],
    skyAreas: {},
    moonArc: [],
    stations: null,
    zr: null,
    lifecycle: null,
  }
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
  const out: CounselorAstroTiming = { ...empty }
  const timeUnknown = !!input.birthTimeUnknown
  const extraPoints = natal.astro.extraPoints ?? []

  let rows: TransitRow[] = []
  try {
    rows = await transitRowsFor(
      {
        chart: natal.astro.chart,
        extraPoints,
        latitude: natal.astro.location.latitude,
        longitude: natal.astro.location.longitude,
        timeZone: input.timeZone,
        today: input.today,
        placeUnreliable: input.placeUnreliable,
        timeUnknown,
      },
      { cache }
    )
    const slow = new Set<string>(slowBodies())
    const rowsOf = (wanted: boolean) =>
      formatTransitRows(
        rows.filter((r) => slow.has(r.transit) === wanted),
        input.locale,
        input.today,
        input.viewerToday
      )
    out.transits = rowsOf(true)
    out.dayTransits = rowsOf(false)
  } catch (err) {
    logger.warn('[counselorTiming] transit rows failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  // 정확각 목록·정지(D6·D7) — 같은 본명 대상, in-orb 줄에 이미 찍힌 정확은 뺀다(R8). 느린 정확각
  // 전부(in-orb 줄의 것까지)는 느린 구간의 대상별 정점에 쓴다.
  let slowHits: ExactHit[] = []
  try {
    const sky = skyExactsFor({
      chart: natal.astro.chart,
      extraPoints,
      timeZone: input.timeZone,
      today: input.today,
      placeUnreliable: input.placeUnreliable,
      timeUnknown,
    })
    slowHits = sky.slow
    const printed = printedExactKeys(rows, input.today)
    out.fastExacts = formatFastExactLines(
      dropPrintedExacts(sky.fast, printed),
      input.locale,
      input.today
    )
    out.slowExacts = formatSlowExactLines(
      dropPrintedExacts(sky.slow, printed),
      input.locale,
      input.today
    )
    out.stations = formatStationsLine(sky.stations, input.locale)
  } catch (err) {
    logger.warn('[counselorTiming] exact/station lists failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  // 느린 구간 — 토성~명왕성 × 본명 행성·앵글·카이런의 합·긴장·대립 3° 창을 천체별로 잇는다.
  const lastDay = addDaysYmd(input.today, SLOW_EXACT_DAYS - 1)
  let heavy: HeavyRun[] = []
  try {
    const targets = natalTargets(natal.astro.chart, extraPoints, {
      placeUnreliable: input.placeUnreliable,
      timeUnknown,
    }).filter((t) => !HEAVY_SKIP_TARGETS.has(t.name))
    const from = dayStartUtcMs(input.today, input.timeZone)
    const to = dayStartUtcMs(addDaysYmd(input.today, SLOW_EXACT_DAYS), input.timeZone)
    const windows = HEAVY_BODIES.flatMap((b) =>
      findHardWindows(b, targets, from, to, TRANSIT_ORB_MAX)
    )
    heavy = heavyRunsOf(windows, input.locale)
    out.heavyRuns = formatHeavyRunLines(heavy, input.locale, input.timeZone, lastDay, slowHits)
    out.skyAreas = skyByArea(windows, input.locale, input.timeZone, lastDay, slowHits)
  } catch (err) {
    logger.warn('[counselorTiming] heavy runs failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  // 그날 하늘 — 보는 사람의 오늘(없으면 today) 정오 하늘. '오늘 행성'은 묻는 사람의 오늘이어야 한다
  // (H4: 모든 '오늘' 표지는 보는 사람 날짜). 같은 날이면 트랜짓 줄과 같은 캐시 키라 다시 계산하지 않는다.
  const skyDay = input.viewerToday ?? input.today
  try {
    const sky = await getCachedTransitChart({
      iso: `${skyDay}T12:00:00`,
      latitude: natal.astro.location.latitude,
      longitude: natal.astro.location.longitude,
      timeZone: input.timeZone,
      inMemoryCache: cache,
    })
    const moon = sky.planets.find((p) => p.name === 'Moon')
    if (moon) {
      const moonZone = input.viewerTimeZone ?? input.timeZone
      out.today = formatTodaySkyLine({
        day: skyDay,
        moonLongitude: moon.longitude,
        moon: moonOnDate(skyDay, moonZone),
        moonZoneTag: moonZone === input.timeZone ? undefined : moonZone,
        rows,
        locale: input.locale,
        runs: heavy,
        timeZone: input.timeZone,
        lastDay,
      })
    }
  } catch (err) {
    logger.warn('[counselorTiming] today sky line failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  // 출생시각 미상 — ~달은 정확각 목록에서 빠지므로 범위 창으로 싣는다(F2). 출생 tz 하루 범위.
  if (timeUnknown) {
    try {
      out.moonArc = formatMoonArcLines(
        moonArcHits({
          birthDate: input.birthDate,
          latitude: input.latitude,
          longitude: input.longitude,
          birthTz: input.timeZone,
          rowTz: input.timeZone,
          today: input.today,
        }),
        input.locale
      )
    } catch (err) {
      logger.warn('[counselorTiming] ~Moon range windows failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // ZR 은 정신점(ASC 기반 lot, 낮/밤 공식)에서 시작 — 시각·장소·섹트를 다 알 때만.
  if (!input.birthTimeUnknown && !input.placeUnreliable && natal.astro.sect != null) {
    try {
      out.zr = formatZrLine(
        await zrPeriods(natal, input.today, cache, input.timeZone),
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
