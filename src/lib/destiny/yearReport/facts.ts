/**
 * 신년 리포트(2027 丁未) 재료 준비실 — 결정론적 사실만 모은다(판정 0, 문장 0).
 *
 * 운명상담사(counselorContext · counselorTiming)와 같은 엔진·같은 마스크 규칙으로, 리포트 한 편에
 * 필요한 '그 해' 사실을 한 번에 계산한다:
 *  - 본명 네 기둥·일간·오행·용신(시간 미상이면 시주 없음 — 삼주 분석, 출생일 안 기둥 변화 표지)
 *  - 대상 사주년 세운(丁未)과 그 해를 여는 입춘 순간·다음 입춘 순간(보는 사람 tz 날짜·시각)
 *  - 세운 × 본명 관계(표 조회 — detectLuckRelationsAll), 그 해의 대운(새 대운이 열리면 그 날짜)
 *  - 그 사주년의 12 월주(節 순간의 tz 날짜가 시작일) × 본명 관계
 *  - 느린 행성(목성~명왕성·교점) × 본명 점: 3° 오브 진입·정확(역행 표지)·이탈, 정지, 사인 진입
 *  - 창 안의 일·월식과 본명 접촉(≤3°), 그 해의 솔라 리턴 순간
 *
 * 마스크(상담사와 같다): 출생시각 미상 → 시주·ASC·MC·하우스·솔라 리턴 없음, 본명 달은 출생일
 * 범위(~)로만, 하루 ≥0.5° 움직이는 본명 점은 '~'. 출생지 미상 → 앵글·하우스 없음.
 *
 * 결정론: '지금'은 주입된 now 하나뿐(기본값만 new Date()) — 계산 안에서 시계를 읽지 않는다.
 * 날짜는 전부 datesTz(보는 사람 tz, 없으면 출생 tz)의 민용 날짜 'YYYY-MM-DD'.
 */
import { collectSajuFacts, type SajuFacts } from '@/lib/destiny/sajuFacts'
import { collectAstroFacts } from '@/lib/destiny/astroFacts'
import { resolveUserTz } from '@/lib/destiny/counselorRequest'
import { addDaysYmd, civilBirthdayIn, dayStartUtcMs, ymdInTz } from '@/lib/destiny/fullDate'
import { moonRangeOverBirthDay, type MoonDayRange } from '@/lib/destiny/natalMoonRange'
import type { NatalSignChange } from '@/lib/destiny/natalSignChange'
import {
  natalPillarStability,
  type DaeunStartAlt,
  type PillarAlt,
} from '@/lib/destiny/natalStability'
import {
  bodyAt,
  findArcWindows,
  findStations,
  isNode,
  jdToMs,
  msToJd,
  natalTargets,
  skySeries,
  slowBodies,
  STATION_BODIES,
  type NatalArc,
  type RangeHit,
} from '@/lib/destiny/skyScan'
import { eclipseContacts, eclipseHouseOf, eclipseKindOf } from '@/lib/destiny/eclipseRows'
import {
  detectLuckRelationsAll,
  type LuckRelation,
  type NatalStemBranchPillars,
} from '@/lib/saju/currentUnse'
import {
  daeunWindows,
  monthWindows,
  pillarsForLocalDateString,
  yearWindows,
} from '@/lib/calendar-engine/periodPillars'
import { JIJANGGAN } from '@/lib/saju/constants'
import { resolveBirthTimeAnchor, astroAnchorTime } from '@/lib/saju/birthTimeAnchor'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { getDateComponentsInTimezone } from '@/lib/datetime'
import { currentManAge } from '@/lib/datetime/currentAge'
import { normalizeGender } from '@/lib/utils/gender'
import { getEclipsesBetween } from '@/lib/astrology/foundation/eclipses'
import { calculateSolarReturn } from '@/lib/astrology/foundation/returns'
import { calculateProfection } from '@/lib/astrology/foundation/profections'
import { formatLongitude, ZODIAC_SIGNS } from '@/lib/astrology/foundation/utils'
import type { AspectType, Chart } from '@/lib/astrology/foundation/types'
import { logger } from '@/lib/logger'
import { YEAR_REPORT_TARGET_YEAR } from './config'

const DAY_MS = 86_400_000
/** 트랜짓 오브 창(°) — 상담사 트랜짓 줄과 같은 3°. */
export const YEAR_TRANSIT_ORB = 3
/** 한 하늘 표본 열(skySeries)이 덮는 길이보다 짧게 창을 자른다(일). */
const SKY_CHUNK_DAYS = 200
/** 리포트가 보는 본명 점 — 개인 행성 + 사회 행성 + 앵글(세대 행성·추가점은 소음이라 뺀다). */
export const YEAR_NATAL_POINTS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Ascendant',
  'MC',
] as const

export interface YearReportInput {
  birthDate: string
  /** 'HH:MM'. 비었거나 birthTimeUnknown 이면 정오 앵커(시간 미상). */
  birthTime?: string | null
  birthTimeUnknown?: boolean
  /** male · female · other · prefer_not (그 밖·미입력 = other). */
  gender?: string | null
  latitude?: number
  longitude?: number
  /** 출생 IANA tz. */
  timezone?: string
  birthCityUnknown?: boolean
  /** 보는 사람 IANA tz — 리포트의 모든 날짜. 없으면 출생 tz. */
  userTimezone?: string
}

