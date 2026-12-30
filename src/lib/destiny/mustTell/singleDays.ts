/**
 * 고른 동안의 하루하루 — 동안은 느린 행성과 달로만 고르므로 그 안의 어느 날은 일진이 일지와 부딪힌다. 말해 주지 않으면 답이 두
 * 사람 모두에게 부딪히는 일요일에 결혼하라고 한다. 동안마다 뺄 날 몇(일진의 지지가 일지와 충, 형, 파)과 누구의 날인지, 고를 날
 * 두셋을 적는다. 고를 날은 아무의 뺄 날도 아니고 일간과도 부딪히지 않고, 그 사람의 달력(liveDays.ts)도 힘들다고 하지 않는
 * 날이다. 일주만 보면 일을 묻는 답에 일터와 부딪히는 날을 권하므로, 그 일에 닿는 기둥(beside)과도 견주어 성한 날부터 고르고
 * 그래도 걸리는 날은 무엇이 걸리는지 적는다. 고를 날이 없는 동안은 없다고 적는다 — 말이 없으면 답이 스스로 하루를 고른다. 순수.
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import type { DayRange } from '@/lib/destiny/askedSpan'
import { addDaysYmd, weekdayOf } from '@/lib/destiny/fullDate'
import { isJoining, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { HOLIDAYS } from '@/lib/destiny/mustTell/smallStep'
import { meetingPlain } from '@/lib/destiny/mustTell/plain'
import { dayText } from '@/lib/destiny/mustTell/text'
import { nameOf } from '@/lib/destiny/mustTell/times'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { L } from '@/lib/destiny/rawTables/words'
import type { SheetLang, SheetPillar } from '@/lib/destiny/sheetWords'

/** 일진의 지지와 일지 사이에서 그날을 빼는 관계 — 무거운 것부터. */
const AGAINST = ['지지충', '지지형', '지지파']
/** 한 동안에 이만큼까지. */
const MOST = { out: 5, pick: 3 }

/** 어느 요일이 먼저인가 — 결혼과 이사는 주말, 서명과 첫 출근은 평일. */
export type FirstDays = 'weekend' | 'weekday' | null
export interface NamedSpan extends DayRange {
  /** 도움 되는 각이 정확한 날 — 메모가 이 날을 부르므로 답도 이 날을 부른다. */
  helped: ReadonlySet<string>
  /** 힘든 각의 가까이 — 고르지 않는다. */
  hard: readonly DayRange[]
  /** 달력에 물어볼 차례 — 작을수록 먼저. */
  turn: number
}

interface Day {
  ymd: string
  /** 이날의 지지가 일지와 부딪히는 사람들. */
  who: TellPerson[]
  /** 그 가운데 가장 무거운 관계의 자리. */
  weight: number
  /** 일간과도 부딪히지 않나 — 고를 수 있는 날이다. */
  open: boolean
  /** 일주와의 합은 더하고, 가벼운 관계(해, 원진)는 뺀 수. */
  letters: number
  /** 먼저 고르는 요일인가. */
  first: boolean
  /** 고르더라도 말해야 하는 것 — 일지와의 가벼운 관계와, 그 일에 닿는 다른 기둥과의 부딪힘. */
  hard: string[]
}
/** 어느 요일이 먼저인가와, 일주 말고 또 견줄 기둥(일이면 월주, 두루 보면 연주까지). */
export interface DayKind {
  first: FirstDays
  beside: readonly SheetPillar[]
}

