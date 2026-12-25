/**
 * 평생 지도(LIFE MAP) — 한 사람의 평생 날짜 재료(순수, 시계 없음 — now 주입).
 *
 *   - 대운 열 칸마다: 나이·시작~끝 날짜·간지·십성·그 시기의 사실(오행과 이 차트에서의 역할 ·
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
  /** 해마다 표 — 올해 기준 몇 년 전부터(기본 PRINTED_YEARS_BACK). */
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
  /** 출생 시각·장소를 알 때만 — 그해 목성·토성이 지나는 본명 하우스(지나는 순서, 역행이면 4→3). */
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
  /** 표를 만든 해(출생 tz) — 글로 적는 끝(PRINTED_YEARS_AHEAD)을 여기서 센다. 없으면 표 전부를 적는다. */
  thisYear?: number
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

/**
 * [from, through] 동안 목성·토성이 지나는 본명 하우스 — 지나는 순서 그대로(5일 표본 + 끝날). 역행으로
 * 되돌아가면 4→3, 갔다 오면 3→4→3 이다(번호 순으로 적으면 뒤로 간 해가 앞으로 간 해로 읽힌다).
 */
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
  const passed: Record<'Jupiter' | 'Saturn', number[]> = { Jupiter: [], Saturn: [] }
  const sample = (ms: number) => {
    for (const name of ['Jupiter', 'Saturn'] as const) {
      const res = swe.swe_calc_ut(jdOfMs(ms), ids[name], flags)
      throwIfSwissEphError(res, `${name} longitude`)
      const h = findHouseForLongitude(extractSwissLongitude(res), chart.houses)
      if (h > 0 && passed[name].at(-1) !== h) passed[name].push(h)
    }
  }
  for (let ms = fromMs; ms < toMs; ms += HOUSE_STEP_DAYS * 86_400_000) sample(ms)
  sample(toMs)
  return { jupiter: passed.Jupiter, saturn: passed.Saturn }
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
  const firstYear = Math.max(bY, thisYear - (opts.yearsBack ?? PRINTED_YEARS_BACK))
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
    thisYear,
  }
}

// ─── 포맷 ──────────────────────────────────────────────────────────────────────────────

/**
 * 생애 마디 이름. 뜻은 싣지 않는다 — 누구나 비슷한 나이에 겪는 마디라, 한 줄 뜻을 함께 주면 남남인 두 사람이
 * 같은 문장을 받았다('어른의 무게' …). 그 마디가 이 삶에서 무엇인지는 상담사가 차트로 말한다.
 */
const MILESTONE_NAME: Record<LifeMilestoneKind, { en: string; ko: string }> = {
  jupiter_return_1: { en: 'first Jupiter return', ko: '첫 목성 회귀' },
  jupiter_return_2: { en: 'second Jupiter return', ko: '두 번째 목성 회귀' },
  jupiter_return_3: { en: 'third Jupiter return', ko: '세 번째 목성 회귀' },
  jupiter_return_4: { en: 'fourth Jupiter return', ko: '네 번째 목성 회귀' },
  jupiter_return_5: { en: 'fifth Jupiter return', ko: '다섯 번째 목성 회귀' },
  saturn_return_1: { en: 'first Saturn return', ko: '첫 토성 회귀' },
  saturn_return_2: { en: 'second Saturn return', ko: '두 번째 토성 회귀' },
  progressed_lunar_1: { en: 'progressed Moon return', ko: '진행 달 회귀' },
  pluto_square_pluto: { en: 'Pluto square Pluto', ko: '명왕성 사각' },
  uranus_opposition: { en: 'Uranus opposition', ko: '천왕성 대립' },
  neptune_square: { en: 'Neptune square', ko: '해왕성 사각' },
  chiron_return: { en: 'Chiron return', ko: '카이런 회귀' },
  uranus_return: { en: 'Uranus return', ko: '천왕성 회귀' },
}

/** 마디 전부. 1900–2050년에 태어난 사람은 하나도 빠지지 않는다(outerMilestones 의 탐색 창). */
export const LIFE_MILESTONES = Object.keys(MILESTONE_NAME) as LifeMilestoneKind[]