export interface YearReportOptions {
  /** 대상 사주년(입춘 기준). 기본 YEAR_REPORT_TARGET_YEAR(2027). */
  targetYear?: number
  /** 주입된 '지금' — asOf 줄과 엔진의 now. */
  now?: Date
  /** 점성 섹션 계산(무거운 천체력). 기본 true. */
  astro?: boolean
}

/** 한 순간 — UTC ISO 와 datesTz 의 민용 날짜·시각. */
export interface YearInstant {
  utc: string
  date: string
  time: string
}

export interface YearPillarRef {
  stem: string
  branch: string
}

export interface YearReportFacts {
  targetYear: number
  /** now 의 datesTz 날짜. */
  asOf: string
  /** asOf 날에 걸린 세운·월운(그 날이 끝날 때). */
  asOfPillars: { year: YearPillarRef & { sajuYear: number }; month: YearPillarRef }
  datesTz: string
  meta: {
    birthDate: string
    /** 시간 미상이면 null. */
    birthTime: string | null
    timeUnknown: boolean
    cityUnknown: boolean
    gender: 'male' | 'female' | 'other'
    /** 대운 방향·시작 나이를 정한 성별 규약 — other 는 상담사와 같이 male 규약. */
    luckConvention: 'male' | 'female'
    birthTz: string
    /** 출생 좌표(소수 2자리) — 출생지 미상이면 null. */
    location: { latitude: number; longitude: number } | null
  }
  age: { onJan1: number; turns: number; birthday: string }
  saju: {
    dayMaster: {
      stem: string
      element: string | null
      yinYang: '음' | '양' | null
      strength: SajuFacts['strength']
      strength5: SajuFacts['strengthLevel5']
      rooted: boolean
    }
    elements: SajuFacts['fiveElements']
    yongsin: {
      primary: string
      secondary: string | null
      foe: string | null
      rival: string | null
      type: string | null
    } | null
    pillars: Array<{
      key: 'year' | 'month' | 'day' | 'time'
      stem: string
      branch: string
      stemTenGod: string | null
      branchTenGod: string | null
      /** 시간 미상이고 출생일 안에서 이 기둥이 바뀌면 — 다른 값과 바뀌는 시각. */
      alt: PillarAlt | null
    }>
    /** 일주 공망 두 지지. */
    voidPair: string[]
    /** 시간 미상이고 대운 시작 나이가 출생일 안에서 바뀌면. */
    daeunStartAlt: DaeunStartAlt | null
  }
  year: {
    sajuYear: number
    stem: string
    branch: string
    /** 지지 지장간(여기·중기·정기 순). */
    hiddenStems: string[]
    /** 이 사주년을 여는 입춘. */
    start: YearInstant
    /** 다음 사주년을 여는 입춘(이 해의 끝). */
    end: YearInstant
    next: YearPillarRef
    /** 1월 1일에 걸려 있던 앞 사주년(입춘 전까지). */
    previous: YearPillarRef & { startDate: string }
    /** 대상 연도의 음력 설(한국 음력 1월 1일) 양력 날짜. 표 밖이면 null. */
    lunarNewYear: string | null
    /**
     * 미국 달력 대부분이 적는 음력설(중국 음력 — UTC+8 기준 삭) 날짜. 한국 설날과 하루 다를 수
     * 있다(2027: 중국·미국 2월 6일, 한국 2월 7일). 표 밖이면 null.
     */
    lunarNewYearUs: string | null
    relations: LuckRelation[]
  }
  luck: YearLuckFacts
  /**
   * 성별 기타/미입력 — 대운은 이분법 성별 규약에 따라 방향(순행/역행)이 갈리고, 기둥 자체가
   * 달라진다. luck 은 앱 기본(male) 규약, luckAlt 는 다른 규약(female)으로 같은 창을 계산한 것.
   * male/female 이면 null.
   */
  luckAlt: (YearLuckFacts & { convention: 'female'; startAlt: DaeunStartAlt | null }) | null
  months: Array<
    YearPillarRef & {
      /** 1 = 寅월(입춘) … 12 = 丑월(소한). */
      n: number
      termIndex: number
      opensAt: YearInstant
      startDate: string
      lastDay: string
      relations: LuckRelation[]
    }
  >
  /** 점성 — 끄거나(opts.astro=false) 천체력이 실패하면 null(degraded 로 구분). */
  astro: YearAstroFacts | null
  /** 점성을 요청했는데 계산이 실패함. */
  degraded: boolean
}

/** 한 성별 규약으로 계산한 그 해의 대운 사실. */
export interface YearLuckFacts {
  list: Array<{ age: number; stem: string; branch: string }>
  /** 1월 1일 ~ 다음 입춘 전날과 겹치는 대운 창(시간 순). */
  inForce: Array<
    YearPillarRef & {
      startAge: number
      startDate: string
      endDate: string
      relations: LuckRelation[]
    }
  >
  /** 그 창 안에서 새 대운이 열리면 그 칸. */
  startsInYear: (YearPillarRef & { startAge: number; startDate: string }) | null
  /** 창 안에서 새 대운이 열리지 않으면 — 지금 대운 다음 칸(시작 날짜). */
  nextAfter: (YearPillarRef & { startAge: number; startDate: string }) | null
  /** 첫 대운 전이면 — 시작 나이와 그 날짜. */
  preDaeun: { startsAtAge: number; firstStartDate: string | null } | null
}

