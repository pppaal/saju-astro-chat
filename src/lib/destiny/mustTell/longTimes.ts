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
import { isHard, plainAspect, type TellPerson } from '@/lib/destiny/mustTell/facts'
import {
  dayText as dayName,
  halves,
  monthText,
  seasonText,
  timeLabel,
  type Season,
} from '@/lib/destiny/mustTell/text'
import {
  countOne,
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
import { bodyName, L } from '@/lib/destiny/rawTables/words'
import { monthRange } from '@/lib/destiny/sheetExtras'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import type { ExactHit } from '@/lib/destiny/skyScan'

/** 메모의 줄들과, 그 앞에 놓는 '그 안의 달과 날'. */
export interface LongTimes {
  lines: Array<[string, string]>
  details: string[]
  /** 말한 계절들(seasonKey) — 이어 묻는 답에서 되풀이하지 않는다. */
  seasons: string[]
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

/** 한 사람의 월운 줄, 유월 줄, 정확한 날의 줄. */
function insideOf(
  p: TellPerson,
  span: DayRange,
  topic: TimesTopic | null,
  lang: SheetLang
): string[] {
  const own = (label: string, rows: readonly string[]) =>
    rows.length ? [`${nameOf(p)}${label}: ${rows.join(' // ')}`] : []
  const form = formOf(p, topic)
  const days = (side: Side) => [
    ...new Set(
      hitsIn(p, span)
        .filter((h) => sideOf(h) === side)
        .sort((a, b) => a.ymd.localeCompare(b.ymd))
        .map(
          (h) =>
            `${dayText(h.ymd, form, lang)} ${bodyName(h.body, lang)} ${plainAspect(h.aspect, lang)} ${bodyName(h.target, lang)}`
        )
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
const detail = (
  title: string,
  people: readonly TellPerson[],
  span: DayRange,
  topic: TimesTopic | null,
  lang: SheetLang
): string => [title, ...people.flatMap((p) => insideOf(p, span, topic, lang))].join('\n')

export const detailsText = (details: readonly string[], lang: SheetLang): string =>
  details.length
    ? [
        L(
          lang,
          '[MONTHS AND DAYS TO CHOOSE FROM] every month and every exact contact of the slow planets inside the times named below, for and against. Say only the few that change what they do',
          '[고르라고 적은 달과 날] 아래에서 말하는 때 안의 달 전부와 느린 행성이 정확히 닿는 날 전부, 도움 되는 것과 힘든 것이에요. 할 일이 달라지는 몇 개만 말해요'
        ),
        ...details,
      ].join('\n')
    : ''

// ─── 고른 날 ───────────────────────────────────────────────────────────────────────────

/** 힘든 날에서 이만큼은 떨어져 있어야 고를 만한 날이다. */
const APART = 10
const MOST_DAYS = 3
/**
 * 그때 안에서 고를 만한 날 — 목성이나 토성이 도움 되는 각으로 닿고, 두 사람 누구에게도 앞뒤 열흘 안에 힘든 날이 없고,
 * 일주와 부딪히는 달이 아닌 날. 없으면 ''.
 */
function clearDays(people: readonly TellPerson[], span: DayRange, lang: SheetLang): string {
  const wide = { from: addDaysYmd(span.from, -APART), through: addDaysYmd(span.through, APART) }
  const hard = people.flatMap((p) => hitsIn(p, wide).filter((h) => sideOf(h) === 'hard'))
  const crossed = people.flatMap((p) => monthsOf(p, span).filter((w) => clashes(p, w)))
  const clear = people
    .flatMap((p) => hitsIn(p, span).map((h) => ({ ...h, name: nameOf(p) })))
    .filter(
      (h) =>
        (h.body === 'Jupiter' || h.body === 'Saturn') &&
        sideOf(h) === 'soft' &&
        !hard.some(
          (x) => x.ymd >= addDaysYmd(h.ymd, -APART) && x.ymd <= addDaysYmd(h.ymd, APART)
        ) &&
        !crossed.some((w) => w.startDate <= h.ymd && h.ymd <= w.endDate)
    )
    .sort((a, b) => a.ymd.localeCompare(b.ymd))
    .slice(0, MOST_DAYS)
    .map((h) => `${h.ymd} (${h.name}${bodyName(h.body, lang)}-${bodyName(h.target, lang)})`)
  const label = L(
    lang,
    'days with no hard contact within ten days',
    '앞뒤 열흘 안에 힘든 각이 없는 날'
  )
  return clear.length ? `${label}: ${clear.join(', ')}` : ''
}
/** 돈의 때와, 태어난 시간을 모르는 사람의 때에는 날을 고르지 않는다. */
const clearDaysOf = (
  people: readonly TellPerson[],
  s: Season,
  topic: TimesTopic,
  lang: SheetLang
): string =>
  topic !== 'money' &&
  people.every((p) => formOf(p, topic) === 'day') &&
  people.some((p) => p.view.sky)
    ? clearDays(people, spanOf(people, s), lang)
    : ''

// ─── 때를 고르기 ─────────────────────────────────────────────────────────────────────────

export interface LongTimesOptions {
  years: readonly number[]
  /** 이 답과 앞의 답이 이미 말한 계절(seasonKey) — 다시 꺼내지 않는다. */
  skip: ReadonlySet<string>
  /** 이날 앞에 시작하는 계절만 — '내년 여름'이나 지금을 묻는 말에 2029년으로 답하지 않는다. */
  until?: string
  /** 앞의 답이 이미 다른 때를 말했나. */
  another?: boolean
}

/** 좋은 때 둘까지(없으면 그나마 나은 때 하나)와 조심할 때 하나. */
export function pickLongSeasons(
  people: readonly TellPerson[],
  topic: TimesTopic,
  { years, skip, until }: LongTimesOptions
): { good: CountedSeason[]; least: CountedSeason | null; care: CountedSeason | null } {
  const { best, worst } = rankSeasons(people, topic, years)
  const fresh = (s: Season) => !skip.has(seasonKey(s)) && (!until || s.from < until)
  const rows = best.filter(fresh)
  const good = rows
    .flatMap((s) => withoutEdges(people, s, topic) ?? [])
    .filter((s) => resultOf(s) >= 1 && !troubles(people, s))
    .sort((a, b) => resultOf(b) - resultOf(a))
    .slice(0, 2)
  // 이미 좋은 때를 말했으면 '그나마 나은 때'를 새로 꺼내지 않는다.
  const least =
    good.length || skip.size
      ? null
      : (rows.map((s) => ({ s, n: troubles(people, s) })).sort((a, b) => a.n - b.n)[0]?.s ?? null)
  const named = least ? [least] : good
  const below = named.length ? Math.min(...named.map(resultOf)) : Infinity
  const taken = new Set(named.map(seasonKey))
  const care =
    worst.find((s) => fresh(s) && !taken.has(seasonKey(s)) && resultOf(s) < below) ?? null
  return { good, least, care }
}

const helpfulThen = (lang: SheetLang) => L(lang, 'helpful then', '그때 도움 되는 점')
const hardThen = (lang: SheetLang) => L(lang, 'hard then', '그때 힘든 점')
const lineOf = (parts: readonly string[]) => parts.filter(Boolean).join(' / ')

export function longTimes(
  people: readonly TellPerson[],
  topic: TimesTopic,
  opts: LongTimesOptions,
  lang: SheetLang
): LongTimes {
  const { good, least, care } = pickLongSeasons(people, topic, opts)
  const { today } = people[0].view
  const label = (n: 1 | 2 | 'care') => timeLabel(n, lang, opts.another)
  const chosen: Array<readonly [label: string, s: CountedSeason, isCare: boolean]> = [
    ...good.map((s, i) => [label(i ? 2 : 1), s, false] as const),
    ...(least ? [[L(lang, 'Least difficult time', '그나마 나은 때'), least, false] as const] : []),
    ...(care ? [[label('care'), care, true] as const] : []),
  ]
  return {
    lines: chosen.map(([name, s, isCare]) => {
      const other = deciding(people, s, isCare ? s.plus : s.minus, lang)
      return [
        name,
        lineOf([
          seasonText(s, today, lang),
          deciding(people, s, isCare ? s.minus : s.plus, lang),
          other ? `${(isCare ? helpfulThen : hardThen)(lang)}: ${other}` : '',
          isCare ? '' : clearDaysOf(people, s, topic, lang),
        ]),
      ]
    }),
    details: chosen.map(([name, s]) =>
      detail(`${name}, ${seasonText(s, today, lang)}`, people, spanOf(people, s), topic, lang)
    ),
    seasons: chosen.map(([, s]) => seasonKey(s)),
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

/** 물은 때가 고른 때와 같은 셈으로 어느 쪽인지 — 좋은 때, 조심할 때, 반반. */
function standing(
  people: readonly TellPerson[],
  s: CountedSeason,
  topic: TimesTopic,
  lang: SheetLang
): string {
  const good = withoutEdges(people, s, topic)
  if (good && resultOf(good) >= 1 && !troubles(people, good)) {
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
  { topic, judged }: { topic: TimesTopic; judged: boolean },
  lang: SheetLang
): LongTimes {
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
  const [plus, minus] = [s.plus, s.minus].map((hits) => deciding(people, s, hits, lang))
  return {
    lines: [
      [
        label,
        lineOf([
          judged ? `${name}, ${standing(people, s, topic, lang)}` : name,
          plus && `${helpfulThen(lang)}: ${plus}`,
          minus && `${hardThen(lang)}: ${minus}`,
          clearDaysOf(people, s, topic, lang),
        ]),
      ],
    ],
    details: [detail(`${label}, ${name}`, people, { from, through }, topic, lang)],
    seasons: all
      .filter((x) => firstDay(people[0], x) >= from && x.through <= through)
      .map(seasonKey),
  }
}

// ─── 질문이 짚은 달 ──────────────────────────────────────────────────────────────────────

/** 짚은 달 뒤로 이만큼 더 — 3월에 옮기면 새 자리에서의 첫 석 달이 그 질문의 답이다. */
const MONTHS_AFTER = 3
const after = ({ year, month }: NamedMonth, n: number): NamedMonth => {
  const at = year * 12 + month - 1 + n
  return { year: Math.floor(at / 12), month: (at % 12) + 1 }
}

export function longMonth(
  people: readonly TellPerson[],
  month: NamedMonth,
  topic: TimesTopic | null,
  lang: SheetLang
): Pick<LongTimes, 'lines' | 'details'> {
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
  return {
    lines:
      text || more
        ? [
            [
              L(lang, `The month they ask about (${name})`, `물은 달(${name})`),
              [text, more].filter(Boolean).join(' / '),
            ],
          ]
        : [],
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
            lang
          ),
        ]
      : [],
  }
}
