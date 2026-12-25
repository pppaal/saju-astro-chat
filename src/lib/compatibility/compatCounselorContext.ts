/**
 * 궁합 상담사 컨텍스트 빌더 — 라우트(/api/compatibility/counselor)가 LLM 에 보내는 첫 user 블록
 * (cachedUserContext)을 만든다. 예전엔 라우트 안에 인라인으로 있었다(차감·환불·멱등 코드 옆).
 * 같은 조립을 여기로 옮겨 라우트·덤프 하네스·정확도 테스트가 같은 함수를 부른다.
 *
 * 순수 조립 — 크레딧·멱등·스트림은 모른다. '지금'은 호출자가 넘긴 now 하나(요청 경계에서 한 번
 * 읽은 값)만 쓴다(CLAUDE.md 결정론). 점성(천체력)은 withAstro 일 때만 — 라우트는 테스트
 * 환경에서 끈다(예전 NODE_ENV 게이트와 같은 동작).
 */
import { counselorDayAnchor } from '@/lib/destiny/counselorContext'
import { getNowInTimezone } from '@/lib/datetime/timezone'
import { resolveBirthTimezoneStrict } from '@/lib/datetime/resolveTimezone'
import { currentManAge } from '@/lib/datetime/currentAge'
import type { DestinySources } from '@/lib/destiny/counselorRequest'
import { getRelation, mayBeACouple } from '@/lib/compatibility/counselor/relationConfig'
import { formatSajuSynastry } from '@/lib/compatibility/sajuSynastryFormatter'
import { formatAstroSynastry } from '@/lib/compatibility/astroSynastryFormatter'
import { formatCompositeChart } from '@/lib/compatibility/compositeChartFormatter'
import { koStructuralLabels } from '@/lib/llm/koStructuralLabels'
import { collectCompatSajuFacts } from '@/lib/compatibility/compatSajuFacts'
import { collectCompatAstroFacts } from '@/lib/compatibility/compatAstroFacts'
import { formatPersonalShinsal } from '@/lib/compatibility/personalShinsal'
import { anyUnder18, isUnder18 } from '@/lib/compatibility/minors'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import { sexUnknownLine } from '@/lib/destiny/sexUnknown'
import { normalizeGender } from '@/lib/utils/gender'
import { logger } from '@/lib/logger'
import { isPlaceUnreliable } from '@/lib/astrology/foundation/placeMask'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import type { Chart } from '@/lib/astrology/foundation/types'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { formatMoonPoint, moonDayMajority, type MoonDayRange } from '@/lib/destiny/natalMoonRange'
import { formatPillarAlt, natalPillarStability } from '@/lib/destiny/natalStability'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { buildCompatTiming } from '@/lib/compatibility/compatTiming'
import {
  cachedCompatBlock,
  compatTimingCacheKey,
  compatYearsCacheKey,
  splitSkyDetail,
} from '@/lib/compatibility/compatTimingCache'
import { buildCompatReport } from '@/lib/compatibility/compatReport'
import { computeSynastryContacts } from '@/lib/compatibility/synastryView'
import {
  buildCompatCodeVerdict,
  formatCompatCodeVerdict,
} from '@/lib/compatibility/compatCodeVerdict'
import {
  buildCoupleYearMonths,
  buildCoupleYears,
  calendarMonthsOf,
  coupleMonthsCover,
  coupleNatalOf,
  coupleYearsDegraded,
  formatCoupleLoveYears,
  formatCoupleMonthDays,
  formatCoupleYearDetail,
  formatCoupleYears,
} from '@/lib/compatibility/coupleTimeline'
import {
  formatCouplePickedTimes,
  formatCoupleYearGlance,
  withCoupleNames,
} from '@/lib/compatibility/couplePickedTimes'
import { PRINTED_YEARS_AHEAD, PRINTED_YEARS_BACK } from '@/lib/destiny/lifeMap'
import { slowExactsIn, slowHardRunsIn } from '@/lib/destiny/skyScan'
import { calendarGlanceMonths, formatSkyGlance, glanceMonths } from '@/lib/destiny/yearGlance'
import {
  askedYearView,
  pickDetailMonths,
  pickDetailYears,
  type TimeText,
} from '@/lib/destiny/lifeYearQuery'

type Lang = 'ko' | 'en'

/** 요청의 사람 한 명(zod 통과 값) — 컨텍스트가 읽는 필드만. */
export interface CompatContextPerson {
  name?: string
  date?: string
  time?: string
  gender?: string
  relation?: string
  relationNote?: string
  timeZone?: string
  latitude?: number
  longitude?: number
  timeUnknown?: boolean
}

/** 라우트의 buildPersonSeed 결과(앞 두 사람) — 구조 타입. */
export interface CompatContextSeed {
  date: string
  /** 계산 앵커 'HH:MM' — 시간 미상이면 정오. */
  time: string
  timeUnknown: boolean
  gender: 'male' | 'female'
  latitude: number
  longitude: number
  timeZone: string
  /** usedDefaultGender — 성별을 받지 못해 계산에만 기본값을 쓴 사람(글에 성별을 적지 않는다). */
  source?: { usedDefaultLocation?: boolean; usedDefaultGender?: boolean }
}

export interface CompatContextInput {
  persons: ReadonlyArray<CompatContextPerson>
  seeds: readonly [CompatContextSeed | null, CompatContextSeed | null]
  /** 보는 사람 tz(resolveViewerTimezone) — 상담사 '오늘'의 날짜 축. */
  viewerTz: string
  now: Date
  lang: Lang
  sources: DestinySources
  /** 점성 블록(천체력)을 계산할지. 라우트는 NODE_ENV !== 'test'. */
  withAstro: boolean
}

