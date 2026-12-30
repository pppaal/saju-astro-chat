/**
 * 작은 일 — 답장, 전화, 사과, 물어보기. 며칠 안에 할 일인데 때를 달로만 적으면 답이 '힘든 달이니 두 주 뒤에'라고 한다.
 * 앞으로 열흘의 일진에서 가장 나은 날과 피할 날을 하나씩 고른다. 날은 누구에게 하는 일이냐에 따라 다르다: 가까운 사람은
 * 일주, 일터는 월주, 부모와 어른은 연주와 견준다(일주로만 고르면 어머니께 여쭐 날에 연주와 부딪히는 날을 권한다). 고른 날의
 * 힘든 점과 피할 날의 좋은 점도 적고, 일터나 어른 일로 고른 날이라도 일주와 부딪히면 그것도 적는다. 자미두수의 그 유월이 같은
 * 관계에서 힘든 달이면 그것도 언제까지인지와 함께 적는다. 순수.
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import { addDaysYmd, weekdayOf } from '@/lib/destiny/fullDate'
import { isJoining, meetingRank, type TellPerson } from '@/lib/destiny/mustTell/facts'
import { meant, meetingPlain } from '@/lib/destiny/mustTell/plain'
import { both, dayText, topicName, type TopicKey } from '@/lib/destiny/mustTell/text'
import { nameOf } from '@/lib/destiny/mustTell/times'
import { ziweiFacts } from '@/lib/destiny/mustTell/ziwei'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { L, pillarName, relationName } from '@/lib/destiny/rawTables/words'
import type { SheetLang, SheetPillar } from '@/lib/destiny/sheetWords'

const DAYS = 10
/** 연락이 묻히거나 부담이 되는 날들 — 다른 날이 있으면 고르지 않는다. */
export const HOLIDAYS: ReadonlySet<string> = new Set(['12-24', '12-25', '12-31', '01-01'])

/** 이런 관계가 드는 달이면 그 안의 어느 날이든 힘든 점이 하나 있다. */
const HARD_MONTH = ['천간충', '지지충', '지지형']

/** 그 관계를 보는 자미두수의 궁 — 상사는 부모궁도 본다. */
const PALACES: Partial<Record<SheetPillar, readonly string[]>> = {
  day: ['spouse'],
  month: ['career', 'parents'],
  year: ['parents'],
}

interface Met {
  joins: boolean
  /** 하루가 아니라 그 달 내내인 것. */
  month: boolean
  plain: string
  text: string
}
/** '1월 7일까지는 ' — 그 달 내내인 것 앞에. */
const untilText = (ymd: string, lang: SheetLang): string => {
  const last = dayText(ymd, lang)
  return L(lang, `until ${last}, `, `${last}까지는 `)
}

/** 하루의 셈 — 그 기둥과의 합은 더하고, 나머지와 그 기둥에 부딪히는 달은 뺀다. */
function dayOf(people: readonly TellPerson[], pillar: SheetPillar, ymd: string, lang: SheetLang) {
  const met = people.flatMap((p): Met[] => {
    if (!p.view.saju) return []
    const { natal } = p.view.saju
    const own = (stem: string, branch: string, until = '') =>
      periodRelations(natal, stem, branch)
        .filter((r) => r.natalPillar === pillar && r.kind !== '공망')
        .filter((r) => !until || HARD_MONTH.includes(r.kind))
        .sort((a, b) => meetingRank(a.kind) - meetingRank(b.kind))
        .map((r) => {
          const plain = nameOf(p) + until + meetingPlain(r.kind, pillar, lang)
          const name = `${pillarName(pillar, lang)} ${r.natalChar} ${relationName(r.kind, lang)}`
          return { joins: isJoining(r.kind), month: !!until, plain, text: meant(plain, name, lang) }
        })
    const day = dayPillarOf(ymd)
    const [month] = monthWindows({ start: ymd, end: ymd }, p.timeZone)
    return [
      ...own(day.stem, day.branch),
      ...own(month.stem, month.branch, untilText(month.endDate, lang)),
    ]
  })
  const [plus, minus] = [true, false].map((x) => met.filter((m) => m.joins === x))
  return { ymd, plus, minus, result: plus.length - minus.length }
}

type Day = ReturnType<typeof dayOf>

/** 이 동안에 걸친 유월 가운데 화기가 그 관계의 궁에 있는 달 — 셈에는 넣지 않고 힘든 점으로 적는다. */
const monthSnags = (
  people: readonly TellPerson[],
  pillar: SheetPillar,
  days: { from: string; through: string },
  lang: SheetLang
) =>
  people.flatMap((p) =>
    ziweiFacts(p, lang)
      .monthChanges(days.from, days.through)
      .filter((x) => x.id === 'ji' && PALACES[pillar]?.includes(x.palace))
      .map((x) => ({ ...x, text: nameOf(p) + untilText(x.through, lang) + x.text }))
  )

