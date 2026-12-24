/**
 * '계산이 고른 때: 한 해 한눈에' — 한 해를 묻는 질문에 달마다 한 줄씩(순수, 시계 없음 — today 주입).
 *
 * 왜: '2027년을 월별로 봐 주세요'에 달의 사실만 주면 답이 몇 달만 말하고 끝났다. 달을 빠짐없이 한 번씩 적고,
 * 좋은 달과 조심할 달을 코드가 표시한다. 셈은 '계산이 고른 때'와 같다(pickedTimes.countPeriod): 표시가 둘 이상
 * 많으면 좋음 · 조심, 그 사이는 보통. 사랑은 고른 사랑의 때와 같은 문턱이고 일지가 충이면 조심이다.
 * 점성만이면 달력 달마다 정확해지는 느린 행성의 각으로 좋음 · 조심 · 엇갈림 · 조용함.
 *
 * 빼는 것: 만 18세 미만은 사랑과 돈. 오행의 역할이 없으면 전체와 돈. 셀 것이 하나도 없으면 ''.
 */
import { isUnder18 } from '@/lib/compatibility/minors'
import { skyTargetLabel } from '@/lib/destiny/counselorTiming'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { loveYearScore } from '@/lib/destiny/loveYears'
import { monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import type { PeriodNatal } from '@/lib/destiny/periodFacts'
import {
  countPeriod,
  GOOD_FROM,
  HARD_FROM,
  levelOf,
  LOVE_MONTH_MIN_SCORE,
  MONTH_MIN_DAYS_LEFT,
  monthWords,
  type Level,
  type PeriodCount,
} from '@/lib/destiny/pickedTimes'
import { resolveExamples } from '@/lib/destiny/pickedWords'
import type { ExactHit } from '@/lib/destiny/skyScan'
import { monthWindows } from '@/lib/calendar-engine/periodPillars'

type Locale = 'ko' | 'en'

/** 묻는 한 해 — 달력 해 하나, 또는 다가올 열두 달. */
export type YearView = number | 'ahead'

export interface GlanceMonth {
  from: string
  through: string
  stem?: string
  branch?: string
}

/** 영어 문장의 첫 글자. */
const upper = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`
const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000

/** 그 해에 시작하는 월주(이미 지난 달은 뺀다), 'ahead' 면 이번 달이나 다음 달부터 열두 달. */
export function glanceMonths(view: YearView, today: string, timeZone: string): GlanceMonth[] {
  const windows =
    view === 'ahead'
      ? monthTimelineWindows(today, timeZone, 400)
          .filter((w) => !w.isCurrent || daysBetween(today, w.endDate) >= MONTH_MIN_DAYS_LEFT)
          .slice(0, 12)
      : monthWindows({ start: `${view}-01-01`, end: `${view}-12-31` }, timeZone)
          .filter((w) => w.startDate.startsWith(`${view}-`) && w.endDate >= today)
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
  return windows.map((w) => ({
    from: w.startDate,
    through: w.endDate,
    stem: w.stem,
    branch: w.branch,
  }))
}

/** 달력 달 열둘 — 월주가 없는 점성만일 때. 'ahead' 면 다음 달부터(1일이면 이번 달부터). */
export function calendarGlanceMonths(view: YearView, today: string): GlanceMonth[] {
  const [y, m, d] = today.split('-').map(Number)
  const first = view === 'ahead' ? Date.UTC(y, m - 1 + (d > 1 ? 1 : 0), 1) : Date.UTC(view, 0, 1)
  const at = new Date(first)
  return Array.from({ length: 12 }, (_, i) => {
    const day = (n: number) =>
      new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + i + n, n ? 0 : 1))
        .toISOString()
        .slice(0, 10)
    return { from: day(0), through: day(1) }
  }).filter((x) => x.through >= today)
}

export const GLANCE_LEVEL: Readonly<Record<Level | 'mixed' | 'quiet', Record<Locale, string>>> = {
  good: { ko: '좋음', en: 'good' },
  hard: { ko: '조심', en: 'take care' },
  even: { ko: '보통', en: 'in between' },
  mixed: { ko: '엇갈림', en: 'mixed' },
  quiet: { ko: '조용함', en: 'quiet' },
}
export const GLANCE_TOP = { ko: '가장 좋은 때', en: 'the best' }
export const GLANCE_LOW = { ko: '가장 조심할 때', en: 'the one to take most care with' }
const EASIER = { ko: '그중 조금 더 수월한 때', en: 'a little easier than the others' }
const HARDER = { ko: '그중 조금 더 챙길 때', en: 'a little more care needed than in the others' }
/** 이보다 많은 달이 똑같이 으뜸이면 '가장'이라고 적지 않는다. */
export const GLANCE_TOP_MAX = 3

/** 칸 하나 — 이름과 달마다의 점수 · 말. 으뜸과 가장 조심할 달은 문턱을 넘은 달에서만. */
interface Column {
  name: Record<Locale, string>
  score: (c: PeriodCount) => number
  level: (c: PeriodCount) => Level
  /** 문턱을 넘은 달이 없을 때 서로 견주어 적을지 — 사랑은 표시가 있거나 없거나라 견주지 않는다. */
  compares: boolean
}
const COLUMNS: Readonly<Record<'overall' | 'money' | 'love', Column>> = {
  overall: {
    name: { ko: '전체', en: 'overall' },
    score: (c) => c.all,
    level: (c) => levelOf(c.all),
    compares: true,
  },
  money: {
    name: { ko: '일과 돈', en: 'work and money' },
    score: (c) => c.money,
    level: (c) => levelOf(c.money),
    compares: true,
  },
  love: {
    name: { ko: '사랑', en: 'love' },
    score: (c) => loveYearScore(c.love),
    level: (c) =>
      c.love.includes('shake')
        ? 'hard'
        : loveYearScore(c.love) >= LOVE_MONTH_MIN_SCORE
          ? 'good'
          : 'even',
    compares: false,
  },
}

function columnCells(col: Column, counts: readonly PeriodCount[], locale: Locale): string[] {
  // 그 쪽의 문턱을 넘은 달이 있으면 그 가운데 으뜸, 하나도 없으면 나머지와 견주어서만('그중 …') 말한다.
  const edge = (level: Level, dir: 1 | -1) => {
    const over = counts.filter((c) => col.level(c) === level)
    const from = over.length ? over : counts
    const best = Math.max(...from.map((c) => dir * col.score(c)))
    const top = from.filter((c) => dir * col.score(c) === best)
    const named = top.length <= GLANCE_TOP_MAX && (over.length > 0 || col.compares)
    return { clear: over.length > 0, top: named ? top : [] }
  }
  const high = edge('good', 1)
  const low = edge('hard', -1)
  return counts.map((c) => {
    const mark = high.top.includes(c)
      ? high.clear
        ? GLANCE_TOP
        : EASIER
      : low.top.includes(c)
        ? low.clear
          ? GLANCE_LOW
          : HARDER
        : null
    return `${col.name[locale]} ${GLANCE_LEVEL[col.level(c)][locale]}${mark ? ` (${mark[locale]})` : ''}`
  })
}

const skyOf = (hits: readonly ExactHit[], m: GlanceMonth) =>
  hits
    .filter((h) => m.from <= h.ymd && h.ymd <= m.through)
    .sort((a, b) => a.instantMs - b.instantMs)
const contact = (h: ExactHit, locale: Locale) =>
  `${timingLabels.point(h.body, locale)} ${skyTargetLabel(h.target, h.varies, h.aspect, locale)} ${h.ymd}`

/** 부드러운 각인가 — 조화 · 기회의 각과 목성의 결합. 나머지는 손이 가는 각. */
const isSoft = (h: ExactHit) => {
  const aspect = String(h.aspect).toLowerCase()
  return (
    aspect === 'trine' || aspect === 'sextile' || (aspect === 'conjunction' && h.body === 'Jupiter')
  )
}

export const viewName = (view: YearView, locale: Locale) =>
  view === 'ahead'
    ? locale === 'ko'
      ? '다가올 열두 달'
      : 'the next twelve months'
    : locale === 'ko'
      ? `${view}년`
      : `${view}`
export const glanceTitle = (locale: Locale, body: string) =>
  locale === 'ko'
    ? `## 계산이 고른 때: 한 해 한눈에 (${body})`
    : `## PICKED BY THE CALCULATION: THE YEAR AT A GLANCE (${body})`

export interface YearGlanceInput {
  view: YearView
  today: string
  timeZone: string
  birthDate: string
  /** 사주 재료 — 점성만이면 null. */
  natal: PeriodNatal | null
  /** 그 달들에 정확해지는 느린 행성의 각 — 점성이 꺼졌거나 못 만들었으면 null. */
  hits: readonly ExactHit[] | null
}

function sajuGlance(input: YearGlanceInput, n: PeriodNatal, locale: Locale): string {
  const { view, today, birthDate, hits } = input
  const ko = locale === 'ko'
  const months = glanceMonths(view, today, input.timeZone)
  if (!months.length) return ''
  const young = isUnder18(birthDate, { now: new Date(`${today}T12:00:00Z`) })
  const cols = [
    ...(n.roles ? [COLUMNS.overall] : []),
    ...(n.roles && !young ? [COLUMNS.money] : []),
    ...(young ? [] : [COLUMNS.love]),
  ]
  if (!cols.length) return ''
  const counts = months.map((m) => countPeriod(n, m.stem!, m.branch!))
  const cells = cols.map((col) => columnCells(col, counts, locale))
  const rows = months.map((m, i) => {
    const words = n.roles ? monthWords(counts[i], young ? 'young' : 'adult', locale) : ''
    const sky = skyOf(hits ?? [], m).map((h) => contact(h, locale))
    const said = [
      words,
      ...(sky.length ? [`${ko ? '행성' : 'planets'} ${sky.join(', ')}`] : []),
    ].filter(Boolean)
    return `- ${m.from}~${m.through}: ${cells.map((c) => c[i]).join(', ')}${said.length ? `. ${upper(said.join(' · '))}` : ''}`
  })
  const what = n.roles
    ? ko
      ? `좋음 = 돕는 표시가 걸리는 표시보다 ${GOOD_FROM}개 이상 많음, 조심 = 그 반대, 보통 = 어느 쪽도 아님. `
      : `good = at least ${-HARD_FROM} more helping signs than hard ones, take care = the other way round, in between = neither. `
    : ''
  const love = young
    ? ''
    : ko
      ? '사랑은 사랑 표시가 있으면 좋음, 일지가 충이면 조심. '
      : 'love: good = signs of love, take care = a clash on the day branch. '
  const head = ko
    ? `${viewName(view, locale)}, 달마다 한 줄. ${what}${love}사주로 셈${hits ? ', 행성은 그 달에 정확해지는 느린 행성' : ''}. 그러기 쉬운 때이지 정해진 일이 아님`
    : `${viewName(view, locale)}, one row per month. ${what}${love}Counted from saju${hits ? '; planets = slow planets exact in that month' : ''}. Likelier times, not fixed events`
  return resolveExamples([glanceTitle(locale, head), ...rows].join('\n'), locale)
}

/**
 * 점성만일 때 — 느린 행성의 각만으로. sides 는 한 사람이면 이름 없는 하나, 두 사람이면 이름 자리와 함께 둘.
 */
export function formatSkyGlance(
  view: YearView,
  today: string,
  sides: ReadonlyArray<{ who: string; hits: readonly ExactHit[] }>,
  locale: Locale
): string {
  const ko = locale === 'ko'
  const months = calendarGlanceMonths(view, today)
  const inMonth = months.map((m) => sides.flatMap((s) => skyOf(s.hits, m)))
  if (!inMonth.some((hits) => hits.length)) return ''
  const levels = inMonth.map((hits) => {
    if (!hits.length) return 'quiet'
    const soft = hits.filter(isSoft).length
    return soft === hits.length ? 'good' : soft ? 'mixed' : 'hard'
  })
  const most = (level: 'good' | 'hard') =>
    Math.max(0, ...inMonth.map((hits, i) => (levels[i] === level ? hits.length : 0)))
  const tag = (i: number) => {
    const level = levels[i]
    if (level !== 'good' && level !== 'hard') return ''
    const top = inMonth.filter((hits, j) => levels[j] === level && hits.length === most(level))
    if (inMonth[i].length !== most(level) || top.length > GLANCE_TOP_MAX) return ''
    return ` (${(level === 'good' ? GLANCE_TOP : GLANCE_LOW)[locale]})`
  }
  const rows = months.map((m, i) => {
    const sky = sides
      .map((s) => ({
        who: s.who,
        said: skyOf(s.hits, m)
          .map((h) => contact(h, locale))
          .join(', '),
      }))
      .filter((s) => s.said)
      .map((s) => (s.who ? `${s.who}: ${s.said}` : s.said))
      .join(' · ')
    return `- ${m.from.slice(0, 7)}: ${GLANCE_LEVEL[levels[i]][locale]}${tag(i)}${sky ? `. ${sky}` : ''}`
  })
  const head = ko
    ? `${viewName(view, locale)}, 달마다 한 줄. 느린 행성이 그 달에 본명 점과 정확해지는 각으로 봄: 좋음 = 조화로운 각과 목성의 결합만, 조심 = 그 밖의 각만, 엇갈림 = 둘 다, 조용함 = 없음. 각은 그 날짜 앞뒤 몇 주에 걸침. 그러기 쉬운 때이지 정해진 일이 아님`
    : `${viewName(view, locale)}, one row per month, by the slow planets exact to the birth chart that month: good = only trines, sextiles and Jupiter conjunctions, take care = only the others, mixed = both, quiet = none. A contact is felt for a few weeks around its date. Likelier times, not fixed events`
  return [glanceTitle(locale, head), ...rows].join('\n')
}

/** 재료 → 한 해 한눈에. 적을 것이 없으면 ''. */
export function formatYearGlance(input: YearGlanceInput, locale: Locale): string {
  if (input.natal) return sajuGlance(input, input.natal, locale)
  return input.hits
    ? formatSkyGlance(input.view, input.today, [{ who: '', hits: input.hits }], locale)
    : ''
}
