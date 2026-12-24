/**
 * '계산이 고른 때: 한 해 한눈에' — 한 해를 묻는 질문에 달마다 한 줄씩(순수, 시계 없음 — today 주입).
 *
 * 왜: '2027년을 월별로 봐 주세요'에 달의 사실만 주면 답이 몇 달만 말하고 끝났다. 달을 빠짐없이 한 번씩 적고,
 * 좋은 달과 조심할 달을 코드가 표시한다. 셈은 '계산이 고른 때'와 같다(pickedTimes.countPeriod): 표시가 둘 이상
 * 많으면 좋음 · 조심이고, 그 사이는 말을 붙이지 않는다('보통'이라고 적으면 답이 열두 달 중 일곱 달을 '그 사이'로
 * 채웠다). 사랑은 고른 사랑의 때와 같은 문턱이고 일지가 충이면 조심이다.
 * 점성만이면 달력 달마다 느린 행성의 각으로 본다. 토성은 정확한 달만이 아니라 닿아 있는 동안을 센다 — 정확한 날이
 * 없다고 '조용함'이라 적힌 달을, 답이 바로 앞에서 조심하라던 때인데도 아무 일 없는 달로 옮겼다.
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
import type { ExactHit, HardRun } from '@/lib/destiny/skyScan'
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

export const GLANCE_LEVEL = {
  good: { ko: '좋음', en: 'good' },
  hard: { ko: '조심', en: 'take care' },
  mixed: { ko: '엇갈림', en: 'mixed' },
  open: { ko: '정확한 각 없음', en: 'nothing exact' },
  quiet: { ko: '조용함', en: 'quiet' },
} as const satisfies Record<string, Record<Locale, string>>
/** 어느 쪽도 아니고 적을 말도 없는 달 — 칸은 빠지지 않는다. */
export const GLANCE_NONE = { ko: '표시 없음', en: 'no marks' }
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
    const level = col.level(c)
    if (level === 'even') return mark ? `${col.name[locale]} ${mark[locale]}` : ''
    return `${col.name[locale]} ${GLANCE_LEVEL[level][locale]}${mark ? ` (${mark[locale]})` : ''}`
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
/** 이 표를 받은 턴의 할 일 — 표가 실릴 때만 필요하므로 규칙 글이 아니라 표 앞에 적는다. */
export const GLANCE_USE = {
  ko: '달마다 물었으면 모든 달을 한 번씩, 좋은 때와 조심할 때를 표시하고 할 일과 미룰 일을 적는다(2,800자까지). 언제인지만 물었으면 가장 좋은 때, 그다음, 피할 때만 말한다.',
  en: 'Asked for the months: every row once, good and careful ones marked, each with what to do and what to leave (up to 750 words). Asked only when: the best time, the next best, what to avoid.',
}
export const glanceTitle = (locale: Locale, body: string) =>
  locale === 'ko'
    ? `## 계산이 고른 때: 한 해 한눈에 (${body})\n${GLANCE_USE.ko}`
    : `## PICKED BY THE CALCULATION: THE YEAR AT A GLANCE (${body})\n${GLANCE_USE.en}`

export interface YearGlanceInput {
  view: YearView
  today: string
  timeZone: string
  birthDate: string
  /** 사주 재료 — 점성만이면 null. */
  natal: PeriodNatal | null
  /** 그 달들에 정확해지는 느린 행성의 각 — 점성이 꺼졌거나 못 만들었으면 null. */
  hits: readonly ExactHit[] | null
  /** 점성만일 때 — 그 달들에 힘든 각으로 닿아 있는 동안. */
  runs?: readonly HardRun[]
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
    const marks = cells
      .map((c) => c[i])
      .filter(Boolean)
      .join(', ')
    const row = [marks, said.length ? upper(said.join(' · ')) : ''].filter(Boolean).join('. ')
    return `- ${m.from}~${m.through}: ${row || GLANCE_NONE[locale]}`
  })
  const what = n.roles
    ? ko
      ? `좋음 = 돕는 표시가 걸리는 표시보다 ${GOOD_FROM}개 이상 많음, 조심 = 그 반대, 말이 없으면 어느 쪽도 아님. `
      : `good = at least ${-HARD_FROM} more helping signs than hard ones, take care = the other way round, no word = neither. `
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

/** 한 사람의 하늘 재료 — 정확한 각과, 힘든 각으로 닿아 있는 동안. */
export interface SkySide {
  who: string
  hits: readonly ExactHit[]
  runs?: readonly HardRun[]
}
/** 토성이 이만큼은 닿아 있어야 그 달의 힘든 각으로 센다(일). */
const SATURN_MONTH_DAYS = 10