export interface YearTransitEvent {
  kind: 'enter' | 'exact' | 'leave'
  date: string
  /** 정확 순간에 역행 중(교점은 늘 false). */
  retro?: boolean
}

export interface YearTransit {
  body: string
  aspect: AspectType
  /** 본명 점 엔진 이름(Ascendant · MC …). */
  target: string
  /** 출생시각 미상 + 하루 ≥0.5° — 날짜는 정오 값 기준 근사. */
  varies: boolean
  /** 창 첫날 이미 오브 안. */
  inOrbAtStart: boolean
  events: YearTransitEvent[]
}

export interface YearAstroFacts {
  placeUnreliable: boolean
  natal: {
    points: Array<{
      name: string
      sign: string
      degree: number
      house: number | null
      retrograde: boolean
      varies: boolean
      /** 출생시각 미상이고 출생일에 사인을 넘은 행성만 — sign(정오) 대신 두 사인과 넘은 현지 시각. */
      signs?: NatalSignChange
    }>
    /** 출생시각 미상 — 출생일 00:00–23:59 달 범위. */
    moonRange: MoonDayRange | null
  }
  /** 하늘 창 [from, toExclusive) — 1월 1일 ~ 다음 입춘 날짜 포함. */
  window: { from: string; toExclusive: string }
  transits: YearTransit[]
  /** 출생시각 미상 — 느린 천체 × 출생일 달 범위(어느 점과 정확한 각인 동안). */
  moonArc: YearTransit[]
  stations: Array<{ body: string; kind: 'R' | 'D'; date: string }>
  ingresses: Array<{ body: string; sign: string; date: string; retro: boolean }>
  eclipses: Array<{
    type: 'solar' | 'lunar'
    kind: string
    date: string
    sign: string
    degree: number
    house: number | null
    /** 홀사인 하우스(ASC 사인 = 1) — 해마다 쓰는 기법(프로펙션 등)과 같은 하우스. 앵글이 없으면 null. */
    wsHouse: number | null
    contacts: Array<{ point: string; aspect: string; orb: number; varies: boolean }>
  }>
  /** 그 해 솔라 리턴 순간 — 출생시각 미상이면 null(순간이 출생시각에 달렸다). */
  solarReturn: YearInstant | null
  /**
   * 연간 프로펙션(홀사인) — 생일마다 한 칸. 창을 생일로 나눈 구간(from·to 포함). 출생시각이나
   * 출생지를 모르면 null(ASC 사인이 없다).
   */
  profection: Array<{
    from: string
    to: string
    age: number
    house: number
    sign: string
    lord: string
  }> | null
  /**
   * 목성·토성의 홀사인 하우스 구간 — 창 첫날의 사인과 사인 진입으로 나눈다(from·to 포함).
   * 출생시각이나 출생지를 모르면 null.
   */
  slowHouses: Array<{
    body: 'Jupiter' | 'Saturn'
    from: string
    to: string
    sign: string
    house: number
  }> | null
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 순간 → datesTz 의 날짜·시각. */
export function instantIn(utcMs: number, timeZone: string): YearInstant {
  const at = new Date(utcMs)
  const p = getDateComponentsInTimezone(at, timeZone)
  return {
    utc: at.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    date: `${p.year}-${pad2(p.month)}-${pad2(p.day)}`,
    time: `${pad2(p.hour)}:${pad2(p.minute)}`,
  }
}

/** 창 [from, toExclusive) 를 생일(민용 날짜)로 나눈 나이 구간 — 날짜는 포함 범위. */
export function ageSegments(
  birth: { y: number; m: number; d: number },
  targetYear: number,
  from: string,
  toExclusive: string
): Array<{ from: string; to: string; age: number }> {
  const last = addDaysYmd(toExclusive, -1)
  const cuts = [
    civilBirthdayIn(targetYear, birth.m, birth.d),
    civilBirthdayIn(targetYear + 1, birth.m, birth.d),
  ]
  const ageOn = (d: string) => targetYear - birth.y - 1 + cuts.filter((c) => d >= c).length
  const starts = [from, ...cuts.filter((c) => c > from && c <= last)]
  return starts.map((s, i) => ({
    from: s,
    to: i + 1 < starts.length ? addDaysYmd(starts[i + 1], -1) : last,
    age: ageOn(s),
  }))
}

const signIndex = (sign: string) => ZODIAC_SIGNS.indexOf(sign as (typeof ZODIAC_SIGNS)[number])
/** 홀사인 하우스 — ASC 사인 인덱스 기준. */
const wholeSignHouse = (signIdx: number, ascIdx: number) => ((signIdx - ascIdx + 12) % 12) + 1

function relationsOf(
  natal: NatalStemBranchPillars,
  p: YearPillarRef,
  includeHour: boolean,
  voidBranches: string[]
): LuckRelation[] {
  return detectLuckRelationsAll(natal, p.stem, p.branch, { includeHour, voidBranches })
}

/** [from, to) 를 SKY_CHUNK_DAYS 이하 조각으로. */
function chunks(fromMs: number, toMs: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let a = fromMs; a < toMs; a += SKY_CHUNK_DAYS * DAY_MS)
    out.push([a, Math.min(toMs, a + SKY_CHUNK_DAYS * DAY_MS)])
  return out
}

