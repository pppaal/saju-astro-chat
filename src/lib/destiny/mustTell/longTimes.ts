/**
 * 긴 메모(long.ts)의 때 — 물은 때(달, 철, 지금부터 두세 달)와 고른 때마다 까닭과 그 반대쪽, 그 안의 달(월운 · 유월)과
 * 느린 행성이 정확히 닿는 날을 다 적는다. 짧은 메모는 좋은 까닭만 적어서, 답이 권한 날에서 하루나 아흐레 떨어진 힘든
 * 날이 빠졌고, 표에 없는 먼 해의 달은 읽을 수 없었다.
 *
 * 계절의 셈은 times.ts 그대로다. 다만 좋은 때는 그 안의 달도 좋아야 한다: 일주와 부딪히는 앞뒤의 달은 잘라 내고, 부딪히는
 * 달이 절반이 넘거나 힘든 각이 도움 되는 각보다 많으면 좋은 때라고 하지 않는다. 그런 계절뿐이면 하나를 '그나마 나은 때'라고
 * 부른다. 순수.
 */
import { monthWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import type { DayRange } from '@/lib/destiny/askedSpan'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import { isHard, isJoining, plainAspect, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { contactPlain, meant, meetingLegend, meetingPlain } from '@/lib/destiny/mustTell/plain'
import { singleDays, type DayKind, type FirstDays } from '@/lib/destiny/mustTell/singleDays'
import {
  dayText as dayName,
  halves,
  monthText,
  seasonText,
  timeLabel,
  topicName,
  type Season,
} from '@/lib/destiny/mustTell/text'
import {
  countOne,
  countSeasons,
  deciding,
  firstDay,
  nameOf,
  rankSeasons,
  resultOf,
  seasonsFrom,
  type CountedSeason,
  type TimesTopic,
} from '@/lib/destiny/mustTell/times'
import { ziweiFacts } from '@/lib/destiny/mustTell/ziwei'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { contactSpan } from '@/lib/destiny/rawTables/load'
import { monthRow } from '@/lib/destiny/rawTables/saju'
import { bodyName, L, pillarName, relationName } from '@/lib/destiny/rawTables/words'
import { monthRange } from '@/lib/destiny/sheetExtras'
import type { SheetLang, SheetPillar } from '@/lib/destiny/sheetWords'
import type { ExactHit } from '@/lib/destiny/skyScan'

/** 메모의 줄들과, 그 앞에 놓는 '그 안의 달과 날'. */
export interface LongTimes {
  lines: Array<[string, string]>
  details: string[]
  /** 말한 계절들(seasonKey) — 이어 묻는 답에서 되풀이하지 않는다. */
  seasons: string[]
  /** 고른 때를 준비하는 계절들 — 서명하라고 한 철을 이어 묻는 답이 '조심할 때'라고 부르지 않는다. */
  before?: string[]
  /** 고른 때 앞에서 계약하고 서명하라고 한 주들 — 그 주가 든 철이 '조심할 때'면 철마다의 줄이 그 주를 함께 적는다. */
  signed?: DayRange[]
  /** 좋은 때가 없어 대신 고른 '그나마 나은 때'(seasonKey) — 철마다의 줄도 그렇게 부른다. */
  least?: string
  /** 권하는 때(첫 번째 좋은 때, 없으면 그나마 나은 때)나 물은 때의 셈 — 어느 쪽이 나은지 견준다. */
  result?: number
}
/** 앞뒤를 잘라 내도 같은 계절이다. */
const seasonKey = ({ year, month }: Season): string => `${year}-${month}`

// ─── 그 안의 달과 날 ───────────────────────────────────────────────────────────────────

/** 그때에 며칠만 걸친 달은 세지 않는다. */
const DAYS_IN = 10
const monthsOf = (p: TellPerson, { from, through }: DayRange): PeriodWindow[] =>
  p.view.saju ? monthWindows({ start: from, end: through }, p.timeZone) : []
const inside = (w: PeriodWindow, { from, through }: DayRange) =>
  w.endDate >= addDaysYmd(from, DAYS_IN - 1) && w.startDate <= addDaysYmd(through, 1 - DAYS_IN)

const CLASH = ['천간충', '지지충', '지지형']
/** 일주와 부딪히는 달인가. */
const clashes = (p: TellPerson, w: PeriodWindow): boolean =>
  periodRelations(p.view.saju!.natal, w.stem, w.branch).some(
    (r) => r.natalPillar === 'day' && CLASH.includes(r.kind)
  )

type Side = 'soft' | 'hard' | 'other'
/** 합은 행성마다 다르다 — 목성의 것은 도움, 토성과 명왕성의 것은 힘든 것, 천왕성과 해왕성의 것은 어느 쪽도 아니다. */
const CONJUNCTION: Readonly<Record<string, Side>> = {
  Jupiter: 'soft',
  Saturn: 'hard',
  Pluto: 'hard',
}
const sideOf = ({ aspect, body }: ExactHit): Side =>
  aspect === 'conjunction' ? (CONJUNCTION[body] ?? 'other') : isHard(aspect) ? 'hard' : 'soft'
const hitsIn = (p: TellPerson, { from, through }: DayRange) =>
  p.exact.filter((h) => h.ymd >= from && h.ymd <= through)
/** 같은 행성이 같은 자리에 같은 각으로 여러 번 닿아도 하나로 센다. */
const distinct = (hits: readonly ExactHit[]) =>
  new Set(hits.map((h) => `${h.body} ${h.target} ${h.aspect}`)).size

const spanOf = (people: readonly TellPerson[], s: Season): DayRange => ({
  from: firstDay(people[0], s),
  through: s.through,
})

/** 좋은 때는 적어도 이만큼. */
const SHORTEST = 30
/**
 * 일주와 부딪히는 달이 앞이나 뒤에 걸치면 그 달을 뺀 동안 — '좋은 때'의 첫 주나 마지막 주가 부딪히는 달이면 그 주를 권하게
 * 된다. 남는 것이 한 달이 안 되면 null.
 */
function withoutEdges(people: readonly TellPerson[], s: CountedSeason, topic: TimesTopic) {
  let { from, through } = spanOf(people, s)
  const crossed = people.flatMap((p) => monthsOf(p, { from, through }).filter((w) => clashes(p, w)))
  const at = (ymd: string) => crossed.find((w) => w.startDate <= ymd && ymd <= w.endDate)
  for (let w = at(from); w && from <= through; w = at(from)) from = addDaysYmd(w.endDate, 1)
  for (let w = at(through); w && from <= through; w = at(through))
    through = addDaysYmd(w.startDate, -1)
  if (from === firstDay(people[0], s) && through === s.through) return s
  return through < addDaysYmd(from, SHORTEST - 1)
    ? null
    : countOne(people, { year: s.year, month: s.month, from, through, cut: true }, topic)
}

/** 좋은 때라고 부를 수 없는 까닭의 수 — 부딪히는 달, 힘든 각. */
function troubles(people: readonly TellPerson[], s: Season): number {
  const span = spanOf(people, s)
  const months = new Set<string>()
  const bad = new Set<string>()
  for (const p of people)
    for (const w of monthsOf(p, span)) {
      if (!inside(w, span)) continue
      // 시간대가 다른 두 사람은 같은 달이 하루 다르게 시작한다 — 글자로 센다.
      months.add(w.stem + w.branch)
      if (clashes(p, w)) bad.add(w.stem + w.branch)
    }
  const count = (side: Side) =>
    people.reduce((n, p) => n + distinct(hitsIn(p, span).filter((h) => sideOf(h) === side)), 0)
  return (
    Number(months.size > 0 && bad.size * 2 >= months.size) + Number(count('hard') > count('soft'))
  )
}

/** 날의 글 — 태어난 시간을 모르면 정확한 날이 며칠에서 몇 주까지 달라 달까지만, 돈의 때면 날을 말하지 않는다. */
type DayForm = 'day' | 'around' | 'month'
const formOf = (p: TellPerson, topic: TimesTopic | null): DayForm =>
  p.view.person.birthTimeUnknown ? 'around' : topic === 'money' ? 'month' : 'day'
const dayText = (ymd: string, form: DayForm, lang: SheetLang): string =>
  form === 'day'
    ? ymd
    : form === 'month'
      ? monthText(ymd, lang)
      : L(lang, `around ${monthText(ymd, lang)}`, `${monthText(ymd, lang)}쯤`)

/** 각의 뜻과 차트 이름 — 지나는 행성, 각, 태어난 자리. */
function contactParts(
  p: TellPerson,
  h: ExactHit,
  lang: SheetLang
): { plain: string; chart: string } {
  const chart = `${bodyName(h.body, lang)} ${plainAspect(h.aspect, lang)} ${bodyName(h.target, lang)}`
  const side = sideOf(h)
  const plain =
    side === 'other' ? '' : contactPlain({ ...h, easy: side === 'soft' }, lang, p.view.who.love)
  return { plain, chart }
}
/** '말과 서류가 커지고 도움을 받음(목성 삼각 수성)' */
function contactSays(p: TellPerson, h: ExactHit, lang: SheetLang): string {
  const { plain, chart } = contactParts(p, h, lang)
  return meant(plain, chart, lang)
}
const contactText = (p: TellPerson, h: ExactHit, form: DayForm, lang: SheetLang): string =>
  `${dayText(h.ymd, form, lang)} ${contactSays(p, h, lang)}`

/** 한 사람의 월운 줄, 유월 줄, 정확한 날의 줄. */
function insideOf(p: TellPerson, span: DayRange, form: DayForm, lang: SheetLang): string[] {
  const own = (label: string, rows: readonly string[]) =>
    rows.length ? [`${nameOf(p)}${label}: ${rows.join(' // ')}`] : []
  const days = (side: Side) => [
    ...new Set(
      hitsIn(p, span)
        .filter((h) => sideOf(h) === side)
        .sort((a, b) => a.ymd.localeCompare(b.ymd))
        .map((h) => contactText(p, h, form, lang))
    ),
  ]
  return [
    ...own(
      L(lang, 'saju months', '월운'),
      monthsOf(p, span).map((w) => monthRow(p.view, w, lang))
    ),
    ...own(L(lang, 'Zi Wei months', '유월'), ziweiFacts(p, lang).months(span.from, span.through)),
    ...own(L(lang, 'helpful contacts', '도움 되는 각'), days('soft')),
    ...own(L(lang, 'hard contacts', '힘든 각'), days('hard')),
    ...own(L(lang, 'other contacts', '그 밖의 각'), days('other')),
  ]
}
/** plain = 정확한 날 대신 달만 적나 — 날이 다 있으면 답이 철마다 날짜를 줄줄이 옮긴다. */
const detail = (
  title: string,
  people: readonly TellPerson[],
  span: DayRange,
  topic: TimesTopic | null,
  lang: SheetLang,
  {
    usable = [],
    plain,
    ahead,
  }: { usable?: readonly Usable[]; plain?: boolean; ahead?: Usable | null } = {}
): string =>
  [
    title,
    ...usableRow(usable, lang),
    ...(ahead
      ? [`${aheadName(lang)}: ${sidesRow(ahead, `${ahead.from}~${ahead.through}`, lang)}`]
      : []),
    ...people.flatMap((p) => {
      const form = formOf(p, topic)
      return insideOf(p, span, plain && form === 'day' ? 'month' : form, lang)
    }),
  ].join('\n')

export const detailsText = (details: readonly string[], lang: SheetLang): string =>
  details.length
    ? [
        L(
          lang,
          `[MONTHS AND DAYS TO CHOOSE FROM] every month and every contact of the slow planets inside the times named below, for and against, in plain words with the chart name in brackets. ${meetingLegend(lang)}. A usable span leaves out the clashing months and the week around a hard contact; "mixed" means its months and days speak both for and against, so say both. Tell only the few dates that change what they do`,
          `[고르라고 적은 달과 날] 아래에서 말하는 때 안의 달 전부와 느린 행성이 닿는 때 전부, 도움 되는 것과 힘든 것이에요. 뜻을 먼저 적고 차트 이름은 괄호에 적었어요. ${meetingLegend(lang)}이에요. '쓸 수 있는 동안'은 부딪히는 달과 힘든 각의 앞뒤 한 주를 뺀 날들이고, '엇갈림'은 그 안의 달과 날이 서로 다른 말을 한다는 뜻이라 둘 다 말해요. 날짜는 할 일이 달라지는 몇 개만 말해요`
        ),
        ...details,
      ].join('\n')
    : ''

// ─── 쓸 수 있는 동안 ─────────────────────────────────────────────────────────────────────

/** 힘든 날에서 이만큼은 떨어져 있어야 한다. */
const APART = 7
/** 서명은 말과 서류가 막히는 날에서 더 멀리 — 며칠 뒤에 서명해도 그 서류로 서명한다. */
const APART_PAPERS = 14
/** 이보다 짧은 동안은 말하지 않는다. 물은 때이거나 지금 벌어진 일이면 며칠이라도 답이 된다. */
const LEAST_DAYS = { chosen: 14, asked: 7 }
const LEAST_OVERLAP = 5
/** 무엇의 때인가. */
export interface Matter {
  topic: TimesTopic
  /** 가게나 함께 살 집처럼 계약할 자리가 있는 일인가. */
  place?: boolean
  /** 결혼하면서 살 집도 구하나 — 이사할 주도 그 앞에서 고른다. */
  home?: boolean
}
/** 주제마다 유월과 유년의 화록·화기가 들면 그 일에 닿는 궁들. */
const SEATS: Readonly<Record<TimesTopic, readonly string[]>> = {
  general: ['life', 'career', 'wealth', 'travel'],
  work: ['career', 'life', 'wealth'],
  money: ['wealth', 'property', 'career'],
  love: ['spouse', 'life', 'fortune'],
  wedding: ['spouse', 'life', 'fortune'],
  study: ['career', 'life', 'parents'],
  moving: ['property', 'travel', 'life'],
}
/** 계약하고 서명할 것이 있는 일인가 — 있으면 서류와 약속에 걸리는 것을 어디서든 센다. */
const signs = ({ topic, place }: Matter): boolean => !!place || topic === 'work'
/** 화기가 들면 서류에 실수가 나거나(문창) 말로 한 약속이 어긋나는(문곡) 별 — 어느 궁에 들어도 서명에는 걸린다. */
const PAPERS: ReadonlySet<string> = new Set(['wenchang', 'wenqu'])
/** 계약할 자리가 있으면 전택궁도 — 그 자리에서 돈이 막히는 달을 빼고 말하면 이어 물었을 때 제 말을 거둬들인다. */
export const seatsOf = ({ topic, place }: Matter): readonly string[] =>
  place ? [...new Set([...SEATS[topic], 'property'])] : SEATS[topic]

interface Usable extends DayRange {
  /** 그 안의 도움 되는 점과 걸리는 점 — 저마다 제 날짜가 있다. */
  plus: string[]
  minus: string[]
}
/** 이 동안이나 그 가까이에 있는 힘든 각 — 서명할 때면(papers) 말과 서류의 자리인 수성에는 더 멀리서부터 걸린다. */
const hardNear = (p: TellPerson, { from, through }: DayRange, papers: boolean) =>
  p.exact
    .filter((h) => sideOf(h) === 'hard')
    .map((h) => ({ h, apart: papers && h.target === 'Mercury' ? APART_PAPERS : APART }))
    .filter(
      ({ h, apart }) => h.ymd >= addDaysYmd(from, -apart) && h.ymd <= addDaysYmd(through, apart)
    )
/** 서류나 말로 한 약속에 걸리는 유월들. */
const paperMonths = (p: TellPerson, { from, through }: DayRange, lang: SheetLang) =>
  ziweiFacts(p, lang)
    .monthChanges(from, through)
    .filter((x) => x.id === 'ji' && PAPERS.has(x.star))
/** 일주와 부딪히는 달과, 힘든 각의 앞뒤 한 주를 뺀 나머지. 서명할 때는(papers) 서류에 걸리는 것도, 'only' 면 그것만 뺀다. */
function freeDays(
  people: readonly TellPerson[],
  span: DayRange,
  lang: SheetLang,
  papers: 'too' | 'only' | null = null
): DayRange[] {
  const only = papers === 'only'
  const blocked: DayRange[] = people
    .flatMap((p) => [
      ...monthsOf(p, span)
        .filter((w) => !only && clashes(p, w))
        .map((w) => ({ from: w.startDate, through: w.endDate })),
      ...hardNear(p, span, !!papers)
        .filter(({ h }) => !only || h.target === 'Mercury')
        .map(({ h, apart }) => ({
          from: addDaysYmd(h.ymd, -apart),
          through: addDaysYmd(h.ymd, apart),
        })),
      ...(papers ? paperMonths(p, span, lang) : []),
    ])
    .sort((a, b) => a.from.localeCompare(b.from))
  const free: DayRange[] = []
  let from = span.from
  for (const b of blocked) {
    if (b.from > from) free.push({ from, through: addDaysYmd(b.from, -1) })
    if (b.through >= from) from = addDaysYmd(b.through, 1)
  }
  free.push({ from, through: span.through })
  return free.map((x) => ({
    ...x,
    through: x.through < span.through ? x.through : span.through,
  }))
}
const lasts = ({ from, through }: DayRange, days: number) => through >= addDaysYmd(from, days - 1)
/**
 * 그때 안에서 실제로 쓸 수 있는 동안(freeDays). 하루를 골라 적으면 답이 그날을 마감으로 읽어 앞뒤가 맞지 않는 차례를 짜거나,
 * 그날에 걸린 다른 달력의 힘든 점을 빠뜨렸다. 그래서 동안마다 두 달력의 달까지 양쪽을 다 적는다.
 */
const usableSpans = (
  people: readonly TellPerson[],
  span: DayRange,
  matter: Matter,
  least: number,
  form: DayForm,
  lang: SheetLang
): Usable[] =>
  freeDays(people, span, lang)
    .filter((x) => lasts(x, least))
    .map((x) => {
      const { plus, minus } = sidesIn(people, x, matter, form, lang, {
        papers: signs(matter),
        cut: { from: x.from > span.from, through: x.through < span.through },
      })
      return { ...x, plus: grouped(plus, lang), minus: grouped(minus, lang) }
    })
/** 한 동안의 한 가지 — 몇 가지만 말할 때는 rank 가 작은 것부터. */
interface Sided extends DayRange {
  /** 0 은 일주와 부딪히는 달과, 계약할 자리에 든 화록과 화기, 서명할 때 서류와 약속에 걸리는 것. */
  rank: number
  /** 서류나 약속에 걸리나 — 준비하는 달의 줄에서 빠지지 않는다. bare 는 두 사람에게 같은 달일 때의 글. */
  paper?: boolean
  bare?: string
  /** 날짜와 차트 이름을 뺀 글 — 같은 말을 되풀이하지 않는다. */
  what: string
  who: string
  when: string
  /** 뜻과 차트 이름. plain 과 chart 는 그 둘을 따로 — 한 달이 두 자리에 걸리면 뜻은 한 번만 적는다. */
  says: string
  plain?: string
  chart?: string
  /** 어느 달이 어느 기둥에 닿나('癸卯 day') — 두 사람에게 같은 달이면 한 번만 적는다(together). */
  month?: string
  /** 가까운 사람과의 일인가 — 다툼에는 이런 것만 말한다(hardAhead). */
  close?: boolean
}
const sidedText = ({ who, when, says }: Sided): string => `${who}${when && `${when} `}${says}`
const gather = (xs: readonly Sided[], keyOf: (x: Sided) => string): Sided[][] => {
  const same = new Map<string, Sided[]>()
  for (const x of xs) same.set(keyOf(x), [...(same.get(keyOf(x)) ?? []), x])
  return [...same.values()]
}
/** 한 달의 천간과 지지가 같은 뜻으로 함께 걸리면 '일터에서 부딪힘(월 癸 충, 월 丑 충)'. */
const joined = (xs: readonly Sided[], lang: SheetLang): Sided[] =>
  gather(xs, (x) => (x.plain ? `${x.who}${x.when} ${x.plain}` : `${x.who}${x.when} ${x.says}`)).map(
    ([x, ...more]) =>
      more.length && x.plain
        ? { ...x, says: meant(x.plain, [x, ...more].map((y) => y.chart).join(', '), lang) }
        : x
  )
/**
 * 한 달이 두 사람에게 다 걸리면 두 이름으로 한 번만: '{A}·{B} 2027-03-06~2027-04-04 … 부딪힘({A} 일 酉 충, {B} 일 丁 충)'.
 * 저마다 한 줄씩 적으면 몇 가지만 말하는 줄에서 그 한 달이 자리를 다 차지해 다른 달이 빠진다.
 */
function together(xs: readonly Sided[], lang: SheetLang): Sided[] {
  const rows = joined(xs, lang)
  const months = gather(
    rows.filter((x) => x.month),
    (x) => x.month!
  ).filter((all) => new Set(all.map((x) => x.who)).size > 1)
  const whole = (all: readonly Sided[]): Sided => {
    const parts = gather(all, (x) => x.plain ?? x.says).map((same) => {
      const own = same.map((x) => x.who + (x.chart ?? x.says)).join(', ')
      return meant(same[0].plain ?? '', own, lang)
    })
    const who = `${[...new Set(all.map((x) => x.who.trim()))].join('·')} `
    const what = who + all.map((x) => x.what).join(' ')
    const rank = Math.min(...all.map((x) => x.rank))
    return { ...all[0], who, what, rank, says: parts.join('·'), plain: undefined }
  }
  return rows.flatMap((x) => {
    const all = months.find((ys) => ys.includes(x))
    return !all ? x : all[0] === x ? whole(all) : []
  })
}
/** 같은 말은 한 번만 쓰고 날짜를 모은다 — 'Ivy 2027-03-09·2027-05-17 …'. 되풀이가 답까지 되풀이하게 한다. */
const grouped = (xs: readonly Sided[], lang: SheetLang): string[] =>
  gather(together(xs, lang), (x) => x.who + x.says).map((all) =>
    sidedText({ ...all[0], when: [...new Set(all.map((x) => x.when))].join('·') })
  )
/** 마음, 말, 사랑, 화 — 이 자리에 힘든 각이 닿으면 가까운 사람과 부딪힌다. */
const CLOSE: ReadonlySet<string> = new Set(['Moon', 'Mercury', 'Venus', 'Mars'])
/**
 * 한 동안의 양쪽 — 느린 행성의 도움 되는 각, 일주와의 합, 월주와의 충과 형, 그 일에 닿는 궁의 화록과 화기. all 이면 '쓸 수
 * 있는 동안'에는 없는 것까지: 일주와 부딪히는 달과 힘든 각. papers 면 서류와 약속에 걸리는 것을 어느 궁에서든. near 면 힘든
 * 각은 이 동안의 가까이에 있는 것까지(hardNear).
 */
function sidesIn(
  people: readonly TellPerson[],
  span: DayRange,
  matter: Matter,
  form: DayForm | null,
  lang: SheetLang,
  {
    all = false,
    papers = false,
    near = false,
    least = LEAST_OVERLAP,
    cut = {},
  }: {
    all?: boolean
    papers?: boolean
    near?: boolean
    least?: number
    /** 이 동안의 처음이나 끝이 그달 안의 다른 까닭으로 끊긴 곳인가 — 철이나 물은 때의 끝에서만 달을 제 날짜로 적는다. */
    cut?: { from?: boolean; through?: boolean }
  } = {}
): { plus: Sided[]; minus: Sided[] } {
  const seats = seatsOf(matter)
  const { today } = people[0].view
  const whole = (own: DayRange, { from, through }: DayRange) =>
    `${cut.from ? from : own.from > today ? own.from : today}~${cut.through ? through : own.through}`
  const plus: Sided[] = []
  const minus: Sided[] = []
  /**
   * 끝에 며칠만 걸친 달은 이 동안의 이야기가 아니다. 철이 끝나서 끊긴 달은 제 날짜를 적는다 — 2월 28일에 끝난다고 하면
   * 3월 7일까지라고 적힌 표와 다른 말이 된다.
   */
  const during = (
    to: Sided[],
    rank: number,
    who: string,
    own: DayRange,
    [what, says]: readonly [what: string, says: string],
    {
      paper = false,
      ...more
    }: Pick<Sided, 'paper' | 'bare' | 'plain' | 'chart' | 'month' | 'close'> = {}
  ) => {
    const from = own.from > span.from ? own.from : span.from
    const through = own.through < span.through ? own.through : span.through
    if (lasts({ from, through }, paper ? Math.min(least, near ? 1 : DAYS_IN) : least))
      to.push({
        from,
        through,
        rank,
        what: who + what,
        who,
        when: whole(own, { from, through }),
        says,
        paper,
        ...more,
      })
  }
  for (const p of people) {
    const who = nameOf(p)
    const soft = hitsIn(p, span).filter((h) => sideOf(h) === 'soft')
    const inside = hitsIn(p, span).filter((h) => sideOf(h) === 'hard')
    const hard = near ? hardNear(p, span, papers).map(({ h }) => h) : inside
    for (const h of [...soft, ...(all ? hard : [])]) {
      const helps = sideOf(h) === 'soft'
      const paper = papers && !helps && h.target === 'Mercury'
      ;(helps ? plus : minus).push({
        from: h.ymd,
        through: h.ymd,
        rank: paper ? 0 : 2,
        what: `${who}${h.body} ${h.target}`,
        who,
        when: dayText(h.ymd, form ?? formOf(p, matter.topic), lang),
        says: contactSays(p, h, lang),
        paper,
        close: CLOSE.has(h.target),
      })
    }
    for (const w of monthsOf(p, span))
      for (const r of periodRelations(p.view.saju!.natal, w.stem, w.branch)) {
        const pillar = r.natalPillar as SheetPillar
        const chart = `${pillarName(pillar, lang)} ${r.natalChar} ${relationName(r.kind, lang)}`
        const plain = meetingPlain(r.kind, pillar, lang)
        const text = [plain, meant(plain, chart, lang)] as const
        const own = { from: w.startDate, through: w.endDate }
        const parts = {
          month: `${w.stem}${w.branch} ${pillar}`,
          close: pillar === 'day',
          ...(plain ? { plain, chart } : {}),
        }
        if (pillar === 'day' && isJoining(r.kind)) during(plus, 1, who, own, text, parts)
        if (CLASH.includes(r.kind) && (pillar === 'month' || (all && pillar === 'day')))
          during(minus, pillar === 'day' ? 0 : 3, who, own, text, parts)
      }
    for (const x of ziweiFacts(p, lang).monthChanges(span.from, span.through)) {
      const paper = papers && x.id === 'ji' && PAPERS.has(x.star)
      if (!paper && !seats.includes(x.palace)) continue
      const rank = paper || (matter.place && x.palace === 'property') ? 0 : 1
      during(x.id === 'lu' ? plus : minus, rank, who, x, [x.text, x.text], {
        paper,
        bare: x.bare,
        close: x.palace === 'spouse',
      })
    }
  }
  return { plus, minus }
}

/** 유월의 화기는 두 사람에게 같은 달에 온다 — 서류에 걸리는 달은 둘의 이름을 모아 한 번만 적는다. */
function once(papers: readonly Sided[]): Sided[] {
  const months = new Map<string, Sided[]>()
  for (const x of papers) {
    const key = `${x.from} ${x.bare ?? x.who + x.what}`
    months.set(key, [...(months.get(key) ?? []), x])
  }
  return [...months.values()].map((all) =>
    all.length > 1 && all[0].bare
      ? { ...all[0], who: `${all.map((x) => x.who.trim()).join('·')} `, says: all[0].bare }
      : all[0]
  )
}

/** 몇 가지만 — 먼저 말할 것부터 골라 날짜 순서로. 같은 말은 한 번만. */
function few(xs: readonly Sided[], most: number, skip: ReadonlySet<string> = new Set()): Sided[] {
  const byDay = (a: Sided, b: Sided) => a.from.localeCompare(b.from)
  return [...xs]
    .sort((a, b) => a.rank - b.rank || byDay(a, b))
    .filter(
      (x, i, all) =>
        !skip.has(x.what) && all.findIndex((y) => y.what === x.what && y.from === x.from) === i
    )
    .slice(0, most)
    .sort(byDay)
}

/** 이만큼은 드는 달만 — 며칠만 걸친 달을 그 동안의 이야기로 적지 않는다. */
const HALF_MONTH = 15
/** 고른 때의 앞 넉 달 — 계약, 대출, 공사, 알리는 일이 여기 든다. */
const MONTHS_AHEAD_OF = 4
/** 이보다 짧게 남았으면 그때가 곧 지금이다. */
const LEAST_AHEAD = 14
/** 목록의 줄에는 힘든 것 둘까지, 계약할 자리가 있으면 하나 더. 서류와 약속에 걸리는 것은 그 밖에 다. */
const HARD_AHEAD = 2

/** 서명한 뒤에 이만큼은 남긴다 — 심사와 공사, 짐 싸기가 그 뒤에 있다. */
const AFTER_SIGNING = 28
/** 서명할 동안은 두 주에서 한 달. */
const SIGNING = { least: 14, most: 31 }
/** 서명과 시작 사이가 두 달을 넘으면 그 뒤 한 달마다 한 가지씩 뺀다 — 석 달을 비워 두고 기다려 주는 집이나 가게는 드물다. */
const WAITING = { free: 62, month: 30 }
/** 살 집에 들어가고 결혼하기까지 적어도 이만큼 — 큰일 둘을 한 주에 놓지 않는다. */
const BEFORE_WEDDING = 14
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000
/** 이어진 날들을 달이 바뀌는 날에서 끊어, 거기서 나오는 동안을 다. */
function stretches({ from, through }: DayRange, turns: readonly string[]): DayRange[] {
  const starts = [...new Set([from, ...turns.filter((d) => d > from && d <= through)])].sort()
  const ends = [...starts.slice(1).map((d) => addDaysYmd(d, -1)), through]
  return starts.flatMap((start, i) => {
    const last = addDaysYmd(start, SIGNING.most - 1)
    return ends
      .slice(i)
      .map((end) => ({ from: start, through: end < last ? end : last }))
      .filter((x) => lasts(x, SIGNING.least))
  })
}
/** 고른 두 주에서 한 달 — good 이면 걸리는 데가 없고, 힘든 것만 있지도 않다. */
interface Weeks extends Usable {
  good: boolean
}
/**
 * 이 동안에서 무엇을 하기 가장 나은 두 주에서 한 달 — 양쪽을 다 적는다. 앞 넉 달의 힘든 것만 적으면 답이 가장 큰 서명이나
 * 이사를 하필 그 일로 힘든 주에 놓고, 그 말을 하지 않는다. papers 는 서명하는 일 — 부딪히는 달과 힘든 각, 서류나 약속에
 * 걸리는 달을 다 피할 데가 없으면 서류라도 성한 동안을, 그것도 없으면 그나마 나은 동안을 거기 걸리는 것의 날짜까지 다 적는다.
 */
function weeksIn(
  people: readonly TellPerson[],
  span: DayRange,
  matter: Matter,
  { papers }: { papers: boolean },
  lang: SheetLang
): Weeks | null {
  const turns = people.flatMap((p) => [
    ...monthsOf(p, span).map((w) => w.startDate),
    ...ziweiFacts(p, lang)
      .monthChanges(span.from, span.through)
      .map((x) => x.from),
  ])
  const weigh = (xs: readonly Sided[]) =>
    [...new Map(xs.map((x) => [x.what, x])).values()].reduce((n, x) => n + (x.rank ? 1 : 2), 0)
  const best = (from: readonly DayRange[], all: boolean) =>
    from
      .flatMap((x) => stretches(x, turns))
      .map((x) => {
        const cut = { from: true, through: true }
        const side = { all, near: all, papers, cut }
        const { plus, minus } = sidesIn(people, x, matter, 'day', lang, side)
        const wait = daysBetween(x.through, addDaysYmd(span.through, AFTER_SIGNING)) - WAITING.free
        const result = weigh(plus) - weigh(minus) - Math.max(0, Math.ceil(wait / WAITING.month))
        return { ...x, plus, minus, helps: weigh(plus), result }
      })
      .sort(
        (a, b) =>
          b.result - a.result ||
          b.helps - a.helps ||
          daysBetween(b.from, b.through) - daysBetween(a.from, a.through) ||
          b.from.localeCompare(a.from)
      )[0]
  const clear = best(freeDays(people, span, lang, papers ? 'too' : null), false)
  // 다 피할 데가 없으면 서류부터 — 서명할 때를 고르면서 서류가 잘못되는 주를 권하지 않는다.
  const sound = clear ?? (papers ? best(freeDays(people, span, lang, 'only'), true) : undefined)
  const x = sound ?? best([span], true)
  if (!x) return null
  // 그 동안 내내인 것에는 같은 날짜를 되풀이하지 않는다.
  const sideText = (xs: readonly Sided[]) =>
    grouped(
      xs.map((y) => (y.from === x.from && y.through === x.through ? { ...y, when: '' } : y)),
      lang
    )
  return {
    from: x.from,
    through: x.through,
    plus: sideText(x.plus),
    minus: sideText(x.minus),
    good: !!clear && (x.plus.length > 0 || !x.minus.length),
  }
}
const weeksText = (
  weeks: Weeks,
  [best, least]: readonly [best: string, least: string],
  days: string,
  lang: SheetLang
): string =>
  [`${weeks.good ? best : least}: ${sidesRow(weeks, spanName(weeks, lang), lang)}`, days]
    .filter(Boolean)
    .join(' | ')

/** 결혼과 이사는 주말, 서명과 첫 출근은 평일부터. 가게 문을 여는 날은 어느 요일이든. */
const FIRST_DAYS: Partial<Record<TimesTopic, FirstDays>> = {
  wedding: 'weekend',
  moving: 'weekend',
  work: 'weekday',
  study: 'weekday',
}
/** 일주 말고 또 견줄 기둥 — 일은 일터의 월주, 두루 보는 때는 어른의 연주까지. */
const BESIDE: Partial<Record<TimesTopic, readonly SheetPillar[]>> = {
  work: ['month'],
  general: ['month', 'year'],
}
const dayKind = ({ topic, place }: Matter): DayKind => ({
  first: topic === 'work' && place ? null : (FIRST_DAYS[topic] ?? null),
  beside: BESIDE[topic] ?? [],
})
/** 달력에 물어보는 차례 — 먼저 말하는 때부터(n), 한 때에서는 그때, 서명, 이사, 그리고 그때의 다음 동안. */
const TURN = { time: 0, sign: 1, move: 2, next: 3, apart: 10 }
/** 이 동안들의 뺄 날과 고를 날(singleDays.ts). papers 면 말과 서류가 막히는 날에서 더 멀리 고른다. */
const daysIn = (
  people: readonly TellPerson[],
  spans: readonly DayRange[],
  { turn, papers = false, ...kind }: DayKind & { turn: number; papers?: boolean },
  lang: SheetLang
): string =>
  singleDays(
    people,
    spans.map(({ from, through }, i) => {
      const soft = people
        .flatMap((p) => hitsIn(p, { from, through }))
        .filter((h) => sideOf(h) === 'soft')
      const hard = people.flatMap((p) => hardNear(p, { from, through }, papers))
      return {
        from,
        through,
        helped: new Set(soft.map((h) => h.ymd)),
        hard: hard.map(({ h, apart }) => ({
          from: addDaysYmd(h.ymd, -apart),
          through: addDaysYmd(h.ymd, apart),
        })),
        turn: turn + i * TURN.next,
      }
    }),
    kind,
    lang
  )
/**
 * 시작하는 날(start) 앞에서 계약하고 서명할 주와, 결혼하면서 살 집도 구하면(home) 그 뒤 이사해 들어갈 주. 이사는 서명하고 네
 * 주 뒤부터 결혼하기 두 주 앞까지에서 고르고, 그만큼 남지 않으면 그렇다고 적는다.
 */
function signing(
  people: readonly TellPerson[],
  from: string,
  start: string,
  matter: Matter,
  turn: number,
  lang: SheetLang
): { steps: string[]; sign?: DayRange } {
  if (!signs(matter)) return { steps: [] }
  // 날을 셀 수 없으면 그 까닭을 — 말하지 않으면 답이 아무 주나 고르거나, 서명 이야기를 통째로 뺀다.
  if (people.some((p) => p.view.person.birthTimeUnknown))
    return {
      steps: [
        L(
          lang,
          'weeks to sign before it: not picked, because the birth time is not known',
          '그 앞에 계약하고 서명할 주: 태어난 시간을 몰라서 고르지 않음'
        ),
      ],
    }
  if (people.some((p) => formOf(p, matter.topic) !== 'day')) return { steps: [] }
  const weeksBefore = (days: number) =>
    weeksIn(people, { from, through: addDaysYmd(start, -days) }, matter, { papers: true }, lang)
  const before = matter.home ? weeksBefore(AFTER_SIGNING + SIGNING.least + BEFORE_WEDDING) : null
  const sign = before ?? weeksBefore(AFTER_SIGNING)
  const move = before
    ? weeksIn(
        people,
        {
          from: addDaysYmd(before.through, AFTER_SIGNING),
          through: addDaysYmd(start, -BEFORE_WEDDING - 1),
        },
        { topic: 'moving', place: true },
        { papers: false },
        lang
      )
    : null
  const steps = [
    sign
      ? weeksText(
          sign,
          [
            L(lang, 'best weeks before it to sign', '그 앞에 계약하고 서명하기 가장 나은 때'),
            L(
              lang,
              'no good weeks before it to sign, the least difficult',
              '그 앞에 계약하고 서명하기 좋은 때는 없음, 그나마 나은 때'
            ),
          ],
          daysIn(
            people,
            [sign],
            { ...dayKind(matter), first: 'weekday', turn: turn + TURN.sign, papers: true },
            lang
          ),
          lang
        )
      : '',
    move
      ? weeksText(
          move,
          [
            L(lang, 'best weeks to move in after signing', '서명하고 나서 이사하기 가장 나은 때'),
            L(
              lang,
              'no good weeks to move in between signing and the wedding, the least difficult',
              '서명하고 나서 결혼 전에 이사하기 좋은 때는 없음, 그나마 나은 때'
            ),
          ],
          daysIn(people, [move], { beside: [], first: 'weekend', turn: turn + TURN.move }, lang),
          lang
        )
      : matter.home
        ? L(
            lang,
            'too few weeks before the wedding to sign and move in as well',
            '결혼 전에 계약하고 이사까지 하기에는 날이 모자람'
          )
        : '',
  ]
  return { steps, ...(sign ? { sign: { from: sign.from, through: sign.through } } : {}) }
}
/**
 * 그 앞 넉 달의 양쪽과, 서명하기 나은 동안, 힘든 것 몇. 때만 적으면 답이 준비할 일을 그 앞의 힘든 달에 놓고, 이어 물으면 제 말을
 * 거둬들인다.
 */
function aheadOf(
  people: readonly TellPerson[],
  start: string,
  matter: Matter,
  turn: number,
  lang: SheetLang
): { span: Usable; steps: string[]; sign?: DayRange } | null {
  const { today } = people[0].view
  const [year, month] = start.split('-').map(Number)
  const first = monthRange(after({ year, month }, -MONTHS_AHEAD_OF)).from
  const from = first > today ? first : today
  const through = addDaysYmd(start, -1)
  if (through < addDaysYmd(from, LEAST_AHEAD - 1)) return null
  const { plus, minus } = sidesIn(people, { from, through }, matter, null, lang, {
    all: true,
    papers: signs(matter),
    least: HALF_MONTH,
  })
  if (!plus.length && !minus.length) return null
  const paper = once(minus.filter((x) => x.paper))
  const most = Math.max(1, HARD_AHEAD + Number(!!matter.place) - paper.length)
  const others = few(
    together(
      minus.filter((x) => !x.paper),
      lang
    ),
    most
  )
  const byDay = [...paper, ...others].sort((a, b) => a.from.localeCompare(b.from))
  const hard = grouped(byDay, lang).join(', ')
  const { steps, sign } = signing(people, from, start, matter, turn, lang)
  return {
    span: { from, through, plus: grouped(plus, lang), minus: grouped(minus, lang) },
    sign,
    steps: [
      ...steps,
      hard
        ? `${L(lang, 'hard in the four months of preparing before it', '준비하는 앞 넉 달에 힘든 때')}: ${hard}`
        : '',
    ],
  }
}

const mixed = ({ plus, minus }: Usable) => plus.length > 0 && minus.length > 0
const usableName = (lang: SheetLang) => L(lang, 'usable spans', '쓸 수 있는 동안')
const spanName = (x: Usable, lang: SheetLang) =>
  `${x.from}~${x.through}${mixed(x) ? L(lang, ' (mixed)', '(엇갈림)') : ''}`
/** 목록의 줄에 붙는 것 — 언제부터 언제까지와, 그 안의 두 쪽이 엇갈리는지만. */
const usableText = (spans: readonly Usable[], lang: SheetLang): string =>
  spans.length ? `${usableName(lang)}: ${spans.map((x) => spanName(x, lang)).join(', ')}` : ''
const aheadName = (lang: SheetLang) => L(lang, 'four months before it', '그 앞 넉 달')
/** '2027-09-08~2027-10-07 | 도움: … | 힘듦: …'. */
function sidesRow({ plus, minus }: Pick<Usable, 'plus' | 'minus'>, name: string, lang: SheetLang) {
  const side = (label: string, xs: readonly string[]) =>
    xs.length ? ` | ${label}: ${xs.join(', ')}` : ''
  return name + side(L(lang, 'for', '도움'), plus) + side(L(lang, 'against', '힘듦'), minus)
}
/** 달과 날의 줄 — 동안마다 양쪽을 다. */
const usableRow = (spans: readonly Usable[], lang: SheetLang): string[] =>
  spans.length
    ? [
        `${usableName(lang)}: ${spans.map((x) => sidesRow(x, spanName(x, lang), lang)).join(' // ')}`,
      ]
    : []
/** 돈의 때와, 태어난 시간을 모르는 사람의 때에는 날을 고르지 않는다. */
const usableOf = (
  people: readonly TellPerson[],
  span: DayRange,
  matter: Matter,
  lang: SheetLang,
  { asked, form = 'day' }: { asked?: boolean; form?: DayForm } = {}
): Usable[] =>
  people.every((p) => formOf(p, matter.topic) === 'day') && people.some((p) => p.view.sky)
    ? usableSpans(people, span, matter, asked ? LEAST_DAYS.asked : LEAST_DAYS.chosen, form, lang)
    : []

/** 시작할 수 있는 첫날 — 고른 때의 첫날이 부딪히는 달이면 쓸 수 있는 동안의 첫날이다. 그 앞 넉 달도 여기서 센다. */
const beginning = (usable: readonly Usable[], first: string): string => usable[0]?.from ?? first

/** 때 하나의 줄에 적는 그 안의 힘든 때 — 한 줄로만 말하는 때면 하나. 그 밖의 달에도 있으면 달마다 하나씩 더. */
const HARD_INSIDE = { full: 3, light: 1 }
/** 가운데 날이 든 달 — 4월 4일부터 5월 4일까지는 4월이다. */
const monthOfSpan = ({ from, through }: DayRange): string =>
  addDaysYmd(from, Math.floor(daysBetween(from, through) / 2)).slice(0, 7)
/**
 * 쓸 수 있는 동안을 고르지 못하는 때 — 태어난 시간을 모르거나, 사주만 보거나, 한 줄로만 말하는 때 — 의 그 안에서 힘든 달과
 * 날. 이것이 없으면 '좋은 때'라고 한 석 달 가운데 부딪히는 한 달을 답이 말하지 않는다. 힘든 데가 있는 달은 다 부른다 — 4월만
 * 적으면 답이 4월에 정하고 5월에 서명하라고 하면서 5월의 부딪힘은 말하지 않는다.
 */
function hardInside(
  people: readonly TellPerson[],
  span: DayRange,
  matter: Matter,
  { most, plain }: { most: number; plain?: boolean },
  lang: SheetLang
): string {
  const form = plain && people.every((p) => !p.view.person.birthTimeUnknown) ? 'month' : null
  const { minus } = sidesIn(people, span, matter, form, lang, { all: true, least: HALF_MONTH })
  const rows = together(minus, lang)
  const first = few(rows, most)
  const told = new Set(first.map(monthOfSpan))
  const others = gather(
    rows.filter((x) => !told.has(monthOfSpan(x))),
    monthOfSpan
  ).flatMap((xs) => few(xs, 1))
  const hard = grouped(few([...first, ...others], Infinity), lang)
  return hard.length ? `${L(lang, 'hard inside it', '그 안에서 힘든 때')}: ${hard.join(', ')}` : ''
}

// ─── 때를 고르기 ─────────────────────────────────────────────────────────────────────────

export interface LongTimesOptions {
  years: readonly number[]
  /** 이 답과 앞의 답이 이미 말한 계절(seasonKey) — 다시 꺼내지 않는다. */
  skip: ReadonlySet<string>
  /** 앞의 답이 고른 때를 준비하는 계절 — 조심할 때로 꺼내지 않는다(LongTimes.before). */
  prepared?: ReadonlySet<string>
  /** 이날 앞에 시작하는 계절만 — '내년 여름'이나 지금을 묻는 말에 2029년으로 답하지 않는다. */
  until?: string
  /** 이날까지 끝나는 계절만 — '여섯 달 안에'라고 한 사람에게 아홉 달 뒤의 때를 권하지 않는다. */
  last?: string
  /** 앞의 답이 이미 다른 때를 말했나. */
  another?: boolean
  /** 좋은 때를 몇 개까지 — 때를 묻지 않았으면 하나. */
  most?: number
  /** 물은 때가 있나 — 그 셈(result)이 있으면 고른 때가 그보다 나은지 못한지 적는다. */
  asked?: { result?: number }
  /** 힘든 때를 물었나 — 조심할 때가 먼저 오고, 앞의 답이 말했어도 다시 말한다. */
  hard?: boolean
  /** 때를 묻지 않았나 — 때 하나를 한 줄로만. 그 안의 달과 날까지 주면 답의 넷 가운데 하나가 달력이 된다. */
  light?: boolean
}

/** 좋은 때 둘까지(없으면 그나마 나은 때 하나)와 조심할 때 하나. */
export function pickLongSeasons(
  people: readonly TellPerson[],
  topic: TimesTopic,
  { years, skip, prepared, until, last, hard, most = 2 }: LongTimesOptions
): { good: CountedSeason[]; least: CountedSeason | null; care: CountedSeason | null } {
  const { best, worst } = rankSeasons(people, topic, years)
  const inTime = (s: Season) => (!until || s.from < until) && (!last || s.through <= last)
  const fresh = (s: Season) => !skip.has(seasonKey(s)) && inTime(s)
  const rows = best.filter(fresh)
  const good = rows
    .flatMap((s) => withoutEdges(people, s, topic) ?? [])
    .filter((s) => resultOf(s) >= 1 && !troubles(people, s))
    .sort((a, b) => resultOf(b) - resultOf(a))
    .slice(0, most)
  // 이미 좋은 때를 말했으면 '그나마 나은 때'를 새로 꺼내지 않는다.
  const least =
    good.length || skip.size
      ? null
      : (rows.map((s) => ({ s, n: troubles(people, s) })).sort((a, b) => a.n - b.n)[0]?.s ?? null)
  const named = least ? [least] : good
  const below = named.length ? Math.min(...named.map(resultOf)) : Infinity
  const taken = new Set(named.map(seasonKey))
  const care =
    worst.find((s) => {
      const key = seasonKey(s)
      if (hard ? !inTime(s) : !fresh(s) || prepared?.has(key)) return false
      if (taken.has(key) || resultOf(s) >= below) return false
      // 반반인 철은 조심할 때가 아니다 — 철마다의 줄(standing)과 같은 셈이어야 한 철이 두 이름을 갖지 않는다.
      if (!hard && resultOf(s) >= 0) return false
      // '지금 이직해도 돼요?' 에 좋은 때라고 답할 석 달을 '언제 이직할까요?' 에서 조심할 때라고 부르지 않는다.
      return !!hard || !goodPart(people, s, topic)
    }) ?? null
  return { good, least, care }
}

/** 이 동안들에 걸친 계절들. */
const preparing = (today: string, spans: readonly DayRange[]): string[] =>
  seasonsFrom(today)
    .filter((s) => spans.some((x) => s.from <= x.through && x.from <= s.through))
    .map(seasonKey)

const leastLabel = (lang: SheetLang) => L(lang, 'Least difficult time', '그나마 나은 때')
const helpfulThen = (lang: SheetLang) => L(lang, 'helpful then', '그때 도움 되는 점')
const hardThen = (lang: SheetLang) => L(lang, 'hard then', '그때 힘든 점')
/** 도움 되는 것이 하나도 없어도 고른 까닭 — 힘든 것이 가장 적어서다(pickLongSeasons). */
const leastWhy = (lang: SheetLang) =>
  L(lang, 'the least against it of the times looked at', '살펴본 때 가운데 힘든 것이 가장 적음')
const lineOf = (parts: readonly string[]) => parts.filter(Boolean).join(' / ')

/** 고른 때가 물은 때보다 나은가 — 둘 다 될 때 어느 쪽이 나은지 답이 분명히 말하게. */
const against = (more: number, lang: SheetLang): string =>
  more > 0
    ? L(lang, 'better than the time they ask about', '물은 때보다 나음')
    : more < 0
      ? L(lang, 'not as good as the time they ask about', '물은 때만 못함')
      : L(lang, 'about as good as the time they ask about', '물은 때와 비슷함')

export function longTimes(
  people: readonly TellPerson[],
  matter: Matter,
  opts: LongTimesOptions,
  lang: SheetLang
): LongTimes {
  const { topic } = matter
  const { good, least, care } = pickLongSeasons(people, topic, opts)
  const { today } = people[0].view
  const { light } = opts
  const label = (n: 1 | 2 | 'care') => timeLabel(n, lang, opts.another)
  type Chosen = readonly [label: string, s: CountedSeason, isCare: boolean]
  const careful: Chosen[] =
    care && !light ? [[opts.hard ? timeLabel('care', lang) : label('care'), care, true]] : []
  const chosen: Chosen[] = [
    ...(opts.hard ? careful : []),
    ...good.map((s, i) => [label(i ? 2 : 1), s, false] as const),
    ...(least ? [[leastLabel(lang), least, false] as const] : []),
    ...(opts.hard ? [] : careful),
  ]
  /** 정확한 날은 첫 번째 때에만 — 물은 때가 있으면 그것이 첫 번째다. */
  const isPlain = (i: number) => i > 0 || !!opts.asked
  const askedResult = opts.asked?.result
  const usable = chosen.map(([, s, isCare], i) =>
    isCare || light
      ? []
      : usableOf(people, spanOf(people, s), matter, lang, { form: isPlain(i) ? 'month' : 'day' })
  )
  const begins = chosen.map(([, s], i) => beginning(usable[i], firstDay(people[0], s)))
  const turnOf = (i: number) => (i + Number(!!opts.asked)) * TURN.apart
  const ahead = chosen.map(([, , isCare], i) =>
    isCare || light ? null : aheadOf(people, begins[i], matter, turnOf(i), lang)
  )
  const signed = ahead.flatMap((x) => x?.sign ?? [])
  // 서명하라고 한 철을 조심할 때로 꺼내지 않는다 — 다른 철을 고른다.
  const signing = preparing(today, signed)
  if (care && !opts.hard && signing.includes(seasonKey(care)))
    return longTimes(
      people,
      matter,
      { ...opts, prepared: new Set([...(opts.prepared ?? []), ...signing]) },
      lang
    )
  /** 뒤의 때에는 앞 넉 달의 힘든 것만 — 준비할 일을 그 달에 놓지 않으면 된다. */
  const aheadRow = (i: number): Usable | undefined => {
    const span = ahead[i]?.span
    if (!span || !isPlain(i)) return span
    return span.minus.length ? { ...span, plus: [] } : undefined
  }
  return {
    lines: chosen.map(([name, s, isCare], i) => {
      const other = deciding(people, s, isCare ? s.plus : s.minus, lang)
      const why = deciding(people, s, isCare ? s.minus : s.plus, lang)
      const inner =
        isCare || usable[i].length
          ? ''
          : hardInside(
              people,
              spanOf(people, s),
              matter,
              { most: light ? HARD_INSIDE.light : HARD_INSIDE.full, plain: isPlain(i) },
              lang
            )
      return [
        name,
        lineOf([
          seasonText(s, today, lang),
          isCare || askedResult === undefined ? '' : against(resultOf(s) - askedResult, lang),
          why || (s === least ? leastWhy(lang) : ''),
          other ? `${(isCare ? helpfulThen : hardThen)(lang)}: ${other}` : '',
          usableText(usable[i], lang),
          daysIn(people, usable[i], { ...dayKind(matter), turn: turnOf(i) }, lang),
          inner,
          ...(ahead[i]?.steps ?? []),
        ]),
      ]
    }),
    details: light
      ? []
      : chosen.map(([name, s], i) =>
          detail(`${name}, ${seasonText(s, today, lang)}`, people, spanOf(people, s), topic, lang, {
            usable: usable[i],
            plain: isPlain(i),
            ahead: aheadRow(i),
          })
        ),
    seasons: chosen.map(([, s]) => seasonKey(s)),
    before: preparing(
      today,
      ahead.flatMap((x) => x?.span ?? [])
    ),
    signed,
    ...(least && { least: seasonKey(least) }),
    result: chosen.flatMap(([, s, isCare]) => (isCare ? [] : resultOf(s)))[0],
  }
}

// ─── 물은 때 ─────────────────────────────────────────────────────────────────────────

/** 질문이 짚은 동안 — 이어진 달들의 첫날과 마지막 날. now 는 '지난주에', '요즘'처럼 지금 벌어진 일을 물은 것. */
export interface AskedTime extends DayRange {
  now?: boolean
}
/** 지금부터 다음다음 달 끝까지 — 두세 달. */
export function nextMonths(today: string): AskedTime {
  const [year, month] = today.split('-').map(Number)
  return { from: today, through: monthRange(after({ year, month }, 2)).through, now: true }
}

/** 물은 때 안에서 좋은 때라고 부를 수 있는 동안 — 없으면 null. */
function goodPart(people: readonly TellPerson[], s: CountedSeason, topic: TimesTopic) {
  const good = withoutEdges(people, s, topic)
  return good && resultOf(good) >= 1 && !troubles(people, good) ? good : null
}
/** 물은 때가 고른 때와 같은 셈으로 어느 쪽인지 — 좋은 때, 조심할 때, 반반. */
function standing(
  people: readonly TellPerson[],
  s: CountedSeason,
  topic: TimesTopic,
  lang: SheetLang
): string {
  const good = goodPart(people, s, topic)
  if (good) {
    const [from, through] = [dayName(good.from, lang), dayName(good.through, lang)]
    const [late, early] = [good.from > spanOf(people, s).from, good.through < s.through]
    if (late && early)
      return L(lang, `a good time from ${from} to ${through}`, `${from}~${through}이 좋은 때`)
    if (late) return L(lang, `a good time from ${from}`, `${from}부터 좋은 때`)
    if (early) return L(lang, `a good time until ${through}`, `${through}까지 좋은 때`)
    return L(lang, 'a good time', '좋은 때')
  }
  return resultOf(s) < 0
    ? L(lang, 'a time to be careful', '조심할 때')
    : L(lang, 'as much against it as for it', '좋은 점과 힘든 점이 반반')
}

/**
 * 물은 철이나 구간, 지금부터 두세 달 — 도움 되는 점과 힘든 점을 다 적는다. judged = 어느 쪽인지도 적는가(때를 고르지 않는
 * 질문이면 사실만).
 */
export function longSpan(
  people: readonly TellPerson[],
  asked: AskedTime,
  { judged, light, ...matter }: Matter & { judged: boolean; light?: boolean },
  lang: SheetLang
): LongTimes {
  const { topic } = matter
  const { today } = people[0].view
  const from = asked.from > today ? asked.from : today
  const { through } = asked
  const [year, month] = asked.from.split('-').map(Number)
  const all = seasonsFrom(today)
  const whole = all.find((s) => s.from === asked.from && s.through === through)
  const days = (Date.parse(through) - Date.parse(from)) / 86_400_000
  const middle = addDaysYmd(from, Math.floor(days / 2))
  const span: Season = whole ?? { year, month, from, through, middle }
  const [first, last] = [monthText(from, lang), monthText(through, lang)]
  const name = whole
    ? seasonText(whole, today, lang)
    : from === today
      ? L(lang, `now to ${last}`, `지금부터 ${last}까지`)
      : first === last
        ? first
        : L(lang, `${first} to ${last}`, `${first}~${last}`)
  const label = asked.now
    ? L(lang, 'The next two or three months', '지금부터 두세 달')
    : L(lang, 'The time they ask about', '물은 때')
  // 정확한 날을 센 세 해 밖이면 그 달들만 적는다.
  if (through > contactSpan(today).through) {
    const each = (of: (p: TellPerson) => string[]) =>
      people.flatMap((p) => of(p).map((text, i) => (i ? text : nameOf(p) + text)))
    const months = halves(
      each((p) => monthsOf(p, span).map((w) => monthRow(p.view, w, lang))),
      [],
      lang,
      each((p) => ziweiFacts(p, lang).months(from, through))
    )
    return { lines: months ? [[label, lineOf([name, months])]] : [], details: [], seasons: [] }
  }
  const s = countOne(people, span, topic)
  const result = resultOf(goodPart(people, s, topic) ?? s)
  const [plus, minus] = [s.plus, s.minus].map((hits) => deciding(people, s, hits, lang))
  const usable = light ? [] : usableOf(people, { from, through }, matter, lang, { asked: true })
  const inner =
    light || usable.length
      ? ''
      : hardInside(people, { from, through }, matter, { most: HARD_INSIDE.full }, lang)
  const begins = beginning(usable, from)
  const ahead = asked.now ? null : aheadOf(people, begins, matter, TURN.time, lang)
  return {
    ...(judged && !asked.now ? { result } : {}),
    lines: [
      [
        label,
        lineOf([
          judged ? `${name}, ${standing(people, s, topic, lang)}` : name,
          plus && `${helpfulThen(lang)}: ${plus}`,
          minus && `${hardThen(lang)}: ${minus}`,
          usableText(usable, lang),
          daysIn(people, usable, { ...dayKind(matter), turn: TURN.time }, lang),
          inner,
          ...(ahead?.steps ?? []),
        ]),
      ],
    ],
    before: preparing(today, ahead ? [ahead.span] : []),
    details: light
      ? []
      : [
          detail(`${label}, ${name}`, people, { from, through }, topic, lang, {
            usable,
            ahead: ahead?.span,
          }),
        ],
    seasons: all
      .filter((x) => firstDay(people[0], x) >= from && x.through <= through)
      .map(seasonKey),
  }
}

// ─── 모든 철 ──────────────────────────────────────────────────────────────────────────

/** 조심할 철에 서명하라고 한 주가 들었으면 그 주를 — 없으면 한 철을 두고 두 말이 된다. */
const signingIn = (
  s: CountedSeason,
  signed: readonly DayRange[],
  lang: SheetLang
): string | undefined => {
  const weeks = signed.filter((x) => s.from <= x.through && x.from <= s.through)
  const days = [...new Set(weeks.map((x) => `${x.from}~${x.through}`))].join(', ')
  return resultOf(s) < 0 && days
    ? L(lang, `contracts and signing on ${days}`, `계약과 서명은 ${days}에`)
    : undefined
}

/** 세 해의 철마다 이 주제에 어느 쪽인가 — 고른 때와 같은 셈이라 AI가 어느 철을 말해도 고른 때와 어긋나지 않는다. */
export function seasonStandings(
  people: readonly TellPerson[],
  topic: TimesTopic,
  { signed = [], least }: { signed?: readonly DayRange[]; least?: string },
  lang: SheetLang
): string {
  const { today } = people[0].view
  const sides = new Map<string, string[]>()
  for (const s of countSeasons(people, topic)) {
    const side = seasonKey(s) === least ? leastLabel(lang) : standing(people, s, topic, lang)
    const sign = goodPart(people, s, topic) ? undefined : signingIn(s, signed, lang)
    const name = seasonText(s, today, lang) + (sign ? ` (${sign})` : '')
    sides.set(side, [...(sides.get(side) ?? []), name])
  }
  return [...sides].map(([side, names]) => `${side}: ${names.join(', ')}`).join(' // ')
}

/** 가까운 네 철 — 거의 한 해. 사람들이 묻는 때는 대개 이 안에 있다. */
const NEAR_SEASONS = 4
export const nearSeasons = (today: string): string[] =>
  seasonsFrom(today).slice(0, NEAR_SEASONS).map(seasonKey)

/**
 * 가까운 철 하나하나의 양쪽 까닭 — 고른 때가 아닌 철은 어느 쪽인지만 있고 까닭이 없어서, 답이 원래 표를 다시 뒤져 스스로
 * 때를 골랐다. told 는 이미 까닭까지 적은 철들.
 */
export function nearRows(
  people: readonly TellPerson[],
  matter: Matter,
  { told, signed = [] }: { told: ReadonlySet<string>; signed?: readonly DayRange[] },
  lang: SheetLang
): Array<[string, string]> {
  const { topic } = matter
  const { today } = people[0].view
  const near = new Set(nearSeasons(today))
  return countSeasons(people, topic)
    .filter((s) => near.has(seasonKey(s)) && !told.has(seasonKey(s)))
    .map((s) => {
      const [good, hard] = [s.plus, s.minus].map((hits) => deciding(people, s, hits, lang))
      const part = goodPart(people, s, topic)
      const sign = part ? undefined : signingIn(s, signed, lang)
      return [
        seasonText(s, today, lang),
        lineOf([
          standing(people, s, topic, lang) + (sign ? `, ${sign}` : ''),
          good ? `${helpfulThen(lang)}: ${good}` : '',
          hard ? `${hardThen(lang)}: ${hard}` : '',
          part
            ? hardInside(
                people,
                { from: part.from, through: part.through },
                matter,
                { most: HARD_INSIDE.light, plain: true },
                lang
              )
            : '',
        ]),
      ]
    })
}

/** 가까운 한 해에 가까운 사람과 부딪히기 쉬운 달과 날 — 때를 고르지 않는 부분(다툼)이 언제 부딪히기 쉬운지 말하게. 없으면 ''. */
export function hardAhead(
  people: readonly TellPerson[],
  topic: TimesTopic,
  lang: SheetLang
): string {
  const { today } = people[0].view
  const through = seasonsFrom(today)[NEAR_SEASONS - 1].through
  const { minus } = sidesIn(people, { from: today, through }, { topic }, null, lang, { all: true })
  return grouped(
    minus.filter((x) => x.close).sort((a, b) => a.from.localeCompare(b.from)),
    lang
  ).join(', ')
}

/**
 * 이 철들 안의 달과 정확한 날 — 여러 주제가 같은 철을 골라도 한 번만, 이어진 철은 한 덩이로 적는다(경계의 달이 두 번
 * 나오지 않는다).
 */
export function seasonDetails(
  people: readonly TellPerson[],
  keys: ReadonlySet<string>,
  lang: SheetLang
): string[] {
  const { today } = people[0].view
  const runs: Season[][] = []
  let last: Season | null = null
  for (const s of seasonsFrom(today)) {
    if (keys.has(seasonKey(s))) {
      if (last && runs.length) runs[runs.length - 1].push(s)
      else runs.push([s])
      last = s
    } else last = null
  }
  return runs.map((run) => {
    const names = [run[0], ...run.slice(1).slice(-1)].map((s) => seasonText(s, today, lang))
    const span = { from: spanOf(people, run[0]).from, through: run[run.length - 1].through }
    return detail(names.join(' ~ '), people, span, null, lang)
  })
}

// ─── 질문이 짚은 달 ──────────────────────────────────────────────────────────────────────

/** 짚은 달 뒤로 이만큼 더 — 3월에 옮기면 새 자리에서의 첫 석 달이 그 질문의 답이다. */
const MONTHS_AFTER = 3
const after = ({ year, month }: NamedMonth, n: number): NamedMonth => {
  const at = year * 12 + month - 1 + n
  return { year: Math.floor(at / 12), month: (at % 12) + 1 }
}

/** 짚은 달에 시작하는 셈 — 고른 때와 견주기만 하고, 그 달이 어떤 달인지는 달의 줄에 있다. */
function startIn(
  people: readonly TellPerson[],
  { year, month }: NamedMonth,
  from: string,
  topic: TimesTopic
): number {
  const { through } = monthRange({ year, month })
  const middle = addDaysYmd(from, Math.floor(daysBetween(from, through) / 2))
  const s = countOne(people, { year, month, from, through, middle }, topic)
  return resultOf(goodPart(people, s, topic) ?? s)
}

export function longMonth(
  people: readonly TellPerson[],
  month: NamedMonth,
  matter: Matter | null,
  lang: SheetLang
): Pick<LongTimes, 'lines' | 'details' | 'before' | 'result'> {
  const topic = matter?.topic ?? null
  const asked = monthRange(month)
  const last = monthRange(after(month, MONTHS_AFTER))
  const { today } = people[0].view
  const span = { from: asked.from > today ? asked.from : today, through: last.through }
  // 지난 달이거나 정확한 날을 센 세 해 밖이면 질문이 부른 표(extras)가 답한다.
  const counted = asked.through >= today && last.through <= contactSpan(today).through
  const each = (of: (p: TellPerson) => string[]) =>
    people.flatMap((p) => of(p).map((text, i) => (i ? text : nameOf(p) + text)))
  // 달력의 한 달에는 절기의 두 달이 걸친다 — 열흘 넘게 걸친 것만 부르고, 나머지는 위의 줄에 있다.
  const text = halves(
    each((p) =>
      monthsOf(p, asked)
        .filter((w) => inside(w, asked))
        .map((w) => monthRow(p.view, w, lang))
    ),
    [],
    lang,
    each((p) => ziweiFacts(p, lang).months(addDaysYmd(asked.from, DAYS_IN), asked.through))
  )
  const name = monthText(asked.from, lang)
  const more = counted
    ? L(
        lang,
        'its exact days and the three months after it are above',
        '정확한 날과 그다음 석 달은 위에 있음'
      )
    : ''
  const usable = counted && matter ? usableOf(people, span, matter, lang, { asked: true }) : []
  const begins = beginning(usable, span.from)
  const ahead = counted && matter ? aheadOf(people, begins, matter, TURN.time, lang) : null
  const days = matter ? daysIn(people, usable, { ...dayKind(matter), turn: TURN.time }, lang) : ''
  return {
    ...(counted && matter ? { result: startIn(people, month, span.from, matter.topic) } : {}),
    lines:
      text || more
        ? [
            [
              L(lang, `The month they ask about (${name})`, `물은 달(${name})`),
              lineOf([text, usableText(usable, lang), days, ...(ahead?.steps ?? []), more]),
            ],
          ]
        : [],
    before: preparing(today, ahead ? [ahead.span] : []),
    details: counted
      ? [
          detail(
            L(
              lang,
              `The month they ask about and the three after it, ${name} to ${monthText(last.from, lang)}`,
              `물은 달과 그다음 석 달, ${name}~${monthText(last.from, lang)}`
            ),
            people,
            span,
            topic,
            lang,
            { usable, ahead: ahead?.span }
          ),
        ]
      : [],
  }
}