/** 생애 마디의 이름 — 'first Saturn return' / '첫 토성 회귀'(궁합 커플 표도 날짜와 함께 쓴다). */
export const milestoneName = (m: Pick<LifeMilestone, 'kind'>, locale: Locale): string =>
  MILESTONE_NAME[m.kind][locale]

/** '2022-01-21 first Saturn return (last pass …)'. */
function milestoneText(m: LifeMilestone, locale: Locale): string {
  const last =
    m.lastExact !== m.exact
      ? locale === 'ko'
        ? ` (마지막 통과 ${m.lastExact})`
        : ` (last pass ${m.lastExact})`
      : ''
  return `${m.exact} ${milestoneName(m, locale)}${last}`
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
 * 해마다 표를 글로 적는 끝 — 올해부터 15년 뒤. 마흔다섯부터는 은퇴를 묻는 나이라 만 70세까지 적고, 만 90세를
 * 넘기지 않는다(고른 때가 보는 앞으로의 12년은 나이와 상관없이 남긴다). 더 먼 한 해를 물으면 그해 달마다
 * 표(## YEAR DETAIL)가, 먼 십 년을 물으면 그 해들의 줄(buildFarYears)이 온다 — 계산된 표(LifeMap.years)는
 * 그대로 30년이다.
 */
export const PRINTED_YEARS_AHEAD = 15
/** 해마다 표가 뒤로 싣는 해 수. */
export const PRINTED_YEARS_BACK = 10
const YEARS_AT_ANY_AGE = 12
const LAST_AGE_IN_TABLE = 90
const RETIREMENT_ASKED_FROM = 45
const RETIREMENT_ROWS_THROUGH = 70

/** 이 해의 줄을 글로 적나. */
function isPrintedYear(y: Pick<LifeYear, 'year' | 'age'>, thisYear: number | undefined): boolean {
  if (thisYear === undefined) return true
  const ahead = y.year - thisYear
  if (ahead < -PRINTED_YEARS_BACK) return false
  if (ahead <= YEARS_AT_ANY_AGE) return true
  if (y.age > LAST_AGE_IN_TABLE) return false
  const ageNow = y.age - ahead
  return (
    ahead <= PRINTED_YEARS_AHEAD ||
    (ageNow >= RETIREMENT_ASKED_FROM && y.age <= RETIREMENT_ROWS_THROUGH)
  )
}
/** 해마다 표의 한 줄 — '2033 癸丑 40 (십성): 오행 · 관계 · 연애 신호 · J5→6 S12'. */
function yearRow({ period }: LifeMap, y: LifeYear, locale: Locale): string {
  const age = locale === 'ko' ? `${y.age}세` : String(y.age)
  const h = housesText(y, locale)
  if (!period || !y.stem || !y.branch) return `${y.year} ${age}${h ? ` ${h}` : ''}`
  const gods = tenGodsPair(period.dayStem, y.stem, y.branch, locale)
  const facts = formatPeriodFacts(period, y.stem, y.branch, locale, {
    brief: true,
    wordsOnly: true,
  })
  return `${y.year} ${y.stem}${y.branch} ${age} (${gods}): ${facts}${h ? ` · ${h}` : ''}`
}

/**
 * 해마다 표에 적지 않은 해들의 줄 — 먼 십 년이나 지나간 십 년('my sixties', '20대')을 물었을 때만. 표와 같은 칸.
 * 모두 표에 있는 해면 ''.
 */
export async function buildFarYears(
  person: LifeMapPerson,
  years: readonly number[],
  locale: Locale,
  opts: Pick<LifeMapOptions, 'now' | 'sources' | 'chart'> = {}
): Promise<string> {
  const now = opts.now ?? new Date()
  const thisYear = Number(ymdInTz(now, person.timeZone).slice(0, 4))
  const birthYear = Number(person.birthDate.slice(0, 4))
  const far = years.filter((year) => !isPrintedYear({ year, age: year - birthYear }, thisYear))
  if (!far.length) return ''
  const map = await buildLifeMap(person, {
    ...opts,
    now,
    yearsBack: Math.max(0, thisYear - Math.min(...far)),
    yearsAhead: Math.max(0, Math.max(...far) - thisYear),
  })
  const rows = map.years.filter((y) => far.includes(y.year)).map((y) => yearRow(map, y, locale))
  if (!rows.length) return ''
  const title =
    locale === 'ko'
      ? '## 물은 해들 (해마다 표에 없는 해; 칸은 해마다와 같음)'
      : '## YEARS ASKED ABOUT (not in YEAR TABLE; same columns)'
  return [title, ...rows].join('\n')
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
  // 대운·세운 한 칸 — '(십성): 그 시기의 오행 · 원국 관계 · 연애 신호'.
  const facts = (n: PeriodNatal, stem: string, branch: string) =>
    `(${tenGodsPair(n.dayStem, stem, branch, locale)}): ${formatPeriodFacts(n, stem, branch, locale, { brief: true })}`
  if (period && map.cycles.length) {
    const ms = map.sources.astro
      ? ko
        ? '; > = 생애 마디(정확한 날짜; 누구나 비슷한 나이에 겪음)'
        : '; > = a life milestone (exact date; everyone meets these at about the same age)'
      : ''
    const pillars = natalPillarsLabel(period.includeHour, locale)
    out.push(
      ko
        ? `## 평생 표 (대운마다: 나이, 시작~끝, 간지(십성): 그 시기의 오행(천간/지지, 이 차트에서의 역할) · 원국 ${pillars} 관계 · 연애 신호${ms})`
        : `## LIFE MAP (ten-year cycles: ages, from~through, pillar (ten gods): its elements (stem/branch, each with its role in this chart) · relations to natal ${pillars} · love signs${ms})`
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
        ? '## 생애 마디 (큰 지나감마다 정확한 날짜; 누구나 비슷한 나이에 겪음)'
        : '## LIFE MILESTONES (each big passage on its exact date; everyone meets these at about the same age)'
    )
    for (const m of map.milestones) out.push(milestoneText(m, locale))
  }

  if (map.years.length) {
    if (out.length) out.push('')
    const js = astroMarks
      ? ko
        ? '; 목성/토성 숫자 = 그 행성이 지나는 본명 하우스(3→4 = 그해에 4하우스로 들어감)'
        : '; J/S = natal houses Jupiter/Saturn pass through (3→4 = enters house 4 during that year)'
      : ''
    if (period) {
      out.push(
        ko
          ? `## 해마다 (사주 해, 입춘(2월 초)부터; 간지, 그해 생일에 되는 만 나이, (십성); 나머지 칸은 평생 표와 같음${js})`
          : `## YEAR TABLE (saju years from Ipchun, early February; pillar, the age they turn that year, (ten gods); the rest as in LIFE MAP${js})`
      )
    } else {
      out.push(
        ko
          ? `## 해마다 (달력 해; 그해 생일에 되는 만 나이${js})`
          : `## YEAR TABLE (calendar years; the age they turn that year${js})`
      )
    }
    const note = map.sources.astro ? houseNote(map.houses, locale) : ''
    if (note) out.push(note)
    for (const y of map.years) if (isPrintedYear(y, map.thisYear)) out.push(yearRow(map, y, locale))
  } else if (map.sources.astro && !map.sources.saju) {
    const note = houseNote(map.houses, locale)
    if (note) out.push(ko ? `해마다 표 없음 ${note}` : `no year table ${note}`)
  }
  return out.join('\n')
}

// ─── 그해 달마다(질문이 12개월 창 밖의 해를 물을 때) ────────────────────────────────────────

/**
 * 그해(달력 해)에 시작하는 월주 12줄 — ## MONTHS AHEAD 와 같은 칸: 시작일~끝날 · 월주 (십성): 그 시기의 오행 ·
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
      `${w.startDate}~${w.endDate} ${w.stem}${w.branch} (${gods(w.stem, w.branch)})${ipchun}: ${facts(w.stem, w.branch)}`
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