function dayOf(
  people: readonly TellPerson[],
  ymd: string,
  { first, beside }: DayKind,
  lang: SheetLang
): Day {
  const { stem, branch } = dayPillarOf(ymd)
  const all = people.flatMap((p) =>
    periodRelations(p.view.saju!.natal, stem, branch)
      .filter((r) => r.kind !== '공망')
      .map((r) => ({
        p,
        kind: r.kind,
        pillar: r.natalPillar as SheetPillar,
        weight: AGAINST.indexOf(r.kind),
      }))
  )
  const met = all.filter((x) => x.pillar === 'day')
  const near = all.filter((x) => beside.includes(x.pillar) && !x.p.shaky.includes(x.pillar))
  const against = met.filter((x) => x.weight >= 0)
  const weekend = [0, 6].includes(new Date(ymd).getUTCDay())
  return {
    ymd,
    who: people.filter((p) => against.some((x) => x.p === p)),
    weight: Math.min(...against.map((x) => x.weight)),
    open: !against.length && met.every((x) => x.kind !== '천간충'),
    letters: [...met, ...near].reduce((n, x) => n + (isJoining(x.kind) ? 1 : -1), 0),
    first: !first || weekend === (first === 'weekend'),
    hard: [
      ...new Set(
        [...met, ...near]
          .filter((x) => !isJoining(x.kind))
          .map((x) => nameOf(x.p) + meetingPlain(x.kind, x.pillar, lang))
      ),
    ],
  }
}
const daysOf = ({ from, through }: DayRange): string[] => {
  const out: string[] = []
  for (let ymd = from; ymd <= through; ymd = addDaysYmd(ymd, 1)) out.push(ymd)
  return out
}
const byDay = (a: Day, b: Day) => a.ymd.localeCompare(b.ymd)

/** 뺄 날 — 메모가 이미 부른 날, 먼저 고를 요일의 날, 두 사람 모두의 날, 무거운 관계부터. */
const daysOut = (days: readonly Day[], { helped }: NamedSpan): Day[] =>
  days
    .filter((d) => d.who.length)
    .sort(
      (a, b) =>
        Number(helped.has(b.ymd)) - Number(helped.has(a.ymd)) ||
        Number(b.first) - Number(a.first) ||
        b.who.length - a.who.length ||
        a.weight - b.weight ||
        byDay(a, b)
    )

/**
 * 고를 날 — 고를 수 있는 날이 가장 많은 달부터 달력에 묻고, 누구의 달력에서도 힘들지 않은 날만. 다른 요일은 없을 때만.
 * [] = 맞는 날이 하루도 없음, null = 세지 않은 달이 있어 모름.
 */
function daysToPick(
  people: readonly TellPerson[],
  days: readonly Day[],
  span: NamedSpan
): Day[] | null {
  const { today } = people[0].view
  const open = days.filter(
    ({ ymd, open: free }) =>
      free &&
      ymd > today &&
      !HOLIDAYS.has(ymd.slice(5)) &&
      !span.hard.some((x) => x.from <= ymd && ymd <= x.through)
  )
  const monthOf = ({ ymd }: Day) => ymd.slice(0, 7)
  const count = (xs: readonly Day[], ym: string) => xs.filter((d) => monthOf(d) === ym).length
  const wished = open.filter((d) => d.first)
  const months = [...new Set(open.map(monthOf))].sort(
    (a, b) =>
      count(wished, b) - count(wished, a) || count(open, b) - count(open, a) || a.localeCompare(b)
  )
  for (const ym of months) {
    const calendars = people.map((p) => p.live?.month(ym, span.turn) ?? null)
    if (calendars.some((x) => !x)) return null
    const good = open.flatMap((d) => {
      const tones = calendars.map((x) => x?.get(d.ymd))
      if (tones.some((tone) => !tone || tone === 'caution')) return []
      const helps = tones.filter((tone) => tone === 'positive').length
      return [{ ...d, result: helps + d.letters + Number(span.helped.has(d.ymd)) }]
    })
    // 걸리는 것이 없는 날이 먼저다 — 합 하나가 부딪힘 하나를 지우지 않는다.
    const best = good.sort(
      (a, b) => a.hard.length - b.hard.length || b.result - a.result || byDay(a, b)
    )
    const [first, other] = [true, false].map((x) => best.filter((d) => d.first === x))
    if (best.length) return (first.length ? first : other).slice(0, MOST.pick)
  }
  return []
}