/** 그 달에 닿아 있지만 정확한 날은 다른 달인 것 — 정확한 날이 이 달이면 hits 가 이미 적는다. */
function runsOf(side: SkySide, m: GlanceMonth) {
  const exact = new Set(skyOf(side.hits, m).map((h) => `${h.body}|${h.aspect}|${h.target}`))
  return (side.runs ?? [])
    .filter((r) => r.from <= m.through && m.from <= r.through)
    .filter((r) => !exact.has(`${r.body}|${r.aspect}|${r.target}`))
    .map((r) => {
      const from = r.from > m.from ? r.from : m.from
      const through = r.through < m.through ? r.through : m.through
      const saturn = r.body === 'Saturn'
      return {
        run: r,
        starts: r.from > m.from,
        ends: r.through < m.through,
        saturn,
        counts: saturn && daysBetween(from, through) + 1 >= SATURN_MONTH_DAYS,
      }
    })
}
type MonthRun = ReturnType<typeof runsOf>[number]
const runText = ({ run, starts, ends }: MonthRun, locale: Locale) => {
  const name = `${timingLabels.point(run.body, locale)} ${skyTargetLabel(run.target, run.varies, run.aspect, locale)}`
  if (starts && ends) return `${name} ${run.from}~${run.through}`
  if (starts) return locale === 'ko' ? `${name} ${run.from}부터` : `${name} from ${run.from}`
  if (ends) return locale === 'ko' ? `${name} ${run.through}까지` : `${name} until ${run.through}`
  return locale === 'ko' ? `${name} 한 달 내내` : `${name} all month`
}

/**
 * 점성만일 때 — 느린 행성의 각만으로. sides 는 한 사람이면 이름 없는 하나, 두 사람이면 이름 자리와 함께 둘.
 * 토성은 닿아 있는 달마다 센다. 천왕성 · 해왕성 · 명왕성은 한 해 내내 닿아 있기도 해서 세지 않고, 다른 것이 없는
 * 달에만 적는다(그 달은 '조용함'이 아니다).
 */
export function formatSkyGlance(
  view: YearView,
  today: string,
  sides: readonly SkySide[],
  locale: Locale
): string {
  const ko = locale === 'ko'
  const months = calendarGlanceMonths(view, today)
  const table = months.map((m) => {
    const of = sides.map((s) => {
      const hits = skyOf(s.hits, m)
      return { who: s.who, hits, runs: runsOf(s, m) }
    })
    const hits = of.flatMap((s) => s.hits)
    const runs = of.flatMap((s) => s.runs)
    const soft = hits.filter(isSoft).length
    const hard = hits.length - soft + runs.filter((r) => r.counts).length
    const level: keyof typeof GLANCE_LEVEL =
      soft && hard ? 'mixed' : soft ? 'good' : hard ? 'hard' : runs.length ? 'open' : 'quiet'
    return { m, of, level, weight: soft + hard }
  })
  if (table.every((r) => r.level === 'quiet')) return ''
  const tag = ({ level, weight }: (typeof table)[number]) => {
    if (level !== 'good' && level !== 'hard') return ''
    const same = table.filter((r) => r.level === level)
    const top = same.filter((r) => r.weight === Math.max(...same.map((x) => x.weight)))
    if (weight !== top[0].weight || top.length > GLANCE_TOP_MAX) return ''
    return ` (${(level === 'good' ? GLANCE_TOP : GLANCE_LOW)[locale]})`
  }
  const rows = table.map((row) => {
    const sky = row.of
      .map((s) => ({
        who: s.who,
        said: [
          ...s.hits.map((h) => contact(h, locale)),
          ...s.runs.filter((r) => r.saturn || row.level === 'open').map((r) => runText(r, locale)),
        ].join(', '),
      }))
      .filter((s) => s.said)
      .map((s) => (s.who ? `${s.who}: ${s.said}` : s.said))
      .join(' · ')
    return `- ${row.m.from.slice(0, 7)}: ${GLANCE_LEVEL[row.level][locale]}${tag(row)}${sky ? `. ${sky}` : ''}`
  })
  const head = ko
    ? `${viewName(view, locale)}, 달마다 한 줄. 느린 행성과 본명 점의 각으로 봄: 좋음 = 그 달에 정확해지는 편한 각(조화 · 기회 · 목성의 결합)만, 조심 = 힘든 각만(토성은 ${SATURN_MONTH_DAYS}일 넘게 닿아 있는 달마다 셈), 엇갈림 = 둘 다, 정확한 각 없음 = 닿아 있는 것만 있음, 조용함 = 닿아 있는 것도 없음. 그러기 쉬운 때이지 정해진 일이 아님`
    : `${viewName(view, locale)}, one row per month, by the slow planets and the birth chart: good = only easy contacts exact that month (trine, sextile, Jupiter conjunction), take care = only hard ones (Saturn counts in every month it stays in contact for ${SATURN_MONTH_DAYS} days or more), mixed = both, nothing exact = only a contact still running, quiet = not even that. Likelier times, not fixed events`
  return [glanceTitle(locale, head), ...rows].join('\n')
}

/** 재료 → 한 해 한눈에. 적을 것이 없으면 ''. */
export function formatYearGlance(input: YearGlanceInput, locale: Locale): string {
  if (input.natal) return sajuGlance(input, input.natal, locale)
  return input.hits
    ? formatSkyGlance(
        input.view,
        input.today,
        [{ who: '', hits: input.hits, runs: input.runs }],
        locale
      )
    : ''
}
