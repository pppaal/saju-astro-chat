/**
 * 운명상담사 점성 타이밍 줄 — 엔진의 날짜 달린 사실만 싣는다(판정 없음).
 *
 * 판정(좋다/나쁘다·점수·교차 판단)은 상담 LLM 이 한다. 여기서는 캘린더와 *같은 엔진 출력*을
 * 사주 줄과 같은 날짜 축(보는 사람의 날짜 · 출생 tz)에 맞춰 읽기 쉽게 적을 뿐이다:
 *  - A13 트랜짓: 오늘(출생 tz 정오) 오브 ≤3° 인 트랜짓 — 접근/분리, 오늘 이후 첫 정지(역행·순행
 *    전환)와 그 뒤의 접근/분리, 가장 가까운 날(오늘 이후일 때만), 오브 안에 머무는 마지막 날.
 *    창은 캘린더 astro-transit 추출기의 그 run(정오 표본, 범위 밖까지 이은 실제 진입·이탈)이다.
 *    가장 가까운 날은 그 run 의 peak 가 오늘 이후면 peak, 아니면(역행으로 여러 번 지나는 run 에서
 *    이미 지난 통과가 더 가까웠던 경우) run 의 남은 구간 [오늘, 끝] 의 가장 가까운 정오 —
 *    추출기와 같은 분기 한정 탐색(minOverRun)이다. 달은 하루 ~13° 라 한 줄만 '(오늘)' 로 싣는다.
 *  - A08 ZR(정신점): L1·L2 기간과 정점/결 풀림 표지 — 캘린더 astro-zr 추출기 그대로
 *    (getActiveZRSub 의 정수 나이 경로는 L2 를 잘못 고르므로 쓰지 않는다).
 *  - A21 생애주기: calculateOuterPlanetMilestones 의 실측 마디 중 통과 창이 오늘~24개월과 겹치는 것.
 *
 * 마스킹: 출생시각 미상 → 달 줄(트랜짓 달·본명 달 대상)·진행 달 회귀·ZR 없음. 출생시각 또는
 * 출생지 미상(placeUnreliable) → 앵글·앵글 파생점(ASC·MC·행운점·버텍스) 대상 줄과 ZR 없음.
 * 결정론: '지금'은 넘겨받은 today / dayAnchor 뿐 — 계산 안에서 시계를 읽지 않는다.
 */

import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { createCache } from '@/lib/calendar-engine/cache'
import { getCachedTransitChart } from '@/lib/calendar-engine/ephe-cache'
import astroTransitExtractor from '@/lib/calendar-engine/extractors/astro-transit'
import astroZRExtractor from '@/lib/calendar-engine/extractors/astro-zr'
import {
  maxDailyAccel,
  maxDailyMotion,
  minOverRun,
  noonPlanetPosition,
  type RunSample,
} from '@/lib/calendar-engine/extractors/shared/noonRuns'
import { calculateOuterPlanetMilestones } from '@/lib/calendar-engine/lifecycle/outerMilestones'
import type { AstroLifecycleEventKind } from '@/lib/calendar-engine/lifecycle/astroLifecycle'
import { addDays } from '@/lib/calendar-engine/periodPillars'
import type { ActiveSignal, CalendarRange } from '@/lib/calendar-engine/types'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import { determineApplying, findTransitAspects } from '@/lib/astrology/foundation/transit'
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
import { logger } from '@/lib/logger'

type Locale = 'ko' | 'en'

const MAJOR: AspectType[] = ['conjunction', 'sextile', 'square', 'trine', 'opposition']
/** 싣는 트랜짓 오브 상한(°)·줄 수 — 예전 slim 과 같은 값. */
const TRANSIT_ORB_MAX = 3.0
const TRANSIT_TOP = 10
/** 정지 탐색 상한(일) — 창 끝이 더 멀어도 여기까지만 본다(외행성 정지는 반년마다 온다). */
const STATION_SCAN_MAX_DAYS = 400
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

