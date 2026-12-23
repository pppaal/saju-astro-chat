/**
 * 평생 지도(LIFE MAP) — 한 사람의 평생 날짜 재료(순수, 시계 없음 — now 주입).
 *
 *   - 대운 열 칸마다: 나이·시작~끝 날짜·간지·십성·그 시기의 사실(오는 기운과 이 차트에서의 역할 ·
 *     원국 관계 · 연애 신호 — periodFacts)과, 그 10년 안에 드는 점성 생애 마디(정확 순간이 있는 것만 —
 *     calculateOuterPlanetMilestones + 네 번째 목성 회귀).
 *   - 해마다 표(기본 10년 전~30년 뒤): 세운 간지·같은 사실 칸과, 출생 시각·장소를 알 때 목성·토성이
 *     그해 지나는 본명 하우스.
 *   - 그해 달마다(buildYearDetail): 질문이 12개월 창 밖의 해를 물을 때 그해 달 12줄(향후 월운과
 *     같은 칸).
 *
 * 좋다·나쁘다는 판정은 싣지 않는다 — 계산된 사실만 적고 저울질은 상담 모델의 몫이다. 판정이 있는
 * 꼴은 없다(옛 '순함/버거움'·영역 +/− 표시는 지웠다). 운명 상담사는 stable 블록에, 궁합은 두 사람
 * 각각에 같은 함수를 쓴다(buildLifeMap 은 한 사람 단위).
 */
import { collectSajuFacts, type SajuFacts } from '@/lib/destiny/sajuFacts'
import { daeunWindows, monthWindows, yearWindows } from '@/lib/calendar-engine/periodPillars'
import { monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import { tenGodsPair } from '@/lib/destiny/relationTokens'
import {
  formatPeriodFacts,
  loveSignsOf,
  natalPillarsLabel,
  periodNatalOf,
  periodRelations,
  type LoveSign,
  type PeriodNatal,
} from '@/lib/destiny/periodFacts'
import { DAEUN_SPAN_YEARS } from '@/lib/saju/daeunAge'
import { preciseDaeunDate } from '@/lib/destiny/daeunDates'
import { addDaysYmd, ymdInTz } from '@/lib/destiny/fullDate'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import {
  calculateFourthJupiterReturn,
  calculateOuterPlanetMilestones,
  type LifeMilestoneKind,
} from '@/lib/calendar-engine/lifecycle/outerMilestones'
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import {
  extractSwissLongitude,
  findHouseForLongitude,
  getPlanetList,
  getSwissEphFlags,
  throwIfSwissEphError,
} from '@/lib/astrology/foundation/shared'
import type { Chart } from '@/lib/astrology/foundation/types'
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

export interface LifeMilestone {
  kind: LifeMilestoneKind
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
  /** 그해의 연애 신호(배우자 별 · 일지 합 · 일지 충 · 도화) — 사주가 있을 때만. */
  love?: LoveSign[]
  /** 출생 시각·장소를 알 때만 — 그해 목성·토성이 지나는 본명 하우스(진행 순). */
  jupiter?: number[]
  saturn?: number[]
}

/** 하우스를 싣지 못한 까닭 — ok 면 실었다. */
export type LifeHouseStatus = 'ok' | 'time-unknown' | 'place-unknown' | 'unavailable' | 'off'

export interface LifeMap {
  sources: { saju: boolean; astro: boolean }
  /** 만 18세 미만에게 연애의 해를 싣지 않으려고 loveYears 가 읽는다. */
  birthDate?: string
  /** 시기 줄이 읽는 본명 재료(일간·기둥·용신 역할) — 사주가 있을 때만. */
  period?: PeriodNatal
  /** 대운 칸(사주가 있을 때만). */
  cycles: LifeCycle[]
  /** 생애 마디 전부(점성이 있을 때만) — 대운 칸 밖(첫 대운 전 등)의 것도 여기엔 남는다. */
  milestones: LifeMilestone[]
  years: LifeYear[]
  houses: LifeHouseStatus
}

// ─── 사주 본명 재료(대운·세운·월운 줄과 같은 값) ───────────────────────────────────────────────

export const sajuFactsOf = (p: LifeMapPerson, now: Date): SajuFacts =>
  collectSajuFacts({
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    birthTimeUnknown: p.birthTimeUnknown,
    gender: p.gender,
    timezone: p.timeZone,
    longitude: p.longitude,
    now,
  })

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
  const fourth = await calculateFourthJupiterReturn(natal)
  const list = [...(await calculateOuterPlanetMilestones(natal)), ...(fourth ? [fourth] : [])]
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
  const saju = sources.saju ? sajuFactsOf(person, now) : null
  const period = saju ? periodNatalOf(saju, person.gender) : undefined
  const cycles: LifeCycle[] = []
  if (saju) {
    const dlist = saju.daeun.list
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
    for (const d of dlist) {
      const w = windows.find((x) => x.startAge === d.age)
      // 바뀌는 날 — 상담사의 '현재 대운' 줄과 같은 정밀 날짜(daeunDates).
      const from = preciseDaeunDate(saju, d.age, tz) ?? w?.startDate
      const nextFrom = preciseDaeunDate(saju, d.age + DAEUN_SPAN_YEARS, tz)
      const through = nextFrom ? addDaysYmd(nextFrom, -1) : w?.endDate
      if (!from || !through) continue
      cycles.push({
        startAge: d.age,
        endAge: d.age + DAEUN_SPAN_YEARS - 1,
        from,
        through,
        stem: d.heavenlyStem,
        branch: d.earthlyBranch,
        milestones: milestones.filter((m) => from <= m.exact && m.exact <= through),
      })
    }
  }

  // ── 해마다 표 ──
  const years: LifeYear[] = []
  const housesOk = houses === 'ok' && !!chart
  if (period) {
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
        love: loveSignsOf(period, w.stem, w.branch, periodRelations(period, w.stem, w.branch)),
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
    birthDate: person.birthDate,
    ...(period ? { period } : {}),
    cycles,
    milestones,
    years: keptYears,
    houses,
  }
}