/** 조각별 findArcWindows 를 (천체·각)별로 잇는다 — 첫 조각의 inAtStart, 사건은 시간 순으로. */
function arcWindowsAcross(
  body: string,
  arc: NatalArc,
  parts: Array<[number, number]>,
  timeZone: string
): RangeHit[] {
  const merged = new Map<string, RangeHit>()
  parts.forEach(([a, b], i) => {
    for (const h of findArcWindows(body, arc, a, b, timeZone)) {
      const prev = merged.get(h.aspect)
      if (prev) prev.events.push(...h.events)
      else merged.set(h.aspect, { ...h, inAtStart: i === 0 ? h.inAtStart : false })
    }
  })
  return [...merged.values()].map((h) => ({
    ...h,
    events: [...h.events].sort((x, y) => x.instantMs - y.instantMs),
  }))
}

function toTransit(h: RangeHit, target: string, varies: boolean, timeZone: string): YearTransit {
  return {
    body: h.body,
    aspect: h.aspect,
    target,
    varies,
    inOrbAtStart: h.inAtStart,
    events: h.events.map((e) =>
      e.kind === 'noonExact'
        ? { kind: 'exact' as const, date: ymdInTz(e.instantMs, timeZone), retro: e.retro }
        : { kind: e.kind, date: ymdInTz(e.instantMs, timeZone) }
    ),
  }
}

/** 사인 경계 통과(사인 진입) — 하루 표본 사이에서 사인이 바뀌면 그 순간을 1분까지 이분. */
function findIngresses(
  body: string,
  fromMs: number,
  toMs: number,
  timeZone: string
): Array<{ body: string; sign: string; date: string; retro: boolean; instantMs: number }> {
  const series = skySeries(body, fromMs)
  if (!series) return []
  const signOf = (lon: number) => Math.floor((((lon % 360) + 360) % 360) / 30)
  const out: Array<{
    body: string
    sign: string
    date: string
    retro: boolean
    instantMs: number
  }> = []
  for (let i = 0; i + 1 < series.length; i++) {
    const a = series[i]
    const b = series[i + 1]
    if (jdToMs(b.jd) < fromMs || jdToMs(a.jd) >= toMs) continue
    const sa = signOf(a.lon)
    const sb = signOf(b.lon)
    if (sa === sb) continue
    // 앞으로 가면 sb 의 시작 경계, 뒤로 가면 sa 의 시작 경계.
    const forward = (sb - sa + 12) % 12 === 1
    const boundary = (forward ? sb : sa) * 30
    const d = (lon: number) => ((((lon - boundary) % 360) + 540) % 360) - 180
    let lo = a.jd
    let hi = b.jd
    const loSign = d(a.lon) >= 0
    while (hi - lo > 1 / 1440) {
      const mid = (lo + hi) / 2
      const s = bodyAt(body, mid)
      if (!s) break
      if (d(s.lon) >= 0 === loSign) lo = mid
      else hi = mid
    }
    const jd = (lo + hi) / 2
    const ms = jdToMs(jd)
    if (ms < fromMs || ms >= toMs) continue
    const s = bodyAt(body, jd)
    out.push({
      body,
      sign: formatLongitude(forward ? boundary + 0.01 : boundary - 0.01).sign,
      date: ymdInTz(ms, timeZone),
      retro: !isNode(body) && !!s && s.speed < 0,
      instantMs: ms,
    })
  }
  return out
}