/** 두 천간과 두 지지가 함께 걸리면 셈은 둘이지만 말은 하나다. */
const why = (xs: readonly Met[], lang: SheetLang) =>
  both(
    xs
      .filter((x, i) => xs.findIndex((y) => y.plain === x.plain) === i)
      .slice(0, 2)
      .map((x) => x.text),
    lang
  )

/** 한 관계에서 가장 나은 날과 피할 날 — 저마다 다른 쪽도 함께. */
function daysFor(people: readonly TellPerson[], pillar: SheetPillar, lang: SheetLang): string[] {
  const { today } = people[0].view
  const isWeekend = (ymd: string) => [0, 6].includes(new Date(ymd).getUTCDay())
  const open = Array.from({ length: DAYS }, (_, i) => addDaysYmd(today, i + 1))
    .filter((ymd) => !HOLIDAYS.has(ymd.slice(5)) && !(pillar === 'month' && isWeekend(ymd)))
    .map((ymd) => dayOf(people, pillar, ymd, lang))
  const first = (xs: typeof open, by: (a: Day, b: Day) => number): Day | undefined =>
    [...xs].sort((a, b) => by(a, b) || a.ymd.localeCompare(b.ymd))[0]
  // 일주와 부딪히는 날인가 — 이 관계의 날을 고르는 데에는 셈이 같을 때만 끼고, 고른 날이면 힘든 점으로 적는다.
  const others = pillar === 'day' ? [] : people.filter((p) => !p.shaky.includes('day'))
  const beside = (d: Day) => dayOf(others, 'day', d.ymd, lang).minus.filter((x) => !x.month)
  const against = (d: Day) => [...d.minus, ...beside(d)]
  const span = { from: open[0].ymd, through: open[open.length - 1].ymd }
  const snags = monthSnags(people, pillar, span, lang)
  const snagsOn = (d: Day) => snags.filter((x) => x.from <= d.ymd && d.ymd <= x.through)
  const weight = (d: Day) => against(d).length + snagsOn(d).length
  const best = first(open, (a, b) => b.result - a.result || weight(a) - weight(b))!
  // 그 달 내내 힘든 것만으로는 어느 하루를 피할 까닭이 되지 않는다.
  const skip = first(
    open.filter((d) => d.result < best.result && d.minus.some((x) => !x.month)),
    (a, b) => a.result - b.result || a.plus.length - b.plus.length
  )
  const name = ({ ymd }: { ymd: string }) =>
    `${ymd}${L(lang, ` ${weekdayOf(ymd, lang)}`, `(${weekdayOf(ymd, lang)})`)}`
  const other = (label: string, said: string) => (said ? `, ${label}: ${said}` : '')
  const reason = why(best.plus, lang)
  const hard = both(
    [why(against(best), lang), ...snagsOn(best).map((x) => x.text)].filter(Boolean),
    lang
  )
  const clear = hard ? '' : L(lang, 'nothing against it', '걸리는 것이 없음')
  return [
    `${L(lang, 'best day in the next ten', '앞으로 열흘 가운데 가장 나은 날')} ${name(best)}` +
      (reason || clear ? `, ${reason || clear}` : '') +
      other(L(lang, 'hard side', '힘든 점'), hard),
    skip && skip.result < 0
      ? `${L(lang, 'day to skip', '피할 날')} ${name(skip)}, ${why(skip.minus, lang)}` +
        other(L(lang, 'good side', '좋은 점'), why(skip.plus, lang))
      : '',
  ].filter(Boolean)
}

/** 누구에게 하는 일인가 — 두 사람이면 서로에게 하는 일 하나뿐이다. */
const TOWARD: ReadonlyArray<readonly [TopicKey, SheetPillar]> = [
  ['smallStep', 'day'],
  ['smallStepWork', 'month'],
  ['smallStepElders', 'year'],
]

/** 작은 일의 줄들 — 사주를 보지 않으면 없다. 태어난 시간을 몰라 흔들리는 기둥으로는 고르지 않는다. */
export function smallStep(people: readonly TellPerson[], lang: SheetLang): Array<[string, string]> {
  if (!people.some((p) => p.view.saju)) return []
  const late = L(
    lang,
    'a hard month is a reason to put off big decisions, not a reply',
    '힘든 달은 큰 결정을 미룰 까닭이지 답장을 미룰 까닭이 아님'
  )
  return TOWARD.slice(0, people.length > 1 ? 1 : undefined)
    .filter(([, pillar]) => !people.some((p) => p.shaky.includes(pillar)))
    .map(([key, pillar], i) => [
      topicName(key, lang),
      [...daysFor(people, pillar, lang), ...(i ? [] : [late])].join(' / '),
    ])
}
