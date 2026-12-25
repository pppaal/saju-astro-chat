/**
 * 긴 메모(long.ts)의 때 — 고른 때마다 까닭과 그 반대쪽, 그 안의 달(월운 · 유월)과 느린 행성이 정확히 닿는 날을 다
 * 적는다. 짧은 메모는 좋은 까닭만 적어서, 답이 권한 날에서 하루나 아흐레 떨어진 힘든 날이 빠졌고, 표에 없는 먼 해의
 * 달은 읽을 수 없었다.
 *
 * 계절의 셈은 times.ts 그대로다. 다만 좋은 때는 그 안의 달도 좋아야 한다: 일주와 부딪히는 달이 절반이 넘거나 힘든 각이
 * 도움 되는 각보다 많으면 좋은 때라고 하지 않는다. 그런 계절뿐이면 하나를 '그나마 나은 때'라고 부른다. 순수.
 */
import { monthWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import type { DayRange } from '@/lib/destiny/askedSpan'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import { isHard, plainAspect, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { halves, monthText, seasonText, timeLabel, type Season } from '@/lib/destiny/mustTell/text'
import {
  deciding,
  firstDay,
  nameOf,
  rankSeasons,
  resultOf,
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
  /** 고른 계절이 시작하는 날들 — 이어 묻는 답에서 되풀이하지 않는다. */
  seasons: string[]
}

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
          '[MONTHS AND DAYS INSIDE THE TIMES BELOW] every month and every exact contact of the slow planets, for and against',
          '[아래에서 말하는 때 안의 달과 날] 그 안의 달 전부와 느린 행성이 정확히 닿는 날 전부, 도움 되는 것과 힘든 것'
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
 * 일주와 부딪히는 달이 아닌 날. 없으면 없다고 적는다: 적지 않으면 가까이에 있는 힘든 날을 빼고 권한다.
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
  return `${label}: ${clear.join(', ') || L(lang, 'none', '없음')}`
}

// ─── 때를 고르기 ─────────────────────────────────────────────────────────────────────────

export interface LongTimesOptions {
  years: readonly number[]
  /** 앞 답이 이미 말한 계절 — 때를 묻는 질문이 아니면 다시 꺼내지 않는다. */
  skip: ReadonlySet<string>
}

/** 좋은 때 둘까지(없으면 그나마 나은 때 하나)와 조심할 때 하나. */
export function pickLongSeasons(
  people: readonly TellPerson[],
  topic: TimesTopic,
  { years, skip }: LongTimesOptions
): { good: CountedSeason[]; least: CountedSeason | null; care: CountedSeason | null } {
  const { best, worst } = rankSeasons(people, topic, years)
  const fresh = (s: Season) => !skip.has(s.from)
  const rows = best.filter(fresh).map((s) => ({ s, n: troubles(people, s) }))
  const fine = rows.filter((x) => !x.n && resultOf(x.s) >= 1).map((x) => x.s)
  const good = fine.slice(0, 2)
  // 이미 좋은 때를 말했으면 '그나마 나은 때'를 새로 꺼내지 않는다.
  const least =
    good.length || skip.size ? null : ([...rows].sort((a, b) => a.n - b.n)[0]?.s ?? null)
  const named = least ? [least] : good
  const below = named.length ? Math.min(...named.map(resultOf)) : Infinity
  const care = worst.find((s) => fresh(s) && !named.includes(s) && resultOf(s) < below) ?? null
  return { good, least, care }
}

export function longTimes(
  people: readonly TellPerson[],
  topic: TimesTopic,
  opts: LongTimesOptions,
  lang: SheetLang
): LongTimes {
  const { good, least, care } = pickLongSeasons(people, topic, opts)
  const { today } = people[0].view
  const exactDays = topic !== 'money' && people.every((p) => formOf(p, topic) === 'day')
  const seen = people.some((p) => p.view.sky)
  const chosen: Array<readonly [label: string, s: CountedSeason, isCare: boolean]> = [
    ...good.map((s, i) => [timeLabel(i ? 2 : 1, lang), s, false] as const),
    ...(least ? [[L(lang, 'Least difficult time', '그나마 나은 때'), least, false] as const] : []),
    ...(care ? [[timeLabel('care', lang), care, true] as const] : []),
  ]
  return {
    lines: chosen.map(([label, s, isCare]) => {
      const why = deciding(people, s, isCare ? s.minus : s.plus, lang)
      const other = deciding(people, s, isCare ? s.plus : s.minus, lang)
      const beside = isCare
        ? L(lang, 'helpful then', '그때 도움 되는 점')
        : L(lang, 'hard then', '그때 힘든 점')
      return [
        label,
        [
          seasonText(s, today, lang),
          why,
          other ? `${beside}: ${other}` : '',
          !isCare && seen && exactDays ? clearDays(people, spanOf(people, s), lang) : '',
        ]
          .filter(Boolean)
          .join(' / '),
      ]
    }),
    details: chosen.map(([label, s]) =>
      detail(`${label}, ${seasonText(s, today, lang)}`, people, spanOf(people, s), topic, lang)
    ),
    seasons: chosen.map(([, s]) => s.from),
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