async function buildAstro(args: {
  birthDate: string
  anchorTime: string
  timeUnknown: boolean
  cityUnknown: boolean
  latitude: number
  longitude: number
  birthTz: string
  datesTz: string
  targetYear: number
  skyFrom: string
  skyToExclusive: string
  /** 창을 생일로 나눈 나이 구간(프로펙션). */
  ages: Array<{ from: string; to: string; age: number }>
  now: Date
}): Promise<YearAstroFacts> {
  const aFacts = await collectAstroFacts(
    {
      birthDate: args.birthDate,
      birthTime: args.anchorTime,
      latitude: args.latitude,
      longitude: args.longitude,
      timezone: args.birthTz,
      birthTimeUnknown: args.timeUnknown,
      birthCityUnknown: args.cityUnknown,
    },
    args.now
  )
  if (!aFacts) throw new Error('astro facts unavailable')
  const chart: Chart = aFacts._chart
  const placeUnreliable = aFacts.natal.placeUnreliable
  const keep = new Set<string>(YEAR_NATAL_POINTS)

  const [Y, M, D] = args.birthDate.split('-').map(Number)
  const moonRange = args.timeUnknown
    ? moonRangeOverBirthDay({
        year: Y,
        month: M,
        date: D,
        latitude: args.latitude,
        longitude: args.longitude,
        timeZone: args.birthTz,
      })
    : null

  // 본명 대상 점 — 상담사 정확각 목록과 같은 마스크(natalTargets), 리포트 점만.
  const targets = natalTargets(chart, [], {
    placeUnreliable,
    timeUnknown: args.timeUnknown,
  }).filter((t) => keep.has(t.name))
  const variesOf = new Map(targets.map((t) => [t.name, t.varies]))

  const points: YearAstroFacts['natal']['points'] = []
  for (const p of chart.planets) {
    if (!keep.has(p.name)) continue
    if (args.timeUnknown && p.name === 'Moon') continue // 달은 moonRange 로만
    points.push({
      name: p.name,
      sign: p.sign,
      degree: p.degree,
      house: placeUnreliable ? null : (p.house ?? null),
      retrograde: !!p.retrograde,
      varies: variesOf.get(p.name) ?? false,
      ...(aFacts.natal.signChanges?.[p.name] ? { signs: aFacts.natal.signChanges[p.name] } : {}),
    })
  }
  if (!placeUnreliable) {
    for (const a of [chart.ascendant, chart.mc]) {
      if (!a) continue
      points.push({
        name: a.name,
        sign: a.sign,
        degree: a.degree,
        house: null,
        retrograde: false,
        varies: false,
      })
    }
  }

  const fromMs = dayStartUtcMs(args.skyFrom, args.datesTz)
  const toMs = dayStartUtcMs(args.skyToExclusive, args.datesTz)
  const parts = chunks(fromMs, toMs)
  const tz = args.datesTz

  // 느린 천체 × 본명 점 — 오브 3° 창(진입·정확·이탈). arc = 본명 점 ±3°, 중심 = 정확.
  const transits: YearTransit[] = []
  for (const body of slowBodies()) {
    for (const t of targets) {
      const arc: NatalArc = {
        startLon: t.lon - YEAR_TRANSIT_ORB,
        endLon: t.lon + YEAR_TRANSIT_ORB,
        noonLon: t.lon,
      }
      for (const h of arcWindowsAcross(body, arc, parts, tz))
        transits.push(toTransit(h, t.name, t.varies, tz))
    }
  }
  const firstMs = (t: YearTransit) => (t.inOrbAtStart ? '' : (t.events[0]?.date ?? '9999'))
  const order = slowBodies()
  transits.sort(
    (a, b) => order.indexOf(a.body) - order.indexOf(b.body) || firstMs(a).localeCompare(firstMs(b))
  )

  // 출생시각 미상 — 달은 출생일 범위(상담사 ~달 창과 같은 규칙).
  const moonArc: YearTransit[] = []
  if (moonRange) {
    const arc: NatalArc = {
      startLon: moonRange.start.longitude,
      endLon: moonRange.end.longitude,
      noonLon: moonRange.noon.longitude,
    }
    for (const body of slowBodies())
      for (const h of arcWindowsAcross(body, arc, parts, tz))
        moonArc.push(toTransit(h, 'Moon', true, tz))
  }

  const stations = STATION_BODIES.flatMap((b) =>
    parts.flatMap(([a, z]) => findStations(b, a, z, tz))
  )
    .sort((a, b) => a.instantMs - b.instantMs)
    .map((s) => ({ body: s.body, kind: s.kind, date: s.ymd }))

  const ingresses = slowBodies()
    .flatMap((b) => parts.flatMap(([a, z]) => findIngresses(b, a, z, tz)))
    .sort((a, b) => a.instantMs - b.instantMs)
    .map(({ instantMs: _ms, ...rest }) => rest)

  // 일·월식 — 창 안(tz 날짜), 본명 접촉은 상담사 규칙(eclipseContacts) 그대로, 리포트 점만.
  const inWindow = getEclipsesBetween(new Date(fromMs - 2 * DAY_MS), new Date(toMs + 2 * DAY_MS))
    .map((e) => ({ e, day: e.peakUtc ? ymdInTz(e.peakUtc, tz) : e.date }))
    .filter(({ day }) => day >= args.skyFrom && day < args.skyToExclusive)
  const contactsOf = eclipseContacts(
    chart,
    inWindow.map(({ e }) => e),
    { placeUnreliable, timeUnknown: args.timeUnknown }
  )
  // 홀사인 기준 ASC 사인 — 앵글을 믿을 수 있을 때만(시간·출생지 둘 다 알 때).
  const ascLon = chart.ascendant?.longitude
  const ascIdx =
    placeUnreliable || args.timeUnknown || !chart.ascendant
      ? -1
      : typeof ascLon === 'number' && Number.isFinite(ascLon)
        ? Math.floor((((ascLon % 360) + 360) % 360) / 30)
        : signIndex(chart.ascendant.sign)
  const eclipses: YearAstroFacts['eclipses'] = inWindow.map(({ e, day }) => {
    const house = eclipseHouseOf(e, chart, placeUnreliable)
    const eIdx = signIndex(e.sign)
    return {
      type: e.type,
      kind: eclipseKindOf(e),
      date: day,
      sign: e.sign,
      degree: e.degree,
      house: house > 0 ? house : null,
      wsHouse: ascIdx >= 0 && eIdx >= 0 ? wholeSignHouse(eIdx, ascIdx) : null,
      contacts: (contactsOf.get(e) ?? [])
        .filter((c) => keep.has(c.point))
        .map((c) => ({ point: c.point, aspect: c.aspect, orb: c.orb, varies: c.varies })),
    }
  })

  // 솔라 리턴 — 순간이 출생시각에 달렸으므로 시간 미상이면 싣지 않는다(상담사와 같다).
  let solarReturn: YearInstant | null = null
  if (!args.timeUnknown) {
    const { h, m } = parseHourMinute(args.anchorTime)
    const sr = await calculateSolarReturn({
      natal: {
        year: Y,
        month: M,
        date: D,
        hour: h,
        minute: m,
        latitude: args.latitude,
        longitude: args.longitude,
        timeZone: args.birthTz,
      },
      year: args.targetYear,
    })
    solarReturn = instantIn(Date.parse(sr.exactReturnTime), tz)
  }

  // 프로펙션 — 생일마다 ASC 사인에서 한 칸(홀사인), 그 사인의 전통 지배성 = 그 해의 주인.
  const profection: YearAstroFacts['profection'] =
    ascIdx >= 0
      ? args.ages.map((seg) => {
          const p = calculateProfection(chart, seg.age)
          return {
            ...seg,
            house: p.activatedHouse,
            sign: p.activatedSign,
            lord: p.lordOfYear,
          }
        })
      : null

  // 목성·토성 홀사인 하우스 — 창 첫날의 사인 + 그 천체의 사인 진입(역행 되돌림 포함).
  const lastDay = addDaysYmd(args.skyToExclusive, -1)
  let slowHouses: YearAstroFacts['slowHouses'] = null
  if (ascIdx >= 0) {
    slowHouses = []
    for (const body of ['Jupiter', 'Saturn'] as const) {
      const start = bodyAt(body, msToJd(fromMs))
      if (!start) continue
      const segs: Array<{ from: string; sign: string }> = [
        { from: args.skyFrom, sign: formatLongitude(start.lon).sign },
      ]
      for (const x of ingresses) {
        if (x.body !== body) continue
        if (x.date <= args.skyFrom) segs[0] = { from: args.skyFrom, sign: x.sign }
        else segs.push({ from: x.date, sign: x.sign })
      }
      segs.forEach((g, i) => {
        const idx = signIndex(g.sign)
        if (idx < 0) return
        slowHouses!.push({
          body,
          from: g.from,
          to: i + 1 < segs.length ? addDaysYmd(segs[i + 1].from, -1) : lastDay,
          sign: g.sign,
          house: wholeSignHouse(idx, ascIdx),
        })
      })
    }
  }

  return {
    placeUnreliable,
    natal: { points, moonRange },
    window: { from: args.skyFrom, toExclusive: args.skyToExclusive },
    transits,
    moonArc,
    stations,
    ingresses,
    eclipses,
    solarReturn,
    profection,
    slowHouses,
  }
}