/** 한 트랜짓 줄의 원자료 — 포매팅과 분리해 순수 함수로 검증한다. */
export interface TransitRow {
  transit: string
  natal: string
  type: AspectType
  orb: number
  applying: boolean
  /** 오늘 이후 첫 정지(속도 부호가 바뀐 첫 정오 날짜)와 그 뒤의 접근 여부. */
  station?: { day: string; applyingAfter: boolean }
  /** 오늘 이후 가장 가까운 정오 날짜 — run 의 peak, 또는 peak 가 지났으면 남은 구간의 최소. */
  closest?: string
  /** 오브 안에 머무는 마지막 정오 날짜(캘린더 run 끝). */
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
 */
export function formatTransitRows(rows: TransitRow[], locale: Locale, today: string): string[] {
  if (!rows.length) return []
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const out = [L('트랜짓 (오브≤3°):', 'transits (orb≤3°):')]
  for (const r of rows) {
    const head = `  ${point(r.transit, locale)}(t) ${timingLabels.aspect(r.type, locale)} ${point(r.natal, locale)} ${r.orb.toFixed(1)}°`
    if (r.transit === 'Moon') {
      out.push(`${head} ${L('(오늘)', '(today)')}`)
      continue
    }
    const parts: string[] = []
    let status = r.applying ? L('접근', 'applying') : L('분리', 'separating')
    if (r.station) {
      const d = dayLabel(r.station.day, today)
      status += r.station.applyingAfter
        ? L(`, ${d} 정지 후 다시 접근`, `, applying after station ${d}`)
        : L(`, ${d} 정지 후 분리`, `, separating after station ${d}`)
    }
    parts.push(status)
    if (r.closest)
      parts.push(
        L(`가장 가까움 ${dayLabel(r.closest, today)}`, `closest ${dayLabel(r.closest, today)}`)
      )
    if (r.inOrbTo)
      parts.push(
        L(`${dayLabel(r.inOrbTo, today)}까지 오브 내`, `in orb to ${dayLabel(r.inOrbTo, today)}`)
      )
    out.push(`${head} ${parts.join(' · ')}`)
  }
  return out
}

const signalKey = (s: ActiveSignal) => {
  const ev = s.evidence as { planets?: string[]; aspectType?: string }
  return `${ev.planets?.[0]}|${ev.planets?.[1]}|${ev.aspectType}`
}

/** 오늘 이후 첫 정지 — 정오 속도 부호가 오늘과 달라진 첫 날짜(창 끝·탐색 상한 안). */
function nextStation(
  planet: string,
  speedToday: number | undefined,
  today: string,
  lastDay: string,
  timeZone: string
): { day: string; longitude: number; speed: number } | null {
  if (NO_STATION.has(planet) || !speedToday) return null
  let day = today
  for (let i = 0; i < STATION_SCAN_MAX_DAYS; i++) {
    day = addDays(day, 1)
    if (day > lastDay) return null
    const pos = noonPlanetPosition(planet, day, timeZone)
    if (!pos || typeof pos.speed !== 'number') return null
    if (pos.speed !== 0 && Math.sign(pos.speed) !== Math.sign(speedToday))
      return { day, longitude: pos.longitude, speed: pos.speed }
  }
  return null
}

/**
 * run 의 남은 구간 [오늘, 끝] 에서 가장 가까운 정오 — 오늘보다 뒤일 때만(동점은 이른 날).
 * 캘린더 peak 는 run 전체의 최소라, 역행으로 세 번 지나는 run 에서 첫 통과가 더 가까웠으면
 * 다가오는 통과 날짜가 빠진다(예: 토성 □ 본명 천왕성 — 12-11 정지 후 2027-01 에 다시 정확).
 */
function nextClosestDay(
  planet: string,
  natalLon: number,
  angle: number,
  today: string,
  end: string,
  timeZone: string
): string | null {
  if (end <= today) return null
  const orbOfLon = (lon: number) => Math.abs(angleDiff(lon, natalLon) - angle)
  const sampleOn = (day: string): RunSample | null => {
    const pos = noonPlanetPosition(planet, day, timeZone)
    return pos ? { day, value: orbOfLon(pos.longitude), lon: pos.longitude } : null
  }
  const first = sampleOn(today)
  const last = sampleOn(end)
  if (!first || !last) return null
  const best = minOverRun(
    [first, last],
    { vmax: maxDailyMotion(planet), acc: maxDailyAccel(planet), orbOfLon },
    sampleOn
  )
  return best.day > today ? best.day : null
}

async function transitRows(
  input: CounselorAstroTimingInput,
  natal: NatalContext,
  range: CalendarRange,
  cache: ReturnType<typeof createCache>
): Promise<TransitRow[]> {
  const { today, timeZone } = input
  const timeUnknown = !!input.birthTimeUnknown
  // 오늘 정오 하늘 — 추출기와 같은 캐시 키라 한 번만 계산된다(캘린더 셀과 같은 순간).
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
  // 추출기와 같은 판정(기본 오브 배율) — ≤3° 인 줄은 모두 추출기 한도(최소 3.6°) 안이라
  // 같은 키의 run 이 반드시 있다.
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
  if (!picked.length) return []

  let signals: ActiveSignal[] = []
  try {
    signals = await astroTransitExtractor.extract({ natal, range, cache })
  } catch (err) {
    logger.warn('[counselorTiming] transit windows unavailable — rows without windows', {
      err: err instanceof Error ? err.message : String(err),
    })
  }
  const runByKey = new Map<string, ActiveSignal>()
  for (const s of signals) {
    const start = s.active.start.slice(0, 10)
    const end = s.active.end.slice(0, 10)
    if (start <= today && today <= end) runByKey.set(signalKey(s), s)
  }

  return picked.map((a) => {
    const row: TransitRow = {
      transit: a.transitPlanet,
      natal: a.natalPoint,
      type: a.type as AspectType,
      orb: a.orb,
      applying: a.isApplying,
    }
    if (a.transitPlanet === 'Moon') return row
    const run = runByKey.get(`${a.transitPlanet}|${a.natalPoint}|${a.type}`)
    if (!run) return row
    const peak = run.active.peak.slice(0, 10)
    const end = run.active.end.slice(0, 10)
    const angle = ASPECT_ANGLES[a.type as AspectType]
    const closest =
      peak >= today
        ? peak
        : nextClosestDay(a.transitPlanet, a.to.longitude, angle, today, end, timeZone)
    if (closest) row.closest = closest
    row.inOrbTo = end
    const speed = sky.planets.find((p) => p.name === a.transitPlanet)?.speed
    const st = nextStation(a.transitPlanet, speed, today, end, timeZone)
    if (st) {
      row.station = {
        day: st.day,
        applyingAfter: determineApplying(st.longitude, a.to.longitude, st.speed, angle),
      }
    }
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

async function zrPeriods(
  natal: NatalContext,
  range: CalendarRange,
  cache: ReturnType<typeof createCache>,
  anchorMs: number
): Promise<ZrPeriod[]> {
  const signals = await astroZRExtractor.extract({ natal, range, cache })
  const out: ZrPeriod[] = []
  for (const level of [1, 2] as const) {
    // 기간 신호(event 없음)만 — 정점·결 풀림은 같은 창의 표지로 접는다.
    const cands = signals.filter((s) => {
      const d = s.evidence?.detail as { lot?: string; level?: number; event?: string } | undefined
      return d?.lot === 'Spirit' && d.level === level && !d.event
    })
    // 경계가 오늘 안에 있으면 두 기간이 범위에 걸린다 — 기준 순간(출생 tz 정오)을 품은 쪽.
    const sig =
      cands.find(
        (s) => Date.parse(s.active.start) <= anchorMs && anchorMs < Date.parse(s.active.end)
      ) ?? cands[cands.length - 1]
    if (!sig) continue
    const d = sig.evidence?.detail as {
      sign: string
      isPeak?: boolean
      isLoosingOfTheBond?: boolean
    }
    out.push({
      level,
      sign: d.sign,
      start: sig.active.start.slice(0, 10),
      end: sig.active.end.slice(0, 10),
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
      await transitRows(input, natal, range, cache),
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
        await zrPeriods(natal, range, cache, input.dayAnchor.getTime()),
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
