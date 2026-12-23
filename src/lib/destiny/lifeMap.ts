/**
 * 평생 지도(LIFE MAP) — 한 사람의 평생 날짜 재료(순수, 시계 없음 — now 주입).
 *
 *   - 대운 열 칸마다: 나이·시작~끝 날짜·간지·십성·엔진 판정·삶의 영역 표시·연애 신호와, 그 10년
 *     안에 드는 점성 생애 마디(정확 순간이 있는 것만 — calculateOuterPlanetMilestones).
 *   - 해마다 표(기본 10년 전~30년 뒤): 세운 간지·판정·영역·연애 신호(배우자 별·일지 합·일지 충·
 *     도화)와, 출생 시각·장소를 알 때 목성·토성이 그해 지나는 본명 하우스.
 *   - 그해 달마다(buildYearDetail): 질문이 12개월 창 밖의 해를 물을 때 그해 달 12줄(향후 월운과
 *     같은 칸).
 *
 * 새 판정은 없다 — 대운·세운·월운 줄과 같은 monthRelations → judgeLuckRelations · areaTouches ·
 * isPartnerSign(monthJudgment). 상담사(운명)는 stable 블록에, 궁합은 두 사람 각각에 같은 함수를
 * 쓴다(buildLifeMap 은 한 사람 단위).
 *
 * 글로 옮길 때 { facts: true } 면 판정·영역 표시 대신 계산된 사실(오는 기운과 역할 · 원국 관계 ·
 * 연애 신호 — periodFacts)만 적는다. 운명 상담사가 이 꼴을 쓴다: 저울질은 모델의 몫이다.
 */
