/**
 * 글에 적힌 때 — 근거 구성만(rawTables/extras). askedTimes 는 묻는 때를 고르므로 '4월 10일에 면접이에요. 붙을까요?' 처럼
 * 때가 물음과 다른 문장에 있으면 그날을 놓친다. 여기서는 고르지 않는다: 이번 질문에 적힌 날, 달, 철, 해와 앞의 두 말에
 * 적힌 날을 모두 낸다. 누군가의 태어난 날은 부르는 쪽이 지우고 준다(withoutBirthDates). 이야기의 갈래는 보지 않는다. 순수: 시계 없음.
 */
import { writtenDays, type AskedDay } from '@/lib/destiny/askedDays'
import { weekdayNo, wishedWeekdays, writtenSeasons, type DayRange } from '@/lib/destiny/askedSpan'
import { withoutOtherCounts } from '@/lib/destiny/countStart'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import {
  timeWords,
  writtenMonths,
  writtenYears,
  type AgePeople,
  type NamedMonth,
  type SaidMonth,
  type TimeText,
} from '@/lib/destiny/lifeYearQuery'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 코드가 센 때 — '3주 뒤' = 2027-01-20, '18개월 뒤' = 2028-06, '10년 전' = 2016. */
export interface CountedTime {
  name: Readonly<Record<SheetLang, string>>
  /** 날, 달수로 어림한 것은 달, 햇수로 센 것은 해. */
  ymd: string
}
export interface WrittenTimes {
  /** 짚은 하루하루 — 나온 순서, 구간이면 그 사이의 날까지. */
  days: string[]
  /** 하루하루 싣기에는 긴 오는 구간 — 날의 줄이 없는 동안을 자료에 적는다(writtenExtras). */
  long: DayRange[]
  months: NamedMonth[]
  years: number[]
  counted: CountedTime[]
  /** 태어나기 전의 때 — 셀 것이 없다. */
  unborn: string[]
}
export interface WrittenOptions {
  birthYear: number
  /** 보는 사람의 오늘. */
  today: string
  names?: ReadonlyArray<string | null | undefined>
  ages?: AgePeople
}

/** 앞의 말 둘까지 — 그보다 앞의 날짜는 이번 질문의 것이 아니기 쉽다. */
const EARLIER = 2
/** 태어나기 전의 때는 이름만 적는다 — 넷까지. */
const MOST_UNBORN = 4
/** 이보다 긴 지난 구간은 날이 아니라 달로 답한다. */
const MOST_IN_RANGE = 31
/** 오는 구간은 그 안에서 하루를 고르는 말일 수 있다 — 두 달까지 하루하루. */
const MOST_TO_CHOOSE = 62
/** 그보다 길고 요일을 말한 구간은 그 요일만 — 한 해까지. */
const MOST_OF_WEEKDAY = 366
/** 이보다 긴 동안은 달이 아니라 해로 답한다. */
const MOST_MONTHS_BETWEEN = 12

const ymOf = (ymd: string): NamedMonth => ({
  year: Number(ymd.slice(0, 4)),
  month: Number(ymd.slice(5, 7)),
})
const no = (m: NamedMonth) => m.year * 12 + m.month - 1
const monthNo = (k: number): NamedMonth => ({ year: Math.floor(k / 12), month: (k % 12) + 1 })
const monthsBetween = (a: NamedMonth, b: NamedMonth): NamedMonth[] => {
  const n = no(b) - no(a) + 1
  return n > 0 && n <= MOST_MONTHS_BETWEEN
    ? Array.from({ length: n }, (_, i) => monthNo(no(a) + i))
    : [a, b]
}

/**
 * 구간의 하루하루 — 두 달까지는 요일을 말했어도 모두('토요일은 안 돼요', '금요일마다 병원에 가요' 가 다른 날을 가리지
 * 않게). 더 길면 말한 요일만, 요일도 없으면 두 끝만 내고 줄이 없는 동안을 알린다(long).
 */
function daysIn({ from, through }: AskedDay, today: string, wish: readonly number[]) {
  const days: string[] = []
  for (let d = from; d <= through && days.length <= MOST_OF_WEEKDAY; d = addDaysYmd(d, 1))
    days.push(d)
  if (days.length <= (through < today ? MOST_IN_RANGE : MOST_TO_CHOOSE)) return { days, long: [] }
  if (through < today || days.length > MOST_OF_WEEKDAY) return { days: [from, through], long: [] }
  const wished = days.filter((d) => wish.includes(weekdayNo(d)))
  return { days: wished.length ? wished : [from, through], long: [{ from, through }] }
}