/**
 * 신년 리포트 사실 — 순수 데이터(JSON 가능). 포매팅은 formatYearReportFacts.
 */
/**
 * 중국 음력설(정월 초하루, UTC+8 기준 삭) 양력 날짜 — 미국 달력 대부분이 "Lunar New Year"로 적는
 * 날. 한국 설날(lunarToSolar, KST 기준)과는 삭이 15~16시 UTC 사이에 들면 하루 갈린다.
 * 2027: 삭 2027-02-06T15:56Z → 베이징 2월 6일 23:56, 서울 2월 7일 00:56.
 * 표 밖의 해는 null(리포트는 한국 설날만 적는다).
 */
const LUNAR_NEW_YEAR_CN: Readonly<Record<number, string>> = {
  2026: '2026-02-17',
  2027: '2027-02-06',
  2028: '2028-01-26',
}

interface LuckArgs {
  birth: { y: number; m: number; d: number }
  skyFrom: string
  coverEnd: string
  natalSB: NatalStemBranchPillars
  includeHour: boolean
  voidBranches: string[]
}

/** 대운 목록(한 성별 규약) → 그 해 창의 대운 사실. */
function luckFor(
  list: Array<{ age: number; heavenlyStem: string; earthlyBranch: string }>,
  a: LuckArgs
): YearLuckFacts {
  const { skyFrom, coverEnd } = a
  const daeunSrc = {
    input: { year: a.birth.y, month: a.birth.m, date: a.birth.d },
    saju: {
      daeun: list.map((d) => ({
        startAge: d.age,
        stem: d.heavenlyStem,
        branch: d.earthlyBranch,
      })),
    },
  }
  const dws = daeunWindows(daeunSrc, { start: skyFrom, end: coverEnd })
  const inForce = dws.map((w) => ({
    stem: w.stem,
    branch: w.branch,
    startAge: w.startAge,
    startDate: w.startDate,
    endDate: w.endDate,
    relations: relationsOf(a.natalSB, w, a.includeHour, a.voidBranches),
  }))
  const opening = dws.find((w) => w.startDate > skyFrom && w.startDate <= coverEnd)
  const firstStart = daeunWindows(daeunSrc, {
    start: skyFrom,
    end: addDaysYmd(skyFrom, 120 * 366),
  })[0]
  const lastInForce = dws[dws.length - 1]
  const nextAfterW =
    !opening && lastInForce
      ? daeunWindows(daeunSrc, {
          start: addDaysYmd(lastInForce.endDate, 1),
          end: addDaysYmd(lastInForce.endDate, 1),
        })[0]
      : undefined
  // 첫 대운 전 — 1월 1일에 걸린 대운 창이 없다(창은 이어 붙어 있으므로 첫 창이 그 뒤에 연다).
  const preDaeun =
    dws.length === 0 || dws[0].startDate > skyFrom
      ? {
          startsAtAge: list[0]?.age ?? 0,
          firstStartDate: firstStart?.startDate ?? null,
        }
      : null
  return {
    list: list.map((d) => ({ age: d.age, stem: d.heavenlyStem, branch: d.earthlyBranch })),
    inForce,
    startsInYear: opening
      ? {
          stem: opening.stem,
          branch: opening.branch,
          startAge: opening.startAge,
          startDate: opening.startDate,
        }
      : null,
    nextAfter: nextAfterW
      ? {
          stem: nextAfterW.stem,
          branch: nextAfterW.branch,
          startAge: nextAfterW.startAge,
          startDate: nextAfterW.startDate,
        }
      : null,
    preDaeun,
  }
}