export interface CompatCounselorContext {
  /**
   * 천천히 바뀌는 앞부분 — 참여자·[Meta]·본명 핵심·시너스트리·composite·미상 고지(출생 입력만으로
   * 정해짐)와 커플 해마다·연애의 해(올해 기준 표라 해가 바뀌거나 올해가 거의 끝날 때만 달라진다).
   */
  stable: string
  /** 날짜 의존 == Timing == 블록(보는 사람 tz 의 '오늘'마다 바뀜). 없으면 ''. */
  timing: string
  /** 행성만의 자세한 줄(둘 다 볼 때만) — 행성을 묻는 턴에만 질문 옆에 싣는다. 없으면 필드 없음. */
  skyDetail?: string
  /** 첫 user 블록 전체 = stable + '\n' + timing (1h 프롬프트 캐시). */
  cachedUserContext: string
  /**
   * 요청했지만 이번에 못 만든 소스(사주 시너스트리 throw → 'saju', 점성 facts·포매터 실패 →
   * 'astro'). 라우트가 현재 턴에 [Data note] 한 줄로 알린다(라이브 핫픽스 H6). 정상이면 없음.
   */
  unavailable?: Array<'saju' | 'astro'>
}

const YANG_STEMS = new Set(['甲', '丙', '戊', '庚', '壬'])

/** 시간 미상 쪽 점의 출생일 하루 범위 — 시작·끝 사인이 다르면 'Pisces/Aries'. */
function signSpan(lon: number, speed: number | undefined, lang: Lang): string {
  const half = Math.abs(speed ?? 0) / 2
  const signAt = (x: number) => SIGNS[Math.floor((((x % 360) + 360) % 360) / 30)]
  const a = signAt(lon - half)
  const b = signAt(lon + half)
  const lab = (x: string) => timingLabels.sign(x, lang)
  return a === b ? lab(a) : `${lab(a)}/${lab(b)}`
}