/** 두 달 사이가 구간인가 — '2023년 3월부터 9월까지', 'March 5 to June 20'. */
const JOIN =
  /^(?:\s*\d{1,2}\s*일|\s+\d{1,2}(?:st|nd|rd|th)?,?)?(?:\s+(?:19|20|21)\d{2})?\s*(?:부터|에서|[-–~]|to|through|thru|until|till)\s*(?:(?:19|20|21)\d{2}\s*년\s*)?$/i
const spanned = (text: string, said: readonly SaidMonth[]): NamedMonth[] => {
  const sorted = [...said].sort((a, b) => a.at - b.at)
  return sorted.flatMap((m, i) => {
    const next = sorted[i + 1]
    return next && JOIN.test(text.slice(m.end, next.at)) ? monthsBetween(m, next) : [m]
  })
}
/** '작년 이맘때', 'this time last year' — 그해의 이달. */
const THIS_TIME: ReadonlyArray<readonly [RegExp, number]> = [
  [/재작년\s*(?:이맘때|이때쯤|이\s*무렵|오늘)/, -2],
  [
    /(?:(?<!재)작년|지난해|1년\s*전|일\s*년\s*전)\s*(?:이맘때|이때쯤|이\s*무렵|오늘)|\b(?:a|one)\s+year\s+ago\s+today\b|\b(?:this|around\s+this)\s+time\s+last\s+year\b/i,
    -1,
  ],
  [/내년\s*(?:이맘때|이때쯤|이\s*무렵)|\bthis\s+time\s+next\s+year\b/i, 1],
]

const unique = <T>(xs: readonly T[], key: (x: T) => string): T[] => [
  ...new Map(xs.map((x) => [key(x), x])).values(),
]
const monthKey = (m: NamedMonth) => `${m.year}-${m.month}`

/** 코드가 센 때의 이름 — 말한 그대로('3주 뒤', 'last Friday', '추석'). */
const countedTimes = (days: readonly AskedDay[], years: ReturnType<typeof writtenYears>) => [
  ...days.flatMap(({ name, from, about }): CountedTime[] =>
    name ? [{ name, ymd: about ? from.slice(0, 7) : from }] : []
  ),
  ...years.flatMap(({ year, counted }): CountedTime[] =>
    counted ? [{ name: { en: counted, ko: counted }, ymd: `${year}` }] : []
  ),
]

const PAIR = String.raw`\d{1,2}[.-]\d{1,2}`
const NEXT = String.raw`(?:\s*,\s*|\s+)${PAIR}`
/** 점이나 줄표로만 쓴 날들 — '3.15 4.20 5.30', '2027.3.15 4.20'. 해 없이 하나나 둘은 점수나 무게일 수 있다. */
const LISTED = new RegExp(
  String.raw`(?<![\d.-])(?:(20\d\d)[.\s-]\s?${PAIR}|${PAIR}${NEXT})(?:${NEXT})+(?![.-]?\d)`,
  'g'
)
const RANGE = /(?<!\d)(20\d\d)(\d\d)(\d\d)\s?[-~]\s?(20\d\d)(\d\d)(\d\d)(?!\d)/g

/** 'the last Friday in July', 'my last year of college' — 지난주 금요일이나 작년이 아니다. */
const LAST_OF =
  /\blast(?=\s+(?:week|weekend|month|year)\s+of\b|\s+(?:week|weekend|[a-z]+day)\s+(?:of|in)\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/gi
/** '8-14-2027' — 빗금 날짜와 같은 차례다. */
const DASHED = /(?<![\d-])(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])-(20\d\d)(?![\d-])/g
/** '헤어진 게 2주 전이에요' — '2주 전에'와 같은 말이다. */
const AGO_IS = /((?:\d|[가-힣])\s*(?:일|주|개월|달)\s*전)(?=이)/g

/**
 * 다른 데서 읽는 꼴로 다듬은 글 — 숫자로만 늘어놓은 날들은 '3/15, 4/20, 5/30' 으로, 오늘이 아니라 어떤 일에서 센 때는
 * 지운다(countStart).
 */