/** '8월 10일, 22일(일), 9월 3일' — 달은 바뀔 때만. 요일은 주말만, every 면 다. */
function datesText(days: readonly Day[], every: boolean, lang: SheetLang): string {
  return [...days]
    .sort(byDay)
    .map(({ ymd }, i, all) => {
      const same = i > 0 && all[i - 1].ymd.slice(0, 7) === ymd.slice(0, 7)
      const day = Number(ymd.slice(8))
      const date = same ? L(lang, `${day}`, `${day}일`) : dayText(ymd, lang)
      const weekend = [0, 6].includes(new Date(ymd).getUTCDay())
      const weekday = every || weekend ? weekdayOf(ymd, lang) : ''
      return weekday ? `${date}${L(lang, ' ', '')}(${weekday})` : date
    })
    .join(', ')
}
/** '{A}·{B} 8월 10일, 22일(일); {A} 8월 28일(토)' — 누구의 날인지. 한 사람이면 이름이 없다. */
function ownersText(people: readonly TellPerson[], days: readonly Day[], lang: SheetLang): string {
  const groups = new Map<string, Day[]>()
  for (const d of days) {
    const who = d.who.map((p) => p.name).join('·')
    groups.set(who, [...(groups.get(who) ?? []), d])
  }
  return [...groups]
    .sort((a, b) => b[1][0].who.length - a[1][0].who.length || a[0].localeCompare(b[0]))
    .map(([who, own]) => `${who && `${who} `}${datesText(own, false, lang)}`)
    .join('; ')
}

/** 고를 날이 없는 까닭 — 맞는 날이 없거나, 날을 다 세지는 않았거나. */
const noPickText = (counted: boolean, two: boolean, lang: SheetLang): string =>
  !counted
    ? L(
        lang,
        `${two ? 'days good for both of them were not worked out' : 'the days are not all checked'}, name only the weeks`,
        `${two ? '두 사람이 함께 좋은 날은 세지 않음' : '하루하루를 다 세지는 않음'}, 주 단위로만 말하기`
      )
    : L(
        lang,
        `no day fits${two ? ' both of them' : ''}, say so and name only the weeks`,
        `${two ? '두 사람 모두에게 ' : ''}맞는 날은 없음, 그렇게 말하고 주 단위로만 말하기`
      )

/** 이 동안들의 뺄 날과 고를 날, 고를 날이 없는 동안은 그 까닭 — 동안이 없거나 사주를 보지 않는 답이면 ''. */
export function singleDays(
  people: readonly TellPerson[],
  spans: readonly NamedSpan[],
  kind: DayKind,
  lang: SheetLang
): string {
  if (people.some((p) => !p.view.saju)) return ''
  const each = spans.map((span) => {
    const days = daysOf(span).map((ymd) => dayOf(people, ymd, kind, lang))
    return { span, out: daysOut(days, span), pick: daysToPick(people, days, span) }
  })
  const out = each.flatMap((x) => x.out.slice(0, MOST.out))
  const pick = each.flatMap((x) => x.pick ?? [])
  const without = [true, false].map((counted) => {
    const these = each.filter((x) => (counted ? x.pick?.length === 0 : !x.pick))
    if (!these.length) return ''
    // 한 줄의 동안이 다 그러면 어느 동안인지는 적지 않는다.
    const which = these.map(({ span }) => `${span.from}~${span.through}`).join(', ')
    const name = these.length < each.length ? `${which}: ` : ''
    return name + noPickText(counted, people.length > 1, lang)
  })
  const hard = [...pick]
    .sort(byDay)
    .flatMap((d) => (d.hard.length ? `${dayText(d.ymd, lang)} ${d.hard.join('·')}` : []))
  const more = each.some((x) => x.out.length > MOST.out) ? L(lang, ', among others', ' 등') : ''
  return [
    out.length
      ? `${L(lang, 'days to leave out (day letters against them)', '일진이 맞지 않아 뺄 날')}: ${ownersText(people, out, lang)}${more}`
      : '',
    pick.length ? `${L(lang, 'days to pick', '고를 날')}: ${datesText(pick, true, lang)}` : '',
    hard.length
      ? `${L(lang, 'hard side of the days to pick', '고른 날의 힘든 점')}: ${hard.join(', ')}`
      : '',
    ...without,
  ]
    .filter(Boolean)
    .join(' | ')
}