import { collectSajuFacts, type SajuFacts } from '@/lib/destiny/sajuFacts'
import { daeunWindows, monthWindows, yearWindows } from '@/lib/calendar-engine/periodPillars'
import { monthRelations, monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import {
  TONE_WORD,
  areaTouches,
  formatLuckJudgment,
  judgeLuckRelations,
  type AreaTouch,
  type LuckTone,
} from '@/lib/destiny/monthJudgment'
import { formatRelationTokens, noRelationLabel, tenGodsPair } from '@/lib/destiny/relationTokens'
import {
  formatPeriodFacts,
  loveSignsOf,
  natalPillarsLabel,
  periodNatalOf,
  type LoveSign,
  type PeriodNatal,
} from '@/lib/destiny/periodFacts'
import { DAEUN_SPAN_YEARS, DAEUN_TROPICAL_YEAR_DAYS } from '@/lib/saju/daeunAge'
import { addDaysYmd, ymdInTz } from '@/lib/destiny/fullDate'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { calculateOuterPlanetMilestones } from '@/lib/calendar-engine/lifecycle/outerMilestones'
import type { AstroLifecycleEventKind } from '@/lib/calendar-engine/lifecycle/astroLifecycle'
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import {
  extractSwissLongitude,
  findHouseForLongitude,
  getPlanetList,
  getSwissEphFlags,
  throwIfSwissEphError,
} from '@/lib/astrology/foundation/shared'
import type { Chart } from '@/lib/astrology/foundation/types'
import type { NatalStemBranchPillars } from '@/lib/saju/currentUnse'
import type { Area } from '@/lib/destiny/yearReport/areas'
import { logger } from '@/lib/logger'

type Locale = 'ko' | 'en'

/** 한 사람의 출생 입력 — 상담사 캐시 레이어가 정규화한 값(시간 미상이면 정오 앵커). */
export interface LifeMapPerson {
  /** 민용 양력 'YYYY-MM-DD'. */
  birthDate: string
  /** 'HH:MM' — 미상이면 정오 앵커. */
  birthTime: string
  gender: 'male' | 'female'
  /** 출생 IANA 타임존(이미 resolve 된 값) — 모든 날짜가 이 존의 민용 날짜. */
  timeZone: string
  latitude: number
  longitude: number
  birthTimeUnknown?: boolean
  birthCityUnknown?: boolean
}

export interface LifeMapOptions {
  /** '지금' — 해마다 표의 창(올해 기준)과 대운 목록 길이. 기본 호출 시점. */
  now?: Date
  /** 사주·점성 중 무엇을 싣나(기본 둘 다). */
  sources?: { saju?: boolean; astro?: boolean }
  /** 해마다 표 — 올해 기준 몇 년 전부터(기본 10). */
  yearsBack?: number
  /** 해마다 표 — 올해 기준 몇 년 뒤까지(기본 30). */
  yearsAhead?: number
  /** 이미 계산한 본명 차트(toChart(..., { withMeta: true })) — 없으면 새로 계산. */
  chart?: Chart
}

/** 연애 신호 — partner 배우자 별 · tie 일지 합(육합·삼합) · shake 일지 충 · charm 도화. */
export type { LoveSign }

export interface LifeVerdict {
  tone: LuckTone
  /** 운 지지가 일주 공망 — 시작보다 이어 가기. */
  voidHit: boolean
  /** 영역별 표시(monthJudgment.areaTouches). */
  areas: Partial<Record<Area, AreaTouch>>
  love: LoveSign[]
}

export interface LifeMilestone {
  kind: AstroLifecycleEventKind
  /** 첫 정확 통과의 출생 tz 날짜. */
  exact: string
  /** 같은 묶음의 마지막 정확 통과(한 번이면 exact 와 같다). */
  lastExact: string
  /** 정렬용 — 첫 통과 순간(ms). */
  at: number
}

export interface LifeCycle {
  startAge: number
  endAge: number
  /** 이 대운이 여는 날(엔진 정밀 순간의 날짜, 없으면 시작 나이 생일). */
  from: string
  /** 다음 대운 전날. */
  through: string
  stem: string
  branch: string
  verdict: LifeVerdict
  milestones: LifeMilestone[]
}

export interface LifeYear {
  /** 사주 해(입춘~) — 점성만이면 달력 해. */
  year: number
  /** 그해 생일에 되는 만 나이. */
  age: number
  from: string
  through: string
  /** 사주가 있을 때만. */
  stem?: string
  branch?: string
  verdict?: LifeVerdict
  /** 출생 시각·장소를 알 때만 — 그해 목성·토성이 지나는 본명 하우스(진행 순). */
  jupiter?: number[]
  saturn?: number[]
}

/** 하우스를 싣지 못한 까닭 — ok 면 실었다. */
export type LifeHouseStatus = 'ok' | 'time-unknown' | 'place-unknown' | 'unavailable' | 'off'

export interface LifeMap {
  sources: { saju: boolean; astro: boolean }
  /** 일간(십성 기준) — 사주가 없으면 null. */
  dayStem: string | null
  /** 사실만 적는 꼴({ facts: true })이 읽는 본명 재료 — 사주가 있을 때만. */
  period?: PeriodNatal
  /** 대운 칸(사주가 있을 때만). */
  cycles: LifeCycle[]
  /** 생애 마디 전부(점성이 있을 때만) — 대운 칸 밖(첫 대운 전 등)의 것도 여기엔 남는다. */
  milestones: LifeMilestone[]
  years: LifeYear[]
  houses: LifeHouseStatus
}

// ─── 사주 본명 재료(대운·세운·월운 줄과 같은 값) ───────────────────────────────────────────────

interface SajuNatal {
  facts: SajuFacts
  natalSB: NatalStemBranchPillars
  includeHour: boolean
  voidBranches: string[]
  day: string
  dayBranch: string
}

function sajuNatalOf(p: LifeMapPerson, now: Date): SajuNatal {
  return natalOfFacts(
    collectSajuFacts({
      birthDate: p.birthDate,
      birthTime: p.birthTime,
      birthTimeUnknown: p.birthTimeUnknown,
      gender: p.gender,
      timezone: p.timeZone,
      longitude: p.longitude,
      now,
    })
  )
}

function natalOfFacts(facts: SajuFacts): SajuNatal {
  const P = facts.pillars
  return {
    facts,
    natalSB: {
      year: { stem: P.year.stem, branch: P.year.branch },
      month: { stem: P.month.stem, branch: P.month.branch },
      day: { stem: P.day.stem, branch: P.day.branch },
      // 시간 미상이면 시주 없음 — 시주 관계는 만들지 않는다(CONVENTIONS §5).
      time: P.time ? { stem: P.time.stem, branch: P.time.branch } : null,
    },
    includeHour: !!P.time,
    voidBranches: facts.gongmang.length === 2 ? facts.gongmang : [],
    day: P.day.stem,
    dayBranch: P.day.branch,
  }
}

const relsOf = (n: SajuNatal, stem: string, branch: string) =>
  monthRelations(
    n.natalSB,
    { stem, branch },
    { includeHour: n.includeHour, voidBranches: n.voidBranches }
  )

/** 운 간지 하나의 판정 — 대운·세운 줄의 judgeTail 과 같은 관계·같은 무게. */
function verdictOf(n: SajuNatal, stem: string, branch: string, gender: string): LifeVerdict {
  const rels = relsOf(n, stem, branch)
  const j = judgeLuckRelations(rels, 'en')
  const love = loveSignsOf({ dayStem: n.day, dayBranch: n.dayBranch, gender }, stem, branch, rels)
  return { tone: j.tone, voidHit: j.voidHit, areas: areaTouches(rels), love }
}

/**
 * 이미 모은 사주 facts 로 만든 운 판정기 — 평생 지도의 대운·세운 줄과 *같은* verdictOf. 궁합 커플 표
 * (coupleTimeline)가 두 사람의 세운·월운에 같은 판정을 쓰도록 연다. 순수(시계 없음).
 */
export function lifeVerdictJudge(
  facts: SajuFacts,
  gender: 'male' | 'female'
): { dayStem: string; dayBranch: string; judge: (stem: string, branch: string) => LifeVerdict } {
  const n = natalOfFacts(facts)
  return {
    dayStem: n.day,
    dayBranch: n.dayBranch,
    judge: (stem, branch) => verdictOf(n, stem, branch, gender),
  }
}

// ─── 점성: 생애 마디 · 목성/토성 하우스 ─────────────────────────────────────────────────────

async function milestonesOf(
  p: LifeMapPerson,
  now: Date,
  chart: Chart | undefined
): Promise<{ list: LifeMilestone[]; chart: Chart | undefined }> {
  const natal = await buildNatalContext(
    {
      birthDate: p.birthDate,
      birthTime: p.birthTime,
      gender: p.gender,
      latitude: p.latitude,
      longitude: p.longitude,
      timeZone: p.timeZone,
      birthTimeUnknown: p.birthTimeUnknown,
      birthCityUnknown: p.birthCityUnknown,
      now,
    },
    chart ? { astroChart: chart } : {}
  )
  const ms = await calculateOuterPlanetMilestones(natal)
  const list = ms
    // 진행 달 회귀는 출생 시각에 기댄다 — 상담사 생애주기 줄과 같은 규칙.
    .filter((m) => !(p.birthTimeUnknown && m.kind === 'progressed_lunar_1'))
    .map((m) => ({
      kind: m.kind,
      exact: m.exactDateISO,
      lastExact: ymdInTz(new Date(m.lastExactAt), p.timeZone),
      at: Date.parse(m.exactAt),
    }))
    .sort((a, b) => a.at - b.at)
  return { list, chart: chart ?? natal.astro?.chart }
}

const HOUSE_STEP_DAYS = 5
const jdOfMs = (ms: number) => ms / 86_400_000 + 2440587.5

/** 하우스 묶음을 진행 순으로 — 연속한 칸이면 앞 칸이 목록에 없는 칸부터(역행 왕복도 한 번씩). */
function forwardOrder(set: Set<number>): number[] {
  const hs = [...set]
  if (hs.length <= 1) return hs
  const start = hs.find((h) => !set.has(h === 1 ? 12 : h - 1)) ?? Math.min(...hs)
  const out: number[] = []
  for (let k = 0, h = start; k < 12 && out.length < hs.length; k++, h = h === 12 ? 1 : h + 1)
    if (set.has(h)) out.push(h)
  return out
}

/** [from, through] 동안 목성·토성이 지나는 본명 하우스(5일 표본 + 끝날). */
function planetHouses(
  chart: Chart,
  from: string,
  through: string
): { jupiter: number[]; saturn: number[] } {
  const swe = getSwisseph()
  const flags = getSwissEphFlags()
  const ids = getPlanetList()
  const fromMs = Date.parse(`${from}T12:00:00Z`)
  const toMs = Date.parse(`${through}T12:00:00Z`)
  const seen = { Jupiter: new Set<number>(), Saturn: new Set<number>() }
  const sample = (ms: number) => {
    for (const name of ['Jupiter', 'Saturn'] as const) {
      const res = swe.swe_calc_ut(jdOfMs(ms), ids[name], flags)
      throwIfSwissEphError(res, `${name} longitude`)
      const h = findHouseForLongitude(extractSwissLongitude(res), chart.houses)
      if (h > 0) seen[name].add(h)
    }
  }
  for (let ms = fromMs; ms < toMs; ms += HOUSE_STEP_DAYS * 86_400_000) sample(ms)
  sample(toMs)
  return { jupiter: forwardOrder(seen.Jupiter), saturn: forwardOrder(seen.Saturn) }
}

// ─── 빌더 ──────────────────────────────────────────────────────────────────────────────

/**
 * 한 사람의 평생 지도(순수 — 시계는 opts.now 로만). 점성 계산이 실패하면 그 부분(마디·하우스)만
 * 빠지고 warn 을 남긴다; 사주 실패는 throw(호출자가 그 블록을 뺀다).
 */
export async function buildLifeMap(
  person: LifeMapPerson,
  opts: LifeMapOptions = {}
): Promise<LifeMap> {
  const now = opts.now ?? new Date()
  const sources = { saju: opts.sources?.saju !== false, astro: opts.sources?.astro !== false }
  const tz = person.timeZone
  const [bY, bM, bD] = person.birthDate.split('-').map(Number)
  const thisYear = Number(ymdInTz(now, tz).slice(0, 4))
  const firstYear = Math.max(bY, thisYear - (opts.yearsBack ?? 10))
  const lastYear = thisYear + (opts.yearsAhead ?? 30)

  // ── 점성: 마디 + 하우스에 쓸 차트 ──
  let milestones: LifeMilestone[] = []
  let chart: Chart | undefined = opts.chart
  let houses: LifeHouseStatus = sources.astro ? 'ok' : 'off'
  if (sources.astro) {
    try {
      const got = await milestonesOf(person, now, opts.chart)
      milestones = got.list
      chart = got.chart
    } catch (err) {
      logger.warn('[lifeMap] life milestones unavailable', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
    if (person.birthTimeUnknown) houses = 'time-unknown'
    else if (person.birthCityUnknown) houses = 'place-unknown'
    else if (!chart?.houses?.length) houses = 'unavailable'
  }

  // ── 사주: 대운 칸 ──
  const saju = sources.saju ? sajuNatalOf(person, now) : null
  const cycles: LifeCycle[] = []
  if (saju) {
    const dlist = saju.facts.daeun.list
    const daeunSrc = {
      input: { year: bY, month: bM, date: bD },
      saju: {
        daeun: dlist.map((d) => ({
          startAge: d.age,
          stem: d.heavenlyStem,
          branch: d.earthlyBranch,
        })),
      },
    }
    const lastAge = dlist.length ? dlist[dlist.length - 1].age + DAEUN_SPAN_YEARS : 0
    const windows = daeunWindows(daeunSrc, {
      start: person.birthDate,
      end: `${bY + lastAge}-12-31`,
    })
    // 바뀌는 날 — 엔진의 첫 대운 정밀 순간 + 10년 × k(상담사 'daeun now' 줄과 같은 날짜).
    const rawDw = saju.facts._raw?.daeWoon
    const startAtMs =
      typeof rawDw?.startAtMs === 'number' && Number.isFinite(rawDw.startAtMs)
        ? rawDw.startAtMs
        : null
    const precise = (age: number): string | null => {
      if (startAtMs === null || typeof rawDw?.startAge !== 'number') return null
      const k = (age - rawDw.startAge) / DAEUN_SPAN_YEARS
      if (!Number.isInteger(k) || k < 0) return null
      return ymdInTz(
        new Date(startAtMs + k * DAEUN_SPAN_YEARS * DAEUN_TROPICAL_YEAR_DAYS * 86_400_000),
        tz
      )
    }
    for (const d of dlist) {
      const w = windows.find((x) => x.startAge === d.age)
      const from = precise(d.age) ?? w?.startDate
      const nextFrom = precise(d.age + DAEUN_SPAN_YEARS)
      const through = nextFrom ? addDaysYmd(nextFrom, -1) : w?.endDate
      if (!from || !through) continue
      cycles.push({
        startAge: d.age,
        endAge: d.age + DAEUN_SPAN_YEARS - 1,
        from,
        through,
        stem: d.heavenlyStem,
        branch: d.earthlyBranch,
        verdict: verdictOf(saju, d.heavenlyStem, d.earthlyBranch, person.gender),
        milestones: milestones.filter((m) => from <= m.exact && m.exact <= through),
      })
    }
  }

  // ── 해마다 표 ──
  const years: LifeYear[] = []
  const housesOk = houses === 'ok' && !!chart
  if (saju) {
    const ws = yearWindows({ start: `${firstYear}-03-01`, end: `${lastYear}-03-01` }, tz)
      .filter((w) => w.sajuYear >= firstYear && w.sajuYear <= lastYear)
      .sort((a, b) => a.sajuYear - b.sajuYear)
    for (const w of ws) {
      years.push({
        year: w.sajuYear,
        age: w.sajuYear - bY,
        from: w.startDate,
        through: w.endDate,
        stem: w.stem,
        branch: w.branch,
        verdict: verdictOf(saju, w.stem, w.branch, person.gender),
      })
    }
  } else if (housesOk) {
    for (let y = firstYear; y <= lastYear; y++)
      years.push({ year: y, age: y - bY, from: `${y}-01-01`, through: `${y}-12-31` })
  }
  if (housesOk && chart) {
    try {
      for (const y of years) Object.assign(y, planetHouses(chart, y.from, y.through))
    } catch (err) {
      houses = 'unavailable'
      for (const y of years) {
        delete y.jupiter
        delete y.saturn
      }
      logger.warn('[lifeMap] Jupiter/Saturn houses unavailable', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  // 점성만인데 하우스를 못 실으면 해마다 표는 비운다(줄마다 나이만 남는 표는 뜻이 없다).
  const keptYears = saju || houses === 'ok' ? years : []

  return {
    sources,
    dayStem: saju?.day ?? null,
    ...(saju ? { period: periodNatalOf(saju.facts, person.gender) } : {}),
    cycles,
    milestones,
    years: keptYears,
    houses,
  }
}

// ─── 포맷 ──────────────────────────────────────────────────────────────────────────────

const AREA_ORDER: readonly Area[] = ['people', 'work', 'home', 'you', 'making']
export const AREA_SHORT: Record<Area, { en: string; ko: string }> = {
  people: { en: 'love', ko: '연애' },
  work: { en: 'work', ko: '일' },
  home: { en: 'home', ko: '집' },
  you: { en: 'self', ko: '나 자신' },
  making: { en: 'ideas', ko: '계획' },
}
export const MARK_SIGN = { warmth: '+', friction: '-', mixed: '±' } as const
export const LOVE_WORD: Record<LoveSign, { en: string; ko: string }> = {
  partner: { en: 'partner', ko: '배우자 별' },
  tie: { en: 'tie', ko: '일지 합' },
  shake: { en: 'shake', ko: '일지 충' },
  charm: { en: 'charm', ko: '도화' },
}

/** 생애 마디 이름과 한 줄 뜻(쉬운 말). */
const MILESTONE_WORD: Record<
  AstroLifecycleEventKind,
  { en: [string, string]; ko: [string, string] }
> = {
  jupiter_return_1: {
    en: ['first Jupiter return', 'a wider world opens up'],
    ko: ['첫 목성 회귀', '세상이 한 뼘 넓어짐'],
  },
  jupiter_return_2: {
    en: ['second Jupiter return', 'a first grip on the bigger picture of your path'],
    ko: ['두 번째 목성 회귀', '내 길의 큰 그림을 처음 손에 쥠'],
  },
  jupiter_return_3: {
    en: ['third Jupiter return', 'a last big widening before midlife'],
    ko: ['세 번째 목성 회귀', '중년 전 마지막 큰 확장'],
  },
  jupiter_return_5: {
    en: ['fifth Jupiter return', 'the second half of life opens'],
    ko: ['다섯 번째 목성 회귀', '후반 인생의 첫 장이 열림'],
  },
  saturn_return_1: {
    en: ['first Saturn return', 'adult weight; what you build now has to hold'],
    ko: ['첫 토성 회귀', '어른의 무게, 지금 짓는 것이 버텨야 함'],
  },
  saturn_return_2: {
    en: ['second Saturn return', 'deciding what to keep and what to leave behind'],
    ko: ['두 번째 토성 회귀', '남길 것과 내려놓을 것을 정함'],
  },
  progressed_lunar_1: {
    en: ['progressed Moon return', 'one emotional chapter closes and a new one starts'],
    ko: ['진행 달 회귀', '감정의 한 장이 닫히고 새 장이 열림'],
  },
  pluto_square_pluto: {
    en: ['Pluto square Pluto', 'deep change in who you are'],
    ko: ['명왕성 사각', '깊은 곳의 나를 다시 짬'],
  },
  uranus_opposition: {
    en: ['Uranus opposition', 'a midlife wake-up; what is not really you breaks open'],
    ko: ['천왕성 대립', '중년의 각성, 나답지 않은 길이 깨짐'],
  },
  neptune_square: {
    en: ['Neptune square', 'meaning and illusions get tested'],
    ko: ['해왕성 사각', '의미와 환상이 시험받음'],
  },
  chiron_return: {
    en: ['Chiron return', 'an old hurt turns into the power to help'],
    ko: ['카이런 회귀', '오랜 상처가 돌보는 힘으로 바뀜'],
  },
  uranus_return: {
    en: ['Uranus return', 'a lifetime of going your own way comes full circle'],
    ko: ['천왕성 회귀', '평생의 자유가 한 바퀴를 돎'],
  },
}

/** 'pressing love- work+ · partner, charm' / '버거움 연애- 일+ · 배우자 별, 도화'. */
function verdictText(v: LifeVerdict, locale: Locale): string {
  const areas = AREA_ORDER.filter((a) => v.areas[a]).map(
    (a) => `${AREA_SHORT[a][locale]}${MARK_SIGN[v.areas[a]!.mark]}`
  )
  const head = [TONE_WORD[v.tone][locale], ...areas].join(' ')
  const weak = v.voidHit ? (locale === 'ko' ? ', 새 시작 약함' : ', weak start') : ''
  const love = v.love.length ? ` · ${v.love.map((s) => LOVE_WORD[s][locale]).join(', ')}` : ''
  return `${head}${weak}${love}`
}

function milestoneText(m: LifeMilestone, locale: Locale): string {
  const [name, meaning] = MILESTONE_WORD[m.kind][locale]
  const last =
    m.lastExact !== m.exact
      ? locale === 'ko'
        ? ` (마지막 통과 ${m.lastExact})`
        : ` (last pass ${m.lastExact})`
      : ''
  return `${m.exact} ${name}${last}: ${meaning}`
}

/** spelled — KO 를 '목성5 토성12'로 적는다('목·토'가 같은 줄의 오행 이름과 섞이지 않게). */
const housesText = (y: LifeYear, locale: Locale, spelled: boolean): string => {
  if (!y.jupiter?.length && !y.saturn?.length) return ''
  const [j, s] = locale === 'ko' ? (spelled ? ['목성', '토성'] : ['목', '토']) : ['J', 'S']
  const part = (lab: string, hs?: number[]) => (hs?.length ? `${lab}${hs.join('→')}` : '')
  return [part(j, y.jupiter), part(s, y.saturn)].filter(Boolean).join(' ')
}

function houseNote(status: LifeHouseStatus, locale: Locale): string {
  if (status === 'time-unknown')
    return locale === 'ko' ? '(출생 시각 미상: 하우스 없음)' : '(birth time unknown: no houses)'
  if (status === 'place-unknown')
    return locale === 'ko' ? '(출생지 미상: 하우스 없음)' : '(birth place unknown: no houses)'
  if (status === 'unavailable')
    return locale === 'ko' ? '(하우스 계산 실패: 하우스 없음)' : '(houses unavailable)'
  return ''
}

/** 글 꼴 — facts 면 판정·영역 표시 없이 계산된 사실만(periodFacts). 기본은 판정이 있는 꼴. */
export interface LifeMapFormatOptions {
  facts?: boolean
}

/**
 * 평생 지도 → 상담 데이터 텍스트. 둘 다: '## LIFE MAP'(대운 + 마디) + '## YEAR TABLE'. 사주만: 마디
 * 없이. 점성만: '## LIFE MILESTONES' + 하우스만의 '## YEAR TABLE'(하우스를 못 실으면 표 없음).
 */
export function formatLifeMap(
  map: LifeMap,
  locale: Locale,
  opts: LifeMapFormatOptions = {}
): string {
  const ko = locale === 'ko'
  // 사실만 꼴 — 사주 줄이 있을 때만 다르다(점성 줄엔 원래 판정이 없다).
  const period = opts.facts ? map.period : undefined
  const out: string[] = []
  const astroMarks = map.sources.astro && map.houses === 'ok'
  if (map.sources.saju && map.cycles.length) {
    const ms = map.sources.astro
      ? ko
        ? '; > = 생애 마디(정확한 날짜: 뜻)'
        : '; > = a life milestone (exact date: meaning)'
      : ''
    if (period)
      out.push(
        ko
          ? `## 평생 흐름 (대운마다: 나이, 시작~끝, 간지(십성): 오는 기운(천간/지지, 이 차트에서의 역할) · 원국 ${natalPillarsLabel(period.includeHour, locale)} 관계 · 연애 신호${ms})`
          : `## LIFE MAP (ten-year cycles: ages, from~through, pillar (ten gods): elements it brings (stem/branch, each with its role in this chart) · relations to natal ${natalPillarsLabel(period.includeHour, locale)} · love signs${ms})`
      )
    else
      out.push(
        ko
          ? `## 평생 흐름 (대운마다: 나이, 시작~끝, 간지(십성), 판정; + 온기 - 마찰 ± 섞임: 연애(와 인간관계), 일, 집(과 가족), 나 자신, 계획(과 창작); 연애 신호는 해마다 표와 같음${ms})`
          : `## LIFE MAP (ten-year cycles: ages, from~through, pillar (ten gods), verdict; + warmth - friction ± mixed in love (and people), work, home (and family), self (your own pace), ideas (and creative work); love signs as in YEAR TABLE${ms})`
      )
    for (const c of map.cycles) {
      const ages = ko ? `${c.startAge}~${c.endAge}세` : `${c.startAge}~${c.endAge}`
      const text = period
        ? formatPeriodFacts(period, c.stem, c.branch, locale, { brief: true })
        : verdictText(c.verdict, locale)
      out.push(
        `${ages} ${c.from}~${c.through} ${c.stem}${c.branch} (${tenGodsPair(map.dayStem ?? '', c.stem, c.branch, locale)}): ${text}`
      )
      for (const m of c.milestones) out.push(`  > ${milestoneText(m, locale)}`)
    }
    // 첫 대운 전(또는 마지막 칸 뒤)의 마디 — 대운 칸에 들지 않은 것.
    const placed = new Set(map.cycles.flatMap((c) => c.milestones))
    const loose = map.milestones.filter((m) => !placed.has(m))
    if (map.sources.astro && loose.length) {
      out.push(ko ? '대운 밖의 생애 마디:' : 'life milestones outside the cycles:')
      for (const m of loose) out.push(`  > ${milestoneText(m, locale)}`)
    }
  } else if (!map.sources.saju && map.milestones.length) {
    out.push(
      ko
        ? '## 생애 마디 (큰 지나감마다 정확한 날짜와 뜻)'
        : '## LIFE MILESTONES (each big passage on its exact date, with what it means)'
    )
    for (const m of map.milestones) out.push(milestoneText(m, locale))
  }

  if (map.years.length) {
    if (out.length) out.push('')
    const js = astroMarks
      ? ko
        ? `; ${period ? '목성/토성 숫자 = 그 행성이' : '목/토 = 목성·토성이'} 지나는 본명 하우스`
        : '; J/S = natal houses Jupiter/Saturn pass through'
      : ''
    if (period) {
      out.push(
        ko
          ? `## 해마다 (사주 해, 입춘(2월 초)부터; 간지, 그해 되는 만 나이, (십성); 나머지 칸은 평생 흐름과 같음${js})`
          : `## YEAR TABLE (saju years from Ipchun, early February; pillar, age reached that year, (ten gods); the rest as in LIFE MAP${js})`
      )
    } else if (map.sources.saju) {
      out.push(
        ko
          ? `## 해마다 (사주 해, 입춘(2월 초)부터; 그해 되는 만 나이; 판정은 평생 흐름과 같음; 연애 신호: 배우자 별, 일지 합 = 배우자 자리를 묶음, 일지 충 = 그 자리를 흔듦, 도화 = 끌림${js})`
          : `## YEAR TABLE (saju years from Ipchun, early February; age reached that year; verdict as in LIFE MAP; love signs: partner = a partner sign, tie = binds the spouse seat, shake = clashes with it, charm = peach blossom, attraction${js})`
      )
    } else {
      out.push(
        ko
          ? `## 해마다 (달력 해; 그해 되는 만 나이${js})`
          : `## YEAR TABLE (calendar years; age reached that year${js})`
      )
    }
    const note = map.sources.astro ? houseNote(map.houses, locale) : ''
    if (note) out.push(note)
    for (const y of map.years) {
      const age = ko ? `${y.age}세` : String(y.age)
      const gz = y.stem && y.branch ? ` ${y.stem}${y.branch}` : ''
      const v =
        period && y.stem && y.branch
          ? ` (${tenGodsPair(period.dayStem, y.stem, y.branch, locale)}): ${formatPeriodFacts(period, y.stem, y.branch, locale, { brief: true })}`
          : y.verdict
            ? ` ${verdictText(y.verdict, locale)}`
            : ''
      const h = housesText(y, locale, !!period)
      out.push(`${y.year}${gz} ${age}${v}${h ? `${v ? ' ·' : ''} ${h}` : ''}`)
    }
  } else if (map.sources.astro && !map.sources.saju) {
    const note = houseNote(map.houses, locale)
    if (note) out.push(ko ? `해마다 표 없음 ${note}` : `no year table ${note}`)
  }
  return out.join('\n')
}

// ─── 그해 달마다(질문이 12개월 창 밖의 해를 물을 때) ────────────────────────────────────────

/**
 * 그해(달력 해)에 시작하는 월주 12줄 — ## MONTHS AHEAD 와 같은 칸: 시작일 · 월주 (십성): [판정]
 * 원국 관계. 앞에 그 사주 해 한 줄(세운 판정). 사주가 없으면 ''. opts.facts 면 판정 대신 사실만
 * (오는 기운 · 원국 관계 · 연애 신호 — 상담사 월운 줄과 같은 칸).
 */
export function buildYearDetail(
  person: LifeMapPerson,
  year: number,
  locale: Locale,
  now: Date = new Date(),
  opts: LifeMapFormatOptions = {}
): string {
  const n = sajuNatalOf(person, now)
  const tz = person.timeZone
  const ko = locale === 'ko'
  const period = opts.facts ? periodNatalOf(n.facts, person.gender) : null
  const judge = (stem: string, branch: string) =>
    formatLuckJudgment(judgeLuckRelations(relsOf(n, stem, branch), locale), locale)
  const relTail = (stem: string, branch: string) => {
    const toks = formatRelationTokens(relsOf(n, stem, branch), locale, n.includeHour)
    return toks.length ? toks.join(' · ') : noRelationLabel(locale)
  }
  const yearText = (stem: string, branch: string) =>
    period ? formatPeriodFacts(period, stem, branch, locale) : judge(stem, branch)
  const monthText = (stem: string, branch: string) =>
    period
      ? formatPeriodFacts(period, stem, branch, locale)
      : `${judge(stem, branch)} ${relTail(stem, branch)}`
  const months = monthWindows({ start: `${year}-01-01`, end: `${year}-12-31` }, tz)
    .filter((w) => w.startDate.slice(0, 4) === String(year))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  if (!months.length) return ''
  const yw = yearWindows({ start: `${year}-03-01`, end: `${year}-03-01` }, tz).find(
    (w) => w.sajuYear === year
  )
  const lines = [
    ko
      ? `## 그해 달마다 ${year} (${year}년에 시작하는 달; 칸은 향후 월운과 같음)`
      : `## YEAR DETAIL ${year} (the months that start in ${year}; same columns as MONTHS AHEAD)`,
  ]
  if (yw)
    lines.push(
      ko
        ? `세운 ${yw.stem}${yw.branch} (${tenGodsPair(n.day, yw.stem, yw.branch, locale)}) ${yw.startDate}부터: ${yearText(yw.stem, yw.branch)}`
        : `annual ${yw.stem}${yw.branch} (${tenGodsPair(n.day, yw.stem, yw.branch, locale)}) from ${yw.startDate}: ${yearText(yw.stem, yw.branch)}`
    )
  for (const w of months) {
    const ipchun =
      w.termIndex === 2
        ? ko
          ? ' (입춘 — 사주 해 바뀜, 설날 아님)'
          : ' (Ipchun: the saju year turns; not Lunar New Year)'
        : ''
    lines.push(
      `${w.startDate} ${w.stem}${w.branch} (${tenGodsPair(n.day, w.stem, w.branch, locale)})${ipchun}: ${monthText(w.stem, w.branch)}`
    )
  }
  return lines.join('\n')
}

/**
 * 그해의 달이 이미 ## MONTHS AHEAD(오늘 든 달 ~ 오늘+365일 안에 시작하는 달)에 다 있으면 true —
 * 그런 해는 그해 달마다를 붙이지 않는다.
 */
export function yearCoveredByMonthsAhead(year: number, today: string, timeZone: string): boolean {
  const ahead = new Set(monthTimelineWindows(today, timeZone, 365).map((w) => w.startDate))
  const months = monthWindows({ start: `${year}-01-01`, end: `${year}-12-31` }, timeZone).filter(
    (w) => w.startDate.slice(0, 4) === String(year)
  )
  return months.length > 0 && months.every((w) => ahead.has(w.startDate))
}