// ─── 포맷 ──────────────────────────────────────────────────────────────────────────────

/** 생애 마디 이름과 한 줄 뜻(쉬운 말). */
const MILESTONE_WORD: Record<LifeMilestoneKind, { en: [string, string]; ko: [string, string] }> = {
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
  jupiter_return_4: {
    en: ['fourth Jupiter return', 'a fresh stretch of growth in midlife'],
    ko: ['네 번째 목성 회귀', '중년에 다시 한 번 넓어짐'],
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

/** 생애 마디의 이름만 — 'first Saturn return' / '첫 토성 회귀'(궁합 커플 표가 날짜와 함께 쓴다). */
export const milestoneName = (m: Pick<LifeMilestone, 'kind'>, locale: Locale): string =>
  MILESTONE_WORD[m.kind][locale][0]

/** '2022-01-21 first Saturn return (last pass …): <뜻>'. */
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

/**
 * 그해 목성·토성이 지나는 본명 하우스 — 'J5→6 S12' / '목성5→6 토성12'(KO 는 같은 줄의 오행 '목·토'와
 * 섞이지 않게 행성 이름을 다 적는다). 궁합 커플 표도 이 함수를 쓴다.
 */
export const housesText = (y: Pick<LifeYear, 'jupiter' | 'saturn'>, locale: Locale): string => {
  if (!y.jupiter?.length && !y.saturn?.length) return ''
  const [j, s] = locale === 'ko' ? ['목성', '토성'] : ['J', 'S']
  const part = (lab: string, hs?: number[]) => (hs?.length ? `${lab}${hs.join('→')}` : '')
  return [part(j, y.jupiter), part(s, y.saturn)].filter(Boolean).join(' ')
}

/** 하우스를 못 실은 까닭 한 마디 — 실었거나 점성을 안 쓰면 ''. */
export function houseNote(status: LifeHouseStatus, locale: Locale): string {
  if (status === 'time-unknown')
    return locale === 'ko' ? '(출생 시각 미상: 하우스 없음)' : '(birth time unknown: no houses)'
  if (status === 'place-unknown')
    return locale === 'ko' ? '(출생지 미상: 하우스 없음)' : '(birth place unknown: no houses)'
  if (status === 'unavailable')
    return locale === 'ko' ? '(하우스 계산 실패: 하우스 없음)' : '(houses unavailable)'
  return ''
}

/**
 * 평생 지도 → 상담 데이터 텍스트(계산된 사실만). 둘 다: '## LIFE MAP'(대운 + 마디) + '## YEAR TABLE'.
 * 사주만: 마디 없이. 점성만: '## LIFE MILESTONES' + 하우스만의 '## YEAR TABLE'(하우스를 못 실으면
 * 표 없음).
 */
export function formatLifeMap(map: LifeMap, locale: Locale): string {
  const ko = locale === 'ko'
  const { period } = map
  const out: string[] = []
  const astroMarks = map.sources.astro && map.houses === 'ok'
  // 대운·세운 한 칸 — '(십성): 오는 기운 · 원국 관계 · 연애 신호'.
  const facts = (n: PeriodNatal, stem: string, branch: string) =>
    `(${tenGodsPair(n.dayStem, stem, branch, locale)}): ${formatPeriodFacts(n, stem, branch, locale, { brief: true })}`
  if (period && map.cycles.length) {
    const ms = map.sources.astro
      ? ko
        ? '; > = 생애 마디(정확한 날짜: 뜻)'
        : '; > = a life milestone (exact date: meaning)'
      : ''
    const pillars = natalPillarsLabel(period.includeHour, locale)
    out.push(
      ko
        ? `## 평생 흐름 (대운마다: 나이, 시작~끝, 간지(십성): 오는 기운(천간/지지, 이 차트에서의 역할) · 원국 ${pillars} 관계 · 연애 신호${ms})`
        : `## LIFE MAP (ten-year cycles: ages, from~through, pillar (ten gods): elements it brings (stem/branch, each with its role in this chart) · relations to natal ${pillars} · love signs${ms})`
    )
    for (const c of map.cycles) {
      const ages = ko ? `${c.startAge}~${c.endAge}세` : `${c.startAge}~${c.endAge}`
      out.push(
        `${ages} ${c.from}~${c.through} ${c.stem}${c.branch} ${facts(period, c.stem, c.branch)}`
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
        ? '; 목성/토성 숫자 = 그 행성이 지나는 본명 하우스'
        : '; J/S = natal houses Jupiter/Saturn pass through'
      : ''
    if (period) {
      out.push(
        ko
          ? `## 해마다 (사주 해, 입춘(2월 초)부터; 간지, 그해 되는 만 나이, (십성); 나머지 칸은 평생 흐름과 같음${js})`
          : `## YEAR TABLE (saju years from Ipchun, early February; pillar, age reached that year, (ten gods); the rest as in LIFE MAP${js})`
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
      const h = housesText(y, locale)
      out.push(
        period && y.stem && y.branch
          ? `${y.year} ${y.stem}${y.branch} ${age} ${facts(period, y.stem, y.branch)}${h ? ` · ${h}` : ''}`
          : `${y.year} ${age}${h ? ` ${h}` : ''}`
      )
    }
  } else if (map.sources.astro && !map.sources.saju) {
    const note = houseNote(map.houses, locale)
    if (note) out.push(ko ? `해마다 표 없음 ${note}` : `no year table ${note}`)
  }
  return out.join('\n')
}

// ─── 그해 달마다(질문이 12개월 창 밖의 해를 물을 때) ────────────────────────────────────────

/**
 * 그해(달력 해)에 시작하는 월주 12줄 — ## MONTHS AHEAD 와 같은 칸: 시작일 · 월주 (십성): 오는 기운 ·
 * 원국 관계 · 연애 신호. 앞에 그 사주 해(세운) 한 줄.
 */
export function buildYearDetail(
  person: LifeMapPerson,
  year: number,
  locale: Locale,
  now: Date = new Date()
): string {
  const n = periodNatalOf(sajuFactsOf(person, now), person.gender)
  const tz = person.timeZone
  const ko = locale === 'ko'
  const facts = (stem: string, branch: string) => formatPeriodFacts(n, stem, branch, locale)
  const gods = (stem: string, branch: string) => tenGodsPair(n.dayStem, stem, branch, locale)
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
        ? `세운 ${yw.stem}${yw.branch} (${gods(yw.stem, yw.branch)}) ${yw.startDate}부터: ${facts(yw.stem, yw.branch)}`
        : `annual ${yw.stem}${yw.branch} (${gods(yw.stem, yw.branch)}) from ${yw.startDate}: ${facts(yw.stem, yw.branch)}`
    )
  for (const w of months) {
    const ipchun =
      w.termIndex === 2
        ? ko
          ? ' (입춘 — 사주 해 바뀜, 설날 아님)'
          : ' (Ipchun: the saju year turns; not Lunar New Year)'
        : ''
    lines.push(
      `${w.startDate} ${w.stem}${w.branch} (${gods(w.stem, w.branch)})${ipchun}: ${facts(w.stem, w.branch)}`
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