export async function buildYearReportFacts(
  input: YearReportInput,
  opts: YearReportOptions = {}
): Promise<YearReportFacts> {
  const targetYear = opts.targetYear ?? YEAR_REPORT_TARGET_YEAR
  const now = opts.now ?? new Date()

  // ── 입력 정규화 — 상담사(ensureCounselorContext / buildAndCacheContext)와 같은 규칙 ──
  const anchor = resolveBirthTimeAnchor(input.birthTime ?? '', input.birthTimeUnknown)
  const timeUnknown = anchor.timeUnknown
  const cityUnknown =
    !!input.birthCityUnknown || (input.latitude === undefined && input.longitude === undefined)
  const birthTz = resolveBirthTimezone(
    {
      timezone: input.timezone,
      latitude: cityUnknown ? undefined : input.latitude,
      longitude: cityUnknown ? undefined : input.longitude,
    },
    { context: 'yearReport' }
  )
  const datesTz = resolveUserTz({
    userTimezone: input.userTimezone,
    timezone: birthTz,
    latitude: input.latitude,
    longitude: input.longitude,
    birthCityUnknown: cityUnknown,
  })
  const g = normalizeGender(input.gender ?? undefined)
  const gender: YearReportFacts['meta']['gender'] =
    g === 'female' ? 'female' : g === 'male' ? 'male' : 'other'
  // 대운 방향 규약 — 상담사와 같다(female 만 female, 나머지는 male 규약).
  const luckConvention: 'male' | 'female' = gender === 'female' ? 'female' : 'male'
  const latitude = (cityUnknown ? undefined : input.latitude) ?? defaultLatitudeFor(birthTz)
  const longitude = (cityUnknown ? undefined : input.longitude) ?? defaultLongitudeFor(birthTz)

  // ── 사주 본명 ──
  const facts = collectSajuFacts({
    birthDate: input.birthDate,
    birthTime: anchor.time,
    birthTimeUnknown: timeUnknown,
    gender: luckConvention,
    timezone: birthTz,
    longitude,
    now,
  })
  const day = facts.pillars.day.stem
  const includeHour = !!facts.pillars.time
  const voidBranches = facts.gongmang.length === 2 ? facts.gongmang : []
  const natalSB: NatalStemBranchPillars = {
    year: { stem: facts.pillars.year.stem, branch: facts.pillars.year.branch },
    month: { stem: facts.pillars.month.stem, branch: facts.pillars.month.branch },
    day: { stem: day, branch: facts.pillars.day.branch },
    time: facts.pillars.time
      ? { stem: facts.pillars.time.stem, branch: facts.pillars.time.branch }
      : null,
  }
  const stability = timeUnknown
    ? (() => {
        try {
          return natalPillarStability({
            birthDate: input.birthDate,
            gender: luckConvention,
            timeZone: birthTz,
            longitude,
          })
        } catch {
          return null
        }
      })()
    : null
  const pillarKeys = includeHour
    ? (['year', 'month', 'day', 'time'] as const)
    : (['year', 'month', 'day'] as const)
  const pillars = pillarKeys.map((k) => {
    const p = facts.pillars[k]!
    const alt =
      stability?.pillars.find((a) => a.pillar === k && a.noon === `${p.stem}${p.branch}`) ?? null
    return {
      key: k,
      stem: p.stem,
      branch: p.branch,
      stemTenGod: k === 'day' ? null : p.stemSibsin,
      branchTenGod: p.branchSibsin,
      alt,
    }
  })
  const y = facts.yongsin
  const yongsin = y?.primaryYongsin
    ? {
        primary: y.primaryYongsin,
        secondary: y.secondaryYongsin ?? null,
        foe: y.kibsin ?? null,
        rival: y.kibsin && y.gusin ? y.gusin : null,
        type: y.yongsinType ?? null,
      }
    : null

  // ── 대상 사주년 · 입춘 ──
  const yearWs = yearWindows(
    { start: `${targetYear - 1}-01-01`, end: `${targetYear + 1}-12-31` },
    datesTz
  )
  const yw = yearWs.find((w) => w.sajuYear === targetYear)
  const nextW = yearWs.find((w) => w.sajuYear === targetYear + 1)
  const prevW = yearWs.find((w) => w.sajuYear === targetYear - 1)
  if (!yw || !nextW || !prevW) throw new Error(`year windows unavailable for ${targetYear}`)
  const yearPillar = { stem: yw.stem, branch: yw.branch }
  const jj = JIJANGGAN[yw.branch] ?? {}
  const hiddenStems = [jj['여기'], jj['중기'], jj['정기']].filter((s): s is string => !!s)
  const lny = lunarToSolar(targetYear, 1, 1)
  const lunarNewYear = lny.ok
    ? `${lny.solar.year}-${pad2(lny.solar.month)}-${pad2(lny.solar.day)}`
    : null
  const lunarNewYearUs = LUNAR_NEW_YEAR_CN[targetYear] ?? null

  // 사주년 창 — 1월 1일부터 다음 입춘 날짜까지(그 날 포함). 대운·하늘 창이 같은 축을 본다.
  const skyFrom = `${targetYear}-01-01`
  const skyToExclusive = addDaysYmd(nextW.startDate, 1)
  const coverEnd = nextW.startDate

  // ── 대운 ──
  const [bY, bM, bD] = input.birthDate.split('-').map(Number)
  const luckArgs = {
    birth: { y: bY, m: bM, d: bD },
    skyFrom,
    coverEnd,
    natalSB,
    includeHour,
    voidBranches,
  }
  const luck = luckFor(facts.daeun.list, luckArgs)
  // 성별 기타/미입력 — 다른 규약(female)의 대운도 같은 창으로(기둥 자체가 달라진다).
  const luckAlt =
    gender === 'other'
      ? (() => {
          const alt = collectSajuFacts({
            birthDate: input.birthDate,
            birthTime: anchor.time,
            birthTimeUnknown: timeUnknown,
            gender: 'female',
            timezone: birthTz,
            longitude,
            now,
          })
          const altStability = timeUnknown
            ? (() => {
                try {
                  return natalPillarStability({
                    birthDate: input.birthDate,
                    gender: 'female',
                    timeZone: birthTz,
                    longitude,
                  })
                } catch {
                  return null
                }
              })()
            : null
          return {
            ...luckFor(alt.daeun.list, luckArgs),
            convention: 'female' as const,
            startAlt: altStability?.daeunStartAge ?? null,
          }
        })()
      : null

  // ── 12 월주 ──
  const months = monthWindows(
    { start: yw.startDate, end: addDaysYmd(nextW.startDate, -1) },
    datesTz
  )
    .filter((w) => w.sajuYear === targetYear)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((w) => ({
      n: w.termIndex === 1 ? 12 : w.termIndex - 1,
      termIndex: w.termIndex,
      stem: w.stem,
      branch: w.branch,
      opensAt: instantIn(Date.parse(w.opensAt), datesTz),
      startDate: w.startDate,
      lastDay: w.endDate,
      relations: relationsOf(natalSB, w, includeHour, voidBranches),
    }))

  // ── 나이 ──
  const onJan1 = currentManAge({
    birthYear: bY,
    birthMonth: bM,
    birthDate: bD,
    birthTimeZone: birthTz,
    now: new Date(dayStartUtcMs(skyFrom, birthTz) + DAY_MS / 2),
  })
  const birthday = civilBirthdayIn(targetYear, bM, bD)

  // ── asOf ──
  const asOf = ymdInTz(now, datesTz)
  const asOfP = pillarsForLocalDateString(asOf, datesTz)

  // ── 점성 ──
  let astro: YearAstroFacts | null = null
  let degraded = false
  if (opts.astro !== false) {
    try {
      astro = await buildAstro({
        birthDate: input.birthDate,
        anchorTime: astroAnchorTime(anchor.time, timeUnknown),
        timeUnknown,
        cityUnknown,
        latitude,
        longitude,
        birthTz,
        datesTz,
        targetYear,
        skyFrom,
        skyToExclusive,
        ages: ageSegments({ y: bY, m: bM, d: bD }, targetYear, skyFrom, skyToExclusive),
        now,
      })
    } catch (err) {
      degraded = true
      logger.warn('[yearReport] astro facts failed — saju-only facts', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100
  return {
    targetYear,
    asOf,
    asOfPillars: {
      year: { stem: asOfP.year.stem, branch: asOfP.year.branch, sajuYear: asOfP.year.sajuYear },
      month: { stem: asOfP.month.stem, branch: asOfP.month.branch },
    },
    datesTz,
    meta: {
      birthDate: input.birthDate,
      birthTime: timeUnknown ? null : anchor.time,
      timeUnknown,
      cityUnknown,
      gender,
      luckConvention,
      birthTz,
      location:
        cityUnknown || input.latitude === undefined || input.longitude === undefined
          ? null
          : { latitude: round2(input.latitude), longitude: round2(input.longitude) },
    },
    age: { onJan1, turns: targetYear - bY, birthday },
    saju: {
      dayMaster: {
        stem: facts.dayMaster.name,
        element: facts.dayMaster.element,
        yinYang: facts.dayMaster.yinYang,
        strength: facts.strength,
        strength5: facts.strengthLevel5,
        rooted: facts.dayMaster.rooted,
      },
      elements: facts.fiveElements,
      yongsin,
      pillars,
      voidPair: facts.gongmang,
      daeunStartAlt: stability?.daeunStartAge ?? null,
    },
    year: {
      sajuYear: targetYear,
      ...yearPillar,
      hiddenStems,
      start: instantIn(Date.parse(yw.opensAt), datesTz),
      end: instantIn(Date.parse(nextW.opensAt), datesTz),
      next: { stem: nextW.stem, branch: nextW.branch },
      previous: { stem: prevW.stem, branch: prevW.branch, startDate: prevW.startDate },
      lunarNewYear,
      lunarNewYearUs,
      relations: relationsOf(natalSB, yearPillar, includeHour, voidBranches),
    },
    luck,
    luckAlt,
    months,
    astro,
    degraded,
  }
}