const SIGNS = [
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

/** 달 하루 범위 — 사인이 같으면 'Cancer 2°–15°', 다르면 양 끝 + 정오 값. */
function moonSpan(r: MoonDayRange, lang: Lang): string {
  const lab = (x: string) => timingLabels.sign(x, lang)
  if (r.start.sign === r.end.sign) return `${lab(r.start.sign)} ${r.start.degree}°–${r.end.degree}°`
  const noon = lang === 'en' ? 'noon' : '정오'
  // 사인을 넘는 날은 더 오래 머문 사인과 하루 중 비율(O1).
  const maj = moonDayMajority(r)
  const majTxt = maj
    ? lang === 'en'
      ? `; ~${maj.pct}% of the day in ${lab(maj.sign)}`
      : `; 하루의 ~${maj.pct}% ${lab(maj.sign)}`
    : ''
  return `${formatMoonPoint(r.start, lab(r.start.sign))}–${formatMoonPoint(r.end, lab(r.end.sign))} (${noon} ${formatMoonPoint(r.noon, lab(r.noon.sign))}${majTxt})`
}

/**
 * == Natal core == 한 사람 한 줄(C1) — 사주 네 기둥(시간 미상이면 시주 미상) · 태양 · 달 · 수성 ·
 * 금성 · 화성 · ASC. 사인만 싣는다(도수는 답에 옮기지 않는 소음 — 모델이 쓸 곳이 없다). 출생 시각과
 * 장소를 다 알면 행성마다 본명 하우스('9H')를 붙인다.
 * 시간 미상: 태양·수성·금성·화성은 사인만(하루 1~2° — 경계면 두 사인), 달은 '~' 범위, ASC 미상.
 * 도시 미상: ASC·하우스 미상.
 */
function natalCoreLine(o: {
  label: string
  lang: Lang
  pillars: { year: SB; month: SB; day: SB; time: SB | null } | null
  chart: Chart | null
  moonRange: MoonDayRange | null
  timeUnknown: boolean
  placeUnreliable: boolean
}): string {
  const { lang } = o
  const L = (ko: string, en: string) => (lang === 'en' ? en : ko)
  const parts: string[] = []
  if (o.pillars) {
    const pz = (p: SB) => `${p.stem}${p.branch}`
    const hour = o.pillars.time ? pz(o.pillars.time) : L('시주 미상', 'hour unknown')
    parts.push(`${pz(o.pillars.year)}/${pz(o.pillars.month)}/${pz(o.pillars.day)}/${hour}`)
  }
  if (o.chart) {
    const pt = (n: string) => timingLabels.point(n, lang)
    const lab = (x: string) => timingLabels.sign(x, lang)
    const find = (n: string) => o.chart?.planets.find((p) => p.name === n)
    // 본명 하우스 — 시각·장소를 다 알 때만(placeMask). 모르면 하우스는 날조라 싣지 않는다.
    const house = (p: { house?: number }) =>
      !o.placeUnreliable && p.house && p.house > 0 ? ` ${p.house}H` : ''
    const planetPart = (n: string) => {
      const p = find(n)
      if (!p) return null
      return o.timeUnknown
        ? `${pt(n)} ${signSpan(p.longitude, p.speed, lang)}`
        : `${pt(n)} ${lab(p.sign)}${house(p)}`
    }
    const sunPart = planetPart('Sun')
    if (sunPart) parts.push(sunPart)
    if (o.timeUnknown) {
      if (o.moonRange) parts.push(`${pt('Moon')}~ ${moonSpan(o.moonRange, lang)}`)
      else parts.push(`${pt('Moon')}~ ${L('미상', 'unknown')}`)
    } else {
      const moonPart = planetPart('Moon')
      if (moonPart) parts.push(moonPart)
    }
    for (const n of ['Mercury', 'Venus', 'Mars']) {
      const part = planetPart(n)
      if (part) parts.push(part)
    }
    const asc = o.chart.ascendant
    const ascL = L('상승점', 'ASC')
    parts.push(
      o.placeUnreliable || !asc ? `${ascL} ${L('미상', 'unknown')}` : `${ascL} ${lab(asc.sign)}`
    )
  }
  return parts.length ? `${o.label}: ${parts.join(' · ')}` : ''
}

type SB = { stem: string; branch: string }

// Inlined from the now-deleted routeSupportCommon (which served the
// retired results/narrative-stream flow). Keep in lockstep with Relation in
// src/app/api/compatibility/types and the <select> in
// src/app/compatibility/components/form/PersonCard.tsx.
function relationLabel(locale: Lang, relation?: string, note?: string): string {
  if (!relation) return locale === 'ko' ? '관계' : 'related'
  const opt = getRelation(relation)
  if (opt.key === 'other') return note?.trim() || (locale === 'ko' ? '기타' : 'other')
  return locale === 'ko' ? opt.labelKo : opt.labelEn
}

/**
 * 참여자 줄 끝의 성별 — 입력에 있을 때만. 이름만 보고 짐작하지 않게 적되, 계산이 기본값으로 채운 성별은
 * 적지 않는다.
 */
function sexNote(lang: Lang, gender: string | undefined, minor: boolean): string {
  const sex = normalizeGender(gender)
  if (sex !== 'female' && sex !== 'male') return ''
  if (lang === 'ko') return ` · ${sex === 'female' ? '여자' : '남자'}`
  if (minor) return ` · ${sex === 'female' ? 'girl' : 'boy'}`
  return ` · ${sex === 'female' ? 'woman' : 'man'}`
}

/**
 * 참여자 줄 아래의 사실 한 줄 — 오늘 만 18세가 안 된 사람이 있을 때만. 시스템 프롬프트의 '만 18세 미만'
 * 줄이 읽는 말이다.
 */
function under18Line(lang: Lang, young: number, all: number): string {
  if (!young) return ''
  if (lang === 'ko') {
    const who =
      young === 1 ? '한 사람은' : young === 2 && all === 2 ? '두 사람 모두' : `${young}명은`
    return `${who} 오늘 만 18세 미만이다.`
  }
  if (young === 1) return 'One of them is under 18 today.'
  return `${all === 2 ? 'Both' : young} of them are under 18 today.`
}

/** routeSupport.getAgeFromBirthDate 와 같은 규칙 — 파싱 실패면 30, 만 나이는 currentManAge. */
function ageOf(date: string | undefined, birthTimeZone: string | undefined, now: Date): number {
  const m =
    typeof date === 'string'
      ? date
          .trim()
          .replace(/\./g, '-')
          .match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
      : null
  const y = m ? Number(m[1]) : NaN
  const mo = m ? Number(m[2]) : NaN
  const d = m ? Number(m[3]) : NaN
  if (!m || mo < 1 || mo > 12 || d < 1 || d > 31) return 30
  return currentManAge({
    birthYear: y,
    birthMonth: mo,
    birthDate: d,
    birthTimeZone: birthTimeZone || 'UTC',
    now,
  })
}

/**
 * 두 사람 사주 facts — 컨텍스트와 턴마다의 커플 그해 달마다가 같은 정규화를 쓴다.
 * 시간 미상 → 그쪽 사주는 삼주 판정(용신·신살에 정오 앵커 시주 불포함). 현재 대운(만 나이)의
 * 기준은 상담사 '오늘' D 의 각자 출생 tz 정오(dayAnchorFor).
 */
function pairSajuFacts(
  a: CompatContextSeed,
  b: CompatContextSeed,
  dayAnchorFor: (tz?: string | null) => Date
) {
  return collectCompatSajuFacts(
    {
      birthDate: a.date,
      birthTime: a.time,
      timeUnknown: a.timeUnknown,
      gender: a.gender,
      timezone: a.timeZone,
      longitude: a.longitude,
    },
    {
      birthDate: b.date,
      birthTime: b.time,
      timeUnknown: b.timeUnknown,
      gender: b.gender,
      timezone: b.timeZone,
      longitude: b.longitude,
    },
    { a: dayAnchorFor(a.timeZone), b: dayAnchorFor(b.timeZone) }
  )
}

/** 두 사람 본명 차트 — 컨텍스트와 턴마다의 커플 그해 달마다가 같은 입력(같은 캐시 키)을 쓴다. */
function pairAstroFacts(a: CompatContextSeed, b: CompatContextSeed) {
  const of = (s: CompatContextSeed) => ({
    birthDate: s.date,
    birthTime: s.time,
    latitude: s.latitude,
    longitude: s.longitude,
    timezone: s.timeZone,
    timeUnknown: s.timeUnknown,
  })
  return collectCompatAstroFacts(of(a), of(b))
}

/** 앵글·하우스를 못 쓰는 사람(시간 또는 도시 미상) — placeMask SSOT. */
const placeUnreliableOf = (s: CompatContextSeed): boolean =>
  isPlaceUnreliable({
    timeUnknown: s.timeUnknown,
    cityUnknown: !!s.source?.usedDefaultLocation,
  })

/** 턴마다 붙이는 표(커플 그해 달마다 · 커플 그 달의 날마다)의 입력. */
export interface CoupleTurnInput {
  seeds: CompatContextInput['seeds']
  viewerTz: string
  now: Date
  lang: string
  sources: DestinySources
  /** 천체력을 쓸지 — 컨텍스트와 같은 값(라우트는 NODE_ENV !== 'test'). */
  withAstro: boolean
  /** 상대와의 사이(persons[1].relation) — 연애 신호를 실을지. */
  relation?: string
  /** 이번 질문과 앞 대화(timeTexts). */
  texts: readonly TimeText[]
  /** 두 사람의 이름 — 'June'이 짝의 이름이면 그 말은 6월이 아니다. */
  names?: ReadonlyArray<string | null | undefined>
}

/** 두 표가 함께 쓰는 두 사람의 재료 — 사주 칸(꺼졌으면 null)과 하늘 칸(꺼졌으면 null). */
async function coupleTurnMaterials(
  input: CoupleTurnInput,
  a: CompatContextSeed,
  b: CompatContextSeed
) {
  const localToday = getNowInTimezone(input.viewerTz, input.now)
  const saju = input.sources.saju
    ? pairSajuFacts(a, b, (tz) => counselorDayAnchor(localToday, tz || 'UTC'))
    : null
  const astro = input.sources.astro && input.withAstro ? await pairAstroFacts(a, b) : null
  const skyOf = (seed: CompatContextSeed, side: { chart: Chart } | undefined) =>
    side
      ? {
          chart: side.chart,
          placeUnreliable: placeUnreliableOf(seed),
          timeUnknown: seed.timeUnknown,
        }
      : null
  return {
    a: saju ? coupleNatalOf({ facts: saju.a.base, gender: a.gender }) : null,
    b: saju ? coupleNatalOf({ facts: saju.b.base, gender: b.gender }) : null,
    skyA: skyOf(a, astro?.a),
    skyB: skyOf(b, astro?.b),
  }
}

/** 턴마다의 표에 연애 신호를 실을까 — 본문(buildCompatCounselorContext)과 같은 기준. */
function turnReadsLove({ relation, seeds, now, viewerTz }: CoupleTurnInput): boolean {
  const dates = seeds.map((seed) => seed?.date)
  return mayBeACouple(relation) && !anyUnder18(dates, { now, timeZone: viewerTz })
}

/**
 * 턴마다 커플 그해 달마다 — 질문(없으면 앞 대화)이 짚은 해·나이(A 기준)·나이대 중 커플 달마다가 아직
 * 덮지 않은 해(최대 2개)의 달. 운명상담사 그해 달마다(buildCounselorYearDetail)와 같은 파서.
 * 사주가 있으면 월주 12줄 + 그달 두 사람의 느린 행성, 점성만이면 느린 행성의 정확각이 있는 달력 달.
 * 캐시 밖(질문마다 다름). 두 사람 seed 가 없으면 ''.
 */
export async function buildCompatCoupleYearDetail(input: CoupleTurnInput): Promise<string> {
  const [a, b] = input.seeds
  if (!a || !b || (!input.sources.saju && !input.sources.astro)) return ''
  const { viewerTz } = input
  const today = ymdInTz(input.now, viewerTz)
  const thisYear = Number(today.slice(0, 4))
  const years = pickDetailYears(input.texts, {
    birthYear: Number(a.date.slice(0, 4)),
    currentYear: thisYear,
    isCovered: (y) => coupleMonthsCover(y, today, viewerTz),
    // 십 년을 통째로 물으면 두 사람의 해마다 표가 답한다 — 표에 없는 먼 십 년만 첫 두 해의 달을 붙인다.
    hasYearRow: (y) => y >= thisYear - PRINTED_YEARS_BACK && y <= thisYear + PRINTED_YEARS_AHEAD,
  })
  if (!years.length) return ''
  const two = await coupleTurnMaterials(input, a, b)
  const lang: Lang = input.lang === 'ko' ? 'ko' : 'en'
  const text = years
    .map((y) => {
      const rows = two.a ? buildCoupleYearMonths(y, viewerTz) : calendarMonthsOf(y)
      return formatCoupleYearDetail(
        y,
        {
          rows,
          a: two.a,
          b: two.b,
          skyA: two.skyA ? slowExactsIn(two.skyA, rows, viewerTz) : undefined,
          skyB: two.skyB ? slowExactsIn(two.skyB, rows, viewerTz) : undefined,
        },
        lang,
        { love: turnReadsLove(input), timeZone: viewerTz }
      )
    })
    .filter(Boolean)
    .join('\n')
  // KO: 컨텍스트와 같은 구조 표기 정리(영어 태그·절입 월 표기)를 거친다.
  return lang === 'ko' ? koStructuralLabels(text) : text
}

/**
 * 턴마다 두 사람의 한 해 한눈에 — 한 해나 달들을 통째로 묻는 질문에(운명상담사와 같은 규칙) 달마다 한 줄씩.
 * 사주가 있으면 둘 사이의 달을 세고(연인으로 읽는 두 어른만), 점성만이면 두 사람의 느린 행성으로 적는다.
 */
export async function buildCompatCoupleYearGlance(input: CoupleTurnInput): Promise<string> {
  const [a, b] = input.seeds
  if (!a || !b || (!input.sources.saju && !input.sources.astro)) return ''
  const { viewerTz } = input
  if (input.sources.saju && !turnReadsLove(input)) return ''
  const today = ymdInTz(input.now, viewerTz)
  const view = askedYearView(input.texts, {
    birthYear: Number(a.date.slice(0, 4)),
    today,
    whenToo: !input.sources.saju,
  })
  if (view === null) return ''
  const two = await coupleTurnMaterials(input, a, b)
  const lang: Lang = input.lang === 'ko' ? 'ko' : 'en'
  const sky = (who: string, side: typeof two.skyA) => {
    const months = calendarGlanceMonths(view, today)
    return {
      who,
      hits: side ? slowExactsIn(side, months, viewerTz) : [],
      runs: side ? slowHardRunsIn(side, months, viewerTz) : [],
    }
  }
  const text =
    two.a && two.b
      ? formatCoupleYearGlance(view, glanceMonths(view, today, viewerTz), two.a, two.b, lang)
      : formatSkyGlance(view, today, [sky('{A}', two.skyA), sky('{B}', two.skyB)], lang)
  const named = withCoupleNames(text, [input.names?.[0], input.names?.[1]], lang)
  return lang === 'ko' ? koStructuralLabels(named) : named
}

/**
 * 턴마다 커플 그 달의 날마다 — 질문이 짚은 달(최대 2개; '2027년 6월', 'June 2027', '다음 달')의 날.
 * 운명상담사 그 달의 날마다(buildCounselorMonthDays)와 같은 파서·같은 계산을 두 사람 칸으로 싣는다.
 */
export async function buildCompatCoupleMonthDays(input: CoupleTurnInput): Promise<string> {
  const [a, b] = input.seeds
  if (!a || !b || (!input.sources.saju && !input.sources.astro)) return ''
  const today = ymdInTz(input.now, input.viewerTz)
  const from = a.date > b.date ? a.date : b.date
  const months = pickDetailMonths(input.texts, {
    birthYear: Number(from.slice(0, 4)),
    today,
    names: input.names,
  })
  if (!months.length) return ''
  const two = await coupleTurnMaterials(input, a, b)
  const lang: Lang = input.lang === 'ko' ? 'ko' : 'en'
  const text = months
    .map((month) =>
      formatCoupleMonthDays({ month, ...two }, lang, {
        love: turnReadsLove(input),
        timeZone: input.viewerTz,
        today,
        from,
      })
    )
    .filter(Boolean)
    .join('\n')
  return lang === 'ko' ? koStructuralLabels(text) : text
}

export async function buildCompatCounselorContext(
  input: CompatContextInput
): Promise<CompatCounselorContext> {
  const { persons, viewerTz, now, lang, sources } = input
  const [person1Seed, person2Seed] = input.seeds

  // 출생 시각 미상 — 시주/ASC/MC/하우스 cross 가 날조되지 않게 formatter 에 전달.
  // 판정은 buildPersonSeed(birthTimeAnchor SSOT)가 이미 했다: 명시 플래그
  // (timeUnknown/birthTimeUnknown) OR 시각 누락 OR 자정(00:00) = 미상.
  // seed 가 null(생일 미파싱)이면 사주/점성 블록 자체가 안 만들어지므로 true 로 폴백.
  const timeUnknownA = person1Seed?.timeUnknown ?? true
  const timeUnknownB = person2Seed?.timeUnknown ?? true
  // 도시 미상 — 좌표 없이 타임존 기준점으로 계산됐다. 점성 앵글·하우스·컴포지트 앵글은
  // 시간 미상과 같은 마스크(placeMask: 시간 *또는* 도시 미상, 재감사 CS-2). 시주 마스크는
  // 시간만 본다. [Meta] 줄도 같은 값을 쓴다.
  const cityUnknownA = !!person1Seed?.source?.usedDefaultLocation
  const cityUnknownB = !!person2Seed?.source?.usedDefaultLocation
  const sexUnknownA = !!person1Seed?.source?.usedDefaultGender
  const sexUnknownB = !!person2Seed?.source?.usedDefaultGender

  // 상담사 '오늘' — 운명상담사와 같은 규칙(오너 결정 17, 재감사 G3). 날짜 D 는 보는 사람의
  // 현지 민용 날짜(viewerTz). 대운·만 나이는 각자 출생 tz 의 D 정오(counselorDayAnchor).
  // 세운·월운·식·트랜짓은 == Timing == 이 같은 D·같은 tz 로 계산한다(compatTiming).
  const localToday = getNowInTimezone(viewerTz, now)
  // 출생 tz 를 모르는 3번째+ 사람은 D 의 UTC 정오(UTC 날짜 = D).
  const dayAnchorFor = (tz?: string | null): Date => counselorDayAnchor(localToday, tz || 'UTC')

  // 시간 미상 헤더 — 시간 모를 때 LLM 이 정오 앵커로 그럴듯한 ASC/MC/시주를 만들지 않게 막는다.
  const unknownNotices: string[] = []
  if (timeUnknownA)
    unknownNotices.push(lang === 'en' ? '# A birth time unknown.' : '# A 시간 미상.')
  if (timeUnknownB)
    unknownNotices.push(lang === 'en' ? '# B birth time unknown.' : '# B 시간 미상.')
  const timeUnknownNotices = unknownNotices.join('\n')

  // 만 18세가 안 된 사람이 있으면 친구 · 가족으로만 읽는다(시스템 프롬프트의 '만 18세 미만' 줄).
  // 그래서 판정과 총점 · 배우자성 · 도화 · 홍염 · 연애 신호 · 연애의 해를 아예 싣지 않는다. 날짜는 나이와 같은 D.
  const young = persons.filter((p) => isUnder18(p.date, { now, timeZone: viewerTz })).length
  // 어른끼리도 연애로 읽을 사이일 때만 그 신호를 싣는다 — 형제자매 · 친구 · 동료에게 '배우자 자리'나 끌림이
  // 나가지 않게. 판정과 총점은 어른이면 누구에게나 싣는다(말만 바뀐다).
  const love = young === 0 && mayBeACouple(persons[1]?.relation)
  const married = love && persons[1]?.relation === 'spouse'

  // 참여자 줄 — 라벨 A/B(+이름), 만 나이(각자 출생 tz 의 D 정오 기준), 관계.
  const normalizedLang: Lang = lang === 'ko' ? 'ko' : 'en'
  const personsInfo = persons
    .map((p, i) => {
      const label = i === 0 ? 'A' : i === 1 ? 'B' : `P${i + 1}`
      // 이름은 클라 입력 — sanitizeForXmlTagBoundary 로 태그 경계 문자를 막는다(T2).
      const name = p.name ? sanitizeForXmlTagBoundary(p.name).slice(0, 120) : ''
      const head = name ? `${label} (${name})` : label
      const personTz =
        i === 0
          ? person1Seed?.timeZone
          : i === 1
            ? person2Seed?.timeZone
            : resolveBirthTimezoneStrict({
                timezone: p.timeZone,
                latitude: p.latitude,
                longitude: p.longitude,
              })?.timeZone
      const age = p.date ? ageOf(p.date, personTz, dayAnchorFor(personTz)) : null
      const ageNote =
        age != null ? (normalizedLang === 'ko' ? ` (만 ${age}세)` : ` (age ${age})`) : ''
      const rel = i > 0 ? ` - ${relationLabel(normalizedLang, p.relation, p.relationNote)}` : ''
      // 시간 미상(앞 두 사람 — seed 판정, 그 뒤 — 같은 규약)은 계산 앵커나 '00:00' 대신 '시간 미상'(C1).
      const unknownTime =
        [timeUnknownA, timeUnknownB][i] ?? isBirthTimeUnknown(p.time, p.timeUnknown)
      const time = unknownTime ? (normalizedLang === 'ko' ? '시간 미상' : 'time unknown') : p.time
      const minor = isUnder18(p.date, { now, timeZone: viewerTz })
      return `${head}: ${p.date} ${time}${ageNote}${rel}${sexNote(normalizedLang, p.gender, minor)}`
    })
    .join('\n')

  let sajuSynastryBlock = ''
  let astroSynastryBlock = ''
  let compositeChartBlock = ''
  // 요청한 소스가 실패로 빠졌는지(H6) — 블록이 비었다는 사실만으로는 판단하지 않는다.
  let sajuFailed = false
  let astroFailed = false
  const compatSaju =
    sources.saju && person1Seed && person2Seed
      ? pairSajuFacts(person1Seed, person2Seed, dayAnchorFor)
      : null
  try {
    if (compatSaju) {
      // 대운·세운은 == Timing == 이 날짜와 함께 싣는다(C2·C3) — 시너스트리 블록은 본명 cross 만.
      sajuSynastryBlock = formatSajuSynastry({
        pillarsA: compatSaju.a.synastryPillars,
        pillarsB: compatSaju.b.synastryPillars,
        nameA: persons[0]?.name ?? null,
        nameB: persons[1]?.name ?? null,
        timeUnknownA,
        timeUnknownB,
        // 배우자성은 성별로 갈린다(남=재성이 처, 여=관성이 부).
        genderA: person1Seed?.gender,
        genderB: person2Seed?.gender,
        lang,
        // 용신 보완 cross — collectCompatSajuFacts 가 이미 계산해 둔 격국용신(추가 연산 0).
        yongsinA: compatSaju.a.base.yongsin,
        yongsinB: compatSaju.b.base.yongsin,
        friends: !love,
      })
    }
  } catch (err) {
    sajuFailed = true
    logger.warn('[compat counselor] saju synastry failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }

  const compatAstro =
    sources.astro && person1Seed && person2Seed && input.withAstro
      ? await pairAstroFacts(person1Seed, person2Seed)
      : null
  if (compatAstro) {
    try {
      const nA = persons[0]?.name ?? null
      const nB = persons[1]?.name ?? null
      astroSynastryBlock = formatAstroSynastry({
        chartA: compatAstro.a.chart,
        chartB: compatAstro.b.chart,
        latA: compatAstro.a.latitude,
        lonA: compatAstro.a.longitude,
        latB: compatAstro.b.latitude,
        lonB: compatAstro.b.longitude,
        nameA: nA,
        nameB: nB,
        timeUnknownA,
        timeUnknownB,
        cityUnknownA,
        cityUnknownB,
        // 시간 미상 쪽 달의 출생일 하루 범위 — 달 aspect 는 orb 범위로(critic gap 4).
        moonRangeA: compatAstro.a.moonRange,
        moonRangeB: compatAstro.b.moonRange,
        lang,
      })
      // Composite chart — 두 차트의 entity 톤(관계 자체).
      compositeChartBlock = formatCompositeChart({
        lang,
        chartA: compatAstro.a.chart,
        chartB: compatAstro.b.chart,
        nameA: nA,
        nameB: nB,
        timeUnknownA,
        timeUnknownB,
        cityUnknownA,
        cityUnknownB,
        moonRangeA: compatAstro.a.moonRange,
        moonRangeB: compatAstro.b.moonRange,
        friends: !love,
      })
    } catch (err) {
      astroFailed = true
      logger.warn('[compat counselor] astro synastry failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  } else if (sources.astro && person1Seed && person2Seed && input.withAstro) {
    // collectCompatAstroFacts 가 자기 catch 에서 null 을 돌려줬다(천체력 오류 등).
    astroFailed = true
  }

  // [Meta] 라인 — A/B 각자의 시간·도시 미상 플래그. 가려야 할 것(시주 · 앵글 · 하우스)은 포매터가 이미 뺐다.
  const metaLines: string[] = []
  ;[person1Seed, person2Seed].forEach((seed, i) => {
    if (!seed) return
    const label = i === 0 ? 'A' : 'B'
    const timeUnknown = i === 0 ? timeUnknownA : timeUnknownB
    const cityUnknown = i === 0 ? cityUnknownA : cityUnknownB
    // 시간 미상이면 년·월·일주가 출생일 24시간 안에서 바뀌는지(critic gap 1) — 바뀌면 다른 값과
    // 바뀌는 시각. 모든 줄은 정오 앵커 기둥을 쓴다.
    const alts =
      timeUnknown && sources.saju
        ? (() => {
            try {
              return natalPillarStability({
                birthDate: seed.date,
                gender: seed.gender,
                timeZone: seed.timeZone,
                longitude: seed.longitude,
              }).pillars.map((a) =>
                lang === 'en'
                  ? ` · ${a.pillar} pillar ${a.noon} (${formatPillarAlt(a, 'en')})`
                  : ` · ${({ year: '연', month: '월', day: '일' } as const)[a.pillar]}주 ${a.noon} (${formatPillarAlt(a, 'ko')})`
              )
            } catch {
              return []
            }
          })()
        : []
    metaLines.push(
      `[Meta] ${label}: timeUnknown=${timeUnknown}, cityUnknown=${cityUnknown}${alts.join('')}`
    )
  })
  const metaBlock = metaLines.join('\n')

  // 개별 신살 — 각자 타고난 self 신살 중 *cross 없는* personality 신살만 1인 1줄.
  const safeNameOf = (idx: number): string => {
    const raw = persons[idx]?.name
    return raw ? sanitizeForXmlTagBoundary(raw).slice(0, 120) : ''
  }
  const personalShinsalLines = [
    [safeNameOf(0) ? `A(${safeNameOf(0)})` : 'A', compatSaju?.a.shinsal] as const,
    [safeNameOf(1) ? `B(${safeNameOf(1)})` : 'B', compatSaju?.b.shinsal] as const,
  ]
    .map(([label, shinsal]) => formatPersonalShinsal(label, shinsal, lang, !love))
    .filter(Boolean)
  const personalShinsalBlock = personalShinsalLines.length
    ? `${lang === 'en' ? '[Personal sinsal (self)]' : '[개별 신살 (self)]'}\n${personalShinsalLines.join('\n')}`
    : ''

  // == Natal core == (C1) — 사람마다 네 기둥 · 태양 · 달 · ASC(마스크 규칙은 natalCoreLine).
  const coreLines = [person1Seed, person2Seed]
    .map((seed, i) => {
      if (!seed) return ''
      const timeUnknown = i === 0 ? timeUnknownA : timeUnknownB
      const cityUnknown = i === 0 ? cityUnknownA : cityUnknownB
      const sajuSide = compatSaju ? (i === 0 ? compatSaju.a : compatSaju.b) : null
      const astroSide = compatAstro ? (i === 0 ? compatAstro.a : compatAstro.b) : null
      return natalCoreLine({
        label: i === 0 ? 'A' : 'B',
        lang,
        pillars: sajuSide ? sajuSide.base.pillars : null,
        chart: astroSide?.chart ?? null,
        moonRange: astroSide?.moonRange ?? null,
        timeUnknown,
        placeUnreliable: isPlaceUnreliable({ timeUnknown, cityUnknown }),
      })
    })
    .filter(Boolean)
  const natalCoreBlock = coreLines.length
    ? `${lang === 'en' ? '== Natal core ==' : '== 본명 핵심 =='}\n${coreLines.join('\n')}`
    : ''

  // == Reading (decided in code) == — 판정은 코드가 내린다(엔진이 판단, LLM 은 표현). 총평은 무료 궁합
  // 페이지·차트 팝업(CompatChartModal → /api/compatibility/report)과 *같은* buildCompatReport 입력: 원본
  // natal(같은 calculateNatalChart·같은 캐시 키) + 년·월·일(·시) 기둥 + 시간/도시 미상 + 성별. 그래서 판정
  // 총점(페이지 큰 숫자 = headlineScore)과 판정 말이 페이지와 같다(compatVerdictTotal SSOT). 끄거나 실패한
  // 체계는 빠진다(scope). 점성 끌림·마찰 순위는 같은 natal·같은 마스크의 접촉 전부에서 고른다.
  // 만 18세가 안 된 사람이 있으면 싣지 않는다 — 무료 궁합의 친구 · 가족 풀이에도 점수가 없다.
  let codeVerdictBlock = ''
  if (!young && person1Seed && person2Seed && (compatSaju || compatAstro)) {
    try {
      const sajuSide = compatSaju && !sajuFailed ? compatSaju : null
      const astroSide = compatAstro && !astroFailed ? compatAstro : null
      const report = buildCompatReport({
        astroA: astroSide?.a.natal ?? null,
        astroB: astroSide?.b.natal ?? null,
        pillarsA: sajuSide?.a.synastryPillars ?? null,
        pillarsB: sajuSide?.b.synastryPillars ?? null,
        timeUnknownA,
        timeUnknownB,
        cityUnknownA,
        cityUnknownB,
        genderA: person1Seed.gender,
        genderB: person2Seed.gender,
        lang: normalizedLang,
      })
      const contacts = astroSide
        ? computeSynastryContacts(
            astroSide.a.natal,
            astroSide.b.natal,
            normalizedLang,
            isPlaceUnreliable({ timeUnknown: timeUnknownA, cityUnknown: cityUnknownA }),
            isPlaceUnreliable({ timeUnknown: timeUnknownB, cityUnknown: cityUnknownB })
          )
        : null
      const verdict = buildCompatCodeVerdict({
        report,
        contacts,
        lang: normalizedLang,
        scope: sajuSide && astroSide ? 'both' : sajuSide ? 'saju' : 'astro',
        nameA: safeNameOf(0),
        nameB: safeNameOf(1),
        genderA: person1Seed.gender,
        genderB: person2Seed.gender,
        pillarsA: sajuSide?.a.synastryPillars ?? null,
        pillarsB: sajuSide?.b.synastryPillars ?? null,
        timeUnknownA,
        timeUnknownB,
        yongsinA: sajuSide?.a.base.yongsin ?? null,
        yongsinB: sajuSide?.b.base.yongsin ?? null,
        love,
      })
      codeVerdictBlock = formatCompatCodeVerdict(verdict, normalizedLang)
    } catch (err) {
      logger.warn('[compat counselor] code verdict failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // 두 시기 블록(커플 해마다 · Timing)의 하루 캐시 키 — 출생 입력 · 보는 사람 tz 의 '오늘' · 어떤 사이인지.
  const today = ymdInTz(now, viewerTz)
  const blockKeyInput = (saju: boolean, astro: boolean) => {
    const seedOf = (seed: CompatContextSeed, timeUnknown: boolean, cityUnknown: boolean) => ({
      date: seed.date,
      time: seed.time,
      gender: seed.gender,
      sexUnknown: !!seed.source?.usedDefaultGender,
      timeZone: seed.timeZone,
      latitude: seed.latitude,
      longitude: seed.longitude,
      timeUnknown,
      cityUnknown,
    })
    return {
      lang: normalizedLang,
      saju,
      astro,
      love,
      married,
      a: seedOf(person1Seed!, timeUnknownA, cityUnknownA),
      b: seedOf(person2Seed!, timeUnknownB, cityUnknownB),
      viewerTz,
      localDate: today,
    }
  }

  // == COUPLE YEARS == · == COUPLE LOVE YEARS == — 10년 전 ~ 30년 뒤 두 사람 평생 지도의 사실을 해마다
  // 맞댄 표와, 그 표의 연애 신호로 매긴 해(coupleTimeline). 판정은 없다. 그 뒤의 == 계산이 고른 때 == 는 같은
  // 사실을 세어 좋은 때와 힘든 때를 코드가 고른 줄이다(couplePickedTimes, 연인으로 읽는 두 어른에게만). 해마다
  // 하우스 스캔이 무거워 하루 캐시에 두고, 이름은 캐시에서 꺼낸 뒤에 채운다.
  let coupleYearsBlock = ''
  const yearSources = {
    saju: !!compatSaju && !sajuFailed,
    astro: !!compatAstro && !astroFailed,
  }
  if (person1Seed && person2Seed && (yearSources.saju || yearSources.astro)) {
    const lifePerson = (seed: CompatContextSeed, timeUnknown: boolean, cityUnknown: boolean) => ({
      birthDate: seed.date,
      birthTime: seed.time,
      gender: seed.gender,
      timeZone: seed.timeZone,
      latitude: seed.latitude,
      longitude: seed.longitude,
      birthTimeUnknown: timeUnknown,
      birthCityUnknown: cityUnknown,
    })
    const a = lifePerson(person1Seed, timeUnknownA, cityUnknownA)
    const b = lifePerson(person2Seed, timeUnknownB, cityUnknownB)
    const key = compatYearsCacheKey(blockKeyInput(yearSources.saju, yearSources.astro))
    try {
      coupleYearsBlock = await cachedCompatBlock(key, async () => {
        const table = await buildCoupleYears({
          a: { ...a, chart: compatAstro?.a.chart },
          b: { ...b, chart: compatAstro?.b.chart },
          now,
          sources: yearSources,
        })
        const text = [
          formatCoupleYears(table, normalizedLang, { love }),
          love ? formatCoupleLoveYears(table, today, normalizedLang) : '',
          love
            ? formatCouplePickedTimes(table, today, viewerTz, normalizedLang, {
                sexUnknown: { A: sexUnknownA, B: sexUnknownB },
                married,
              })
            : '',
        ]
          .filter(Boolean)
          .join('\n')
        return { text, degraded: coupleYearsDegraded(table) }
      })
      coupleYearsBlock = withCoupleNames(
        coupleYearsBlock,
        [safeNameOf(0), safeNameOf(1)],
        normalizedLang
      )
    } catch (err) {
      logger.warn('[compat counselor] couple years failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // 성별을 받지 못한 사람 — 대운과 배우자 십성은 기본값으로 센 것이라 사실로 읽지 않게 한 줄(사주가 있을 때만).
  const sexUnknownNotices = compatSaju
    ? [...(sexUnknownA ? ['A'] : []), ...(sexUnknownB ? ['B'] : [])]
        .map((who) => sexUnknownLine(normalizedLang, { who, love }))
        .join('\n')
    : ''
  // 각 블록은 빈 string 일 수 있어 filter(Boolean) 으로 거른다.
  const cachedUserContextRaw = [
    codeVerdictBlock,
    lang === 'en' ? `== Participants ==` : `== 참여자 정보 ==`,
    personsInfo,
    under18Line(normalizedLang, young, persons.length),
    metaBlock,
    natalCoreBlock,
    personalShinsalBlock,
    sajuSynastryBlock,
    astroSynastryBlock,
    compositeChartBlock,
    coupleYearsBlock,
    timeUnknownNotices,
    sexUnknownNotices,
  ]
    .filter(Boolean)
    .join('\n')
  // KO: 데이터 블록에 남은 영어 구조 태그(cross/[CRITICAL]/Composite 등)를 한글로.
  const stable = lang === 'ko' ? koStructuralLabels(cachedUserContextRaw) : cachedUserContextRaw

  // == Timing == (C2–C7) — 날짜 의존 블록은 맨 끝(안정 prefix 뒤). 하루 단위 캐시.
  let timing = ''
  let skyDetail = ''
  if (person1Seed && person2Seed) {
    const withAstroTiming = sources.astro && input.withAstro && !!compatAstro
    const key = compatTimingCacheKey(blockKeyInput(!!compatSaju, withAstroTiming))
    const personOf = (i: 0 | 1) => {
      const seed = i === 0 ? person1Seed : person2Seed
      const timeUnknown = i === 0 ? timeUnknownA : timeUnknownB
      const cityUnknown = i === 0 ? cityUnknownA : cityUnknownB
      const sajuSide = compatSaju ? (i === 0 ? compatSaju.a : compatSaju.b) : null
      const astroSide =
        withAstroTiming && compatAstro ? (i === 0 ? compatAstro.a : compatAstro.b) : null
      return {
        label: i === 0 ? 'A' : 'B',
        birthDate: seed.date,
        birthTz: seed.timeZone,
        gender: seed.gender,
        sajuLongitude: seed.longitude,
        timeUnknown,
        placeUnreliable: isPlaceUnreliable({ timeUnknown, cityUnknown }),
        saju: sajuSide?.base ?? null,
        astro: astroSide
          ? { chart: astroSide.chart, latitude: astroSide.latitude, longitude: astroSide.longitude }
          : null,
      }
    }
    try {
      const cached = await cachedCompatBlock(key, async () => {
        const r = await buildCompatTiming({
          persons: [personOf(0), personOf(1)],
          viewerTz,
          now,
          lang,
          love,
        })
        // KO: 트랜짓 마커 (t) 등 남은 구조 표기를 운명상담사 KO 와 같은 한글로.
        if (lang !== 'ko') return r
        return {
          ...r,
          text: koStructuralLabels(r.text),
          ...(r.skyDetail ? { skyDetail: koStructuralLabels(r.skyDetail) } : {}),
        }
      })
      const parts = splitSkyDetail(cached)
      timing = parts.text
      if (parts.skyDetail)
        skyDetail = `${lang === 'ko' ? '== 행성 자세히 (식 · 트랜짓 · 정확각) ==' : '== Planets in detail (eclipses, transits, exact dates) =='}\n${parts.skyDetail}`
    } catch (err) {
      logger.warn('[compat counselor] timing block failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  const cachedUserContext = timing ? `${stable}\n${timing}` : stable
  const unavailable: Array<'saju' | 'astro'> = [
    ...(sajuFailed ? (['saju'] as const) : []),
    ...(astroFailed ? (['astro'] as const) : []),
  ]
  return {
    stable,
    timing,
    cachedUserContext,
    ...(skyDetail ? { skyDetail } : {}),
    ...(unavailable.length ? { unavailable } : {}),
  }
}