export function withListedDates(t: TimeText): TimeText {
  const listed = (text: string) =>
    text.replace(RANGE, '$1-$2-$3~$4-$5-$6').replace(LISTED, (list, year?: string) => {
      const days = (list.slice(year?.length ?? 0).match(/\d+[.-]\d+/g) ?? []).map((d) =>
        d.split(/[.-]/)
      )
      if (!days.every(([m, d]) => +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31)) return list
      return `${year ? `${year}/` : ''}${days.map((d) => d.join('/')).join(', ')}`
    })
  const plain = (text: string) =>
    withoutOtherCounts(listed(text))
      .replace(LAST_OF, 'final')
      .replace(DASHED, '$1/$2/$3')
      .replace(AGO_IS, '$1 ')
  return typeof t === 'string' ? plain(t) : { ...t, text: plain(t.text) }
}

/** 이번 질문과 앞의 말에 적힌 때 — texts 는 timeTexts 의 것(첫째가 이번 질문), 태어난 날을 지운 것. */
export function writtenTimes(texts: readonly TimeText[], opts: WrittenOptions): WrittenTimes {
  const { today, birthYear } = opts
  const here = ymOf(today)
  const text = timeWords(texts[0], here.year)
  // 어느 해의 달인지 글로 정할 수 없으면 두 해를 다 낸다 — 줄마다 해가 적혀 있다.
  const read = (words: string, earlier: readonly TimeText[]) =>
    (['near', 'next'] as const).map((year) => {
      const months = writtenMonths(words, earlier, opts, year)
      return { months, days: writtenDays(words, { today, months }) }
    })
  const own = read(text, texts.slice(1))
  const days = own.flatMap((r) => r.days)
  const years = writtenYears(text, here.year)
  const thisTime = THIS_TIME.flatMap(([re, n]) =>
    re.test(text) ? [{ year: here.year + n, month: here.month }] : []
  )
  // 앞의 말은 날짜로 적은 것만 — '내일'은 그때의 내일이다.
  const before = texts.slice(1, 1 + EARLIER).map((t, i) => {
    const said = read(timeWords(t, here.year), texts.slice(i + 2))
    return {
      months: said.flatMap((r) => r.months),
      days: said.flatMap((r) => r.days).filter((d) => !d.name && d.kind !== 'past'),
    }
  })
  const exact = days.filter((d) => !d.about)
  const alive = (year: number) => year >= birthYear
  // '토요일이면 좋겠어요' 는 앞에서 말한 구간의 토요일이다.
  const said = texts.slice(1, 1 + EARLIER).map((t) => timeWords(t, here.year))
  const wish = wishedWeekdays([text, ...said].join('\n'))
  const inside = [...exact, ...before.flatMap((b) => b.days)].map((d) => daysIn(d, today, wish))
  const dates = unique(
    inside.flatMap((r) => r.days),
    (d) => d
  )
  // 날짜로 적은 달은 그날이 답한다 — 달을 통째로 말한 것이 아니다.
  const dated = new Set(dates.map((d) => monthKey(ymOf(d))))
  const months = unique(
    [
      ...own.flatMap((r) => spanned(text, r.months)),
      ...days.flatMap((d) => (d.about ? [ymOf(d.from)] : [])),
      ...writtenSeasons(text, today).flat(),
      ...thisTime,
      ...before.flatMap((b) => b.months),
    ],
    monthKey
  )
    .map(({ year, month }) => ({ year, month }))
    .filter((m) => !dated.has(monthKey(m)))
  // '2024년 3월 9일'의 2024년도 해를 통째로 말한 것이 아니다.
  const withDate = new Set([...dates.map((d) => ymOf(d).year), ...months.map((m) => m.year)])
  const whole = [...new Set(years.map((y) => y.year))].filter((y) => !withDate.has(y))
  const inMonths = (m: NamedMonth) => `${m.year}-${String(m.month).padStart(2, '0')}`
  return {
    days: dates.filter((d) => alive(ymOf(d).year)),
    long: unique(
      inside.flatMap((r) => r.long),
      (r) => `${r.from}~${r.through}`
    ),
    months: months.filter((m) => alive(m.year)),
    years: whole.filter(alive),
    counted: unique(countedTimes(days, years), (c) => c.name.ko),
    unborn: [
      ...dates.filter((d) => !alive(ymOf(d).year)),
      ...months.filter((m) => !alive(m.year)).map(inMonths),
      ...whole.filter((y) => !alive(y)).map(String),
    ].slice(0, MOST_UNBORN),
  }
}
