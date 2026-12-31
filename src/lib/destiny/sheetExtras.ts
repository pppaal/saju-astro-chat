/**
 * 질문이 부르는 때 — 어느 해, 달, 날의 줄이 표에 더 필요한가(COUNSELOR_FORM=sheet). 줄은 rawTables/extras 가 적는다.
 *
 * 어떤 때를 부르는 질문인지는 옛 표와 같은 잣대로 정한다(lifeYearQuery · turnNeeds). 물은 날만 부른다(askedSpan ·
 * askedDays): 토요일을 바라면 토요일만, 5월 15일을 말하면 그 둘레만, 10일부터 20일이면 그 열하루만, 29일까지 답해야 하면
 * 그날까지. 날마다의 줄은 많아야 두 달이다. 때를 새로 말하지 않는 말('왜?', 'pick one')은 앞에서 짚은 때를 잇는다(followUp).
 */
import { askedDays, type AskedDay } from '@/lib/destiny/askedDays'
import {
  askedSpan,
  deadlineOf,
  namedDates,
  weekdayNo,
  wishedWeekdays,
  type DayRange,
} from '@/lib/destiny/askedSpan'
import {
  asksOfDays,
  asksOtherDays,
  asksWeekLater,
  pointsBack,
  pointsToDay,
} from '@/lib/destiny/followUp'
import { addDaysYmd, dayStartUtcMs } from '@/lib/destiny/fullDate'
import { yearCoveredByMonthsAhead } from '@/lib/destiny/lifeMap'
import {
  ASKS_FOR_DAYS,
  DAY_ALONE,
  askedYearView,
  asksOfPast,
  namesYear,
  pickDetailMonths,
  pickDetailYears,
  pickStretchYears,
  saidMonths,
  talkedTime,
  timeWords,
  type AgePeople,
  type NamedMonth,
  type TimeText,
} from '@/lib/destiny/lifeYearQuery'
import { daysOfMonth, monthLeftBy } from '@/lib/destiny/monthDays'
import type { SheetView } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import {
  FAST_BODIES,
  findExacts,
  keyTargets,
  needPlaces,
  type ExactHit,
} from '@/lib/destiny/skyScan'
import { asksWhenToAct, needsSingleDays, withoutIdleWhen } from '@/lib/destiny/turnNeeds'

const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)

/** 덧붙는 줄의 머리 — 두 사람 상담도 같은 말을 쓴다. */
export const extrasBlock = (rows: readonly string[], lang: SheetLang): string =>
  rows.length
    ? [L(lang, 'More of the data, for this question:', '이 질문에 필요한 자료 더:'), ...rows].join(
        '\n'
      )
    : ''

// ─── 질문이 부른 때 ─────────────────────────────────────────────────────────────────────

export interface AskedTimes {
  /** 한 줄씩 적을 달 — '2027년 가을부터 2028년 봄'이면 그 아홉 달. */
  months: NamedMonth[]
  /** 물은 하루하루 — 날을 물을 때만, 많아야 두 달: 바라는 요일만, 짚은 날의 둘레만, 마감까지만. 14일(soon)은 따로다. */
  dates: string[]
  /** 그해의 달마다 — 많아야 두 해. */
  yearMonths: number[]
  /** 해 한 줄씩 — 여러 해를 통째로 물을 때('my forties'). */
  stretch: number[]
  /** 오늘부터 14일. */
  soon: boolean
  /** 지난 일을 묻나 — 그러면 올해나 이번 달은 지나간 쪽의 줄이 답이다. */
  over: boolean
  /** 코드가 센 날 — '50일 뒤', 'Chuseok'. 줄 앞에 날짜를 적는다. */
  counted: Array<{ name: Readonly<Record<SheetLang, string>>; ymd: string }>
  /** 짚은 날 하루하루 — 모두 표에 있으면 그 둘레를 더 싣지 않는다. */
  named: string[]
}

export interface AskedOptions {
  birthYear: number
  /** 보는 사람의 오늘. */
  today: string
  timeZone: string
  names?: ReadonlyArray<string | null | undefined>
  /** 나이를 셀 사람들 — 두 사람 상담이면 저마다의 태어난 해. */
  ages?: AgePeople
  /** 다른 문장에서 말해 둔 지난 해를 이 달의 해로 읽지 않나 — 근거 구성만(lifeYearQuery). */
  toldYears?: true
}

export const SOON_DAYS = 14
/** 달이나 다른 해를 짚은 질문에서도 오늘부터의 날이 필요한 말. */
const SOON =
  /\b(?:today|tonight|tomorrow|(?:this|next)\s+week(?:end)?)\b|오늘|내일|모레|(?:이번|다음)\s*주/i
/** 이번 주나 다음 주의 요일로 읽히는 말. */
const WEEKDAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|[월화수목금토일]요일(?!\s*마다)/i
const EN_MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
/** 날짜를 짚은 말 — 'October 9', '1/14', '9일'. */
const DATE = new RegExp(
  [
    `\\b${EN_MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?!\\d)|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${EN_MONTH}\\b`,
    `(?<![\\d/])\\d{1,2}/\\d{1,2}(?![\\d%])|\\b\\d{4}-\\d{1,2}-\\d{1,2}\\b`,
    `(?<!\\d)\\d{1,2}\\s*일(?!\\s*(?:전|째|간|차|동안|곱))`,
  ].join('|'),
  'i'
)
const WHICH_WEEK =
  /\b(?:which|what|best|good)\b[^.?!]{0,24}\bweek(?:end)?s?\b|(?:어느|무슨|몇\s*째|몇\s*번째|좋은)\s*주/i
/** '괜찮은 날로 골라 주세요' — 좋은 날(ASKS_FOR_DAYS)과 같은 말. */
const FIT_DAY = /(?:괜찮은|맞는|적당한|편한)\s*날(?!씨)/
/** 어느 날이 좋은지 고르라고 하나. */
const asksToPick = (said: string): boolean =>
  [ASKS_FOR_DAYS, FIT_DAY, WHICH_WEEK].some((r) => r.test(said))
/** 짚은 달의 날을 묻나 — 달이 답인 질문('언제 말할까요?')과 지나가는 말('주말여행')은 아니다. */
const asksWhichDay = (said: string): boolean =>
  asksToPick(said) || [WEEKDAY, DATE, DAY_ALONE].some((r) => r.test(said))
/** 곧 올 날을 묻나 — 물음 문장이나 마지막 문장이 날을 말할 때. 사정을 말하는 '하루가 길어요'는 아니다. */
const asksSoon = (said: string, names?: ReadonlyArray<string | null | undefined>): boolean =>
  said
    .split(/(?<=[.!?…])\s+|\n+/)
    .filter((s) => s.trim())
    .some(
      (s, i, all) =>
        needsSingleDays([withoutIdleWhen(s, names)]) &&
        (i === all.length - 1 || /\?\s*$/.test(s) || SOON.test(s) || WEEKDAY.test(s))
    )
/** 일터나 관공서와 하는 일 — 주말에는 말할 사람이 없다. */
const OFFICE =
  /\b(?:company|boss|manager|hr|job|work|office|bank|lawyer|court|school|offer)\b|회사|상사|팀장|인사팀|은행|거래처|학교|법원|직장/i
/** 한 해의 달보다 많이 짚은 것은 달을 묻는 말이 아니다. */
const MOST_MONTHS = 12
/** 날마다의 줄은 많아야 두 달 — 그보다 길면 바라는 요일이 있을 때만. */
const MOST_DAY_MONTHS = 2
/** 구간의 하루하루도 두 달까지. */
const MOST_DAYS = 62
const ymOf = (m: NamedMonth) => `${m.year}-${String(m.month).padStart(2, '0')}`

/** 이번 질문만으로 읽은 때 — 앞 질문들은 해와 달을 잇는 데에만 쓴다. */
function ownTimes(texts: readonly TimeText[], opts: AskedOptions): AskedTimes {
  const { birthYear, today, timeZone, names, ages } = opts
  const currentYear = Number(today.slice(0, 4))
  const lastSoon = addDaysYmd(today, SOON_DAYS - 1)
  const thisMonth = today.slice(0, 7)
  const covered = (m: NamedMonth) => monthLeftBy(m, today, lastSoon)
  const words = texts.map((t) => timeWords(t, currentYear))
  const [said = '', before = ''] = words
  const past = asksOfPast(said)
  const over = past === 'only'
  // '10월 며칠이 좋아요?' 뒤의 '11월은요?'도, 토요일을 바란 뒤의 '5월은 어때요?'도 날을 묻는다.
  const wishBefore = asksWhichDay(before) ? wishedWeekdays(before) : []
  const wishNow = wishedWeekdays(said)
  const wish = wishNow.length ? wishNow : wishBefore
  const asksWhen = asksWhenToAct(said, before, names)
  // 마감을 말한 것('1월 29일까지 답을 달래요. 받을까요?')만으로는 날을 묻는 것이 아니다.
  const due = deadlineOf([said], today)
  const picking = asksToPick(said) || asksWhen || (due !== null && WHEN_WORD.test(said))
  const onlyDue =
    due !== null &&
    !picking &&
    !WEEKDAY.test(said) &&
    namedDates(said, today).every((d) => d === due)

  const earlier = talkedTime(texts.slice(1), opts)
  const span = askedSpan(said, today, { year: earlier.year, over })
  const own = span.length
    ? span
    : pickDetailMonths(texts.slice(0, 1), { ...opts, max: MOST_MONTHS })
  // 때를 새로 말하지 않고 날을 이어 물으면 앞에서 말한 구간이다.
  const followed = !own.length && asksWhichDay(said) ? askedSpan(before, today) : []
  const months = [span, followed].find((x) => x.length) ?? [
    ...pickDetailMonths(texts, { ...opts, max: MOST_MONTHS }),
  ]

  const years = {
    birthYear,
    currentYear,
    ages,
    // 올해의 남은 달은 표에 있지만, 지난 일을 물으면 지나간 달이 답이다.
    isCovered: (y: number) =>
      !(past && y === currentYear) && yearCoveredByMonthsAhead(y, today, timeZone),
    hasYearRow: () => true,
  }
  const deadline = picking ? deadlineOf(own.length ? [said] : words, today) : null
  const days = onlyDue
    ? []
    : askedDays(said, {
        today,
        months: saidMonths(texts, opts),
        over,
        picking: picking || WHEN_WORD.test(said),
      })
  /**
   * 달을 짚은 질문에는 그 달들이 답이다 — 그해 열두 달은 '월별로'라고 물을 때만. 앞 질문의 해는 그 질문이 한 해를
   * 통째로 물었고(달 하나가 아니라) 이번 질문이 곧 할 일의 날을 묻지 않을 때만 이어진다.
   */
  const detail = () => {
    if (months.length || deadline) return []
    const named = pickDetailYears(texts.slice(0, 1), years)
    if (named.length || days.length || asksWhenToAct(said, '', names)) return named
    const giver = texts.slice(1).find((t) => pickDetailYears([t], years).length)
    return giver && !pickDetailMonths([giver], opts).length ? pickDetailYears(texts, years) : []
  }
  const view = span.length ? null : askedYearView(texts, { birthYear, today, ages })
  const yearMonths = [...new Set([...(typeof view === 'number' ? [view] : []), ...detail()])]
    .slice(0, 2)
    .sort((a, b) => a - b)
  const stretch = pickStretchYears(texts, { birthYear, currentYear, ages })

  const forDays =
    (asksWhichDay(said) && !onlyDue) || ASKS_FOR_DAYS.test(before) || wishBefore.length > 0
  // 석 달이 넘는 구간의 날을 모두 적으면 너무 길다 — 바라는 요일만. 철을 짚고 날을 고르라면 주말만.
  const season = span.length === 3 && asksToPick(said) && !wish.length
  const wished = season ? [6, 0] : wish
  const close = months.length <= MOST_DAY_MONTHS || wished.length ? months : []
  const whole = forDays
    ? close.filter((m) => (over ? ymOf(m) <= thisMonth : !covered(m) && ymOf(m) >= thisMonth))
    : []
  const dates = deadline
    ? datesOf({ from: today, through: deadline }).filter(
        (d) => !OFFICE.test(words.join(' ')) || ![0, 6].includes(weekdayNo(d))
      )
    : datesAsked(days, whole, { said, wish: wished, today, over })
  const elsewhere =
    [...months, ...stretch, ...yearMonths.filter((y) => y !== currentYear), ...days].length > 0
  return {
    months,
    dates,
    yearMonths,
    stretch,
    soon:
      !deadline &&
      !over &&
      (elsewhere
        ? SOON.test(said) || (forDays && close.some(covered))
        : asksWhen || asksSoon(said, names) || asksSoon(before, names)),
    over: past !== null,
    counted: days.flatMap((d) => (d.name ? [{ name: d.name, ymd: d.from }] : [])),
    named: days.flatMap((d) => (d.kind === 'day' || d.kind === 'counted' ? [d.from] : [])),
  }
}
/** 마감과 함께 쓰면 그날까지의 날을 묻는 말. */
const WHEN_WORD = /언제|\bwhen\b/i

/**
 * 줄을 적을 날 — 짚은 날과 그 둘레, 말한 구간의 모든 날. 어느 날이 좋은지 고르라면 그 달들의 날 전부(요일을 바라면 그
 * 요일만). 지난 일이 아니면 오늘부터의 날만.
 */
function datesAsked(
  days: readonly AskedDay[],
  months: readonly NamedMonth[],
  opts: { said: string; wish: readonly number[]; today: string; over: boolean }
): string[] {
  const { said, wish, today, over } = opts
  const wishedOnly = (xs: string[]) =>
    wish.length ? xs.filter((d) => wish.includes(weekdayNo(d))) : xs
  const rows = days.flatMap((d) => {
    const all = datesOf(d.rows)
    if (d.kind !== 'range') return all
    const some = wishedOnly(all)
    return some.length <= MOST_DAYS ? some : []
  })
  const picked = days.some((d) => d.kind !== 'day')
  const all =
    days.length && (picked || !asksToPick(said))
      ? []
      : wishedOnly(months.flatMap((m) => daysOfMonth(m).map((d) => d.ymd)))
  return [...new Set([...rows, ...all])].filter((d) => (over ? d <= today : d >= today)).sort()
}

const isEmpty = (t: AskedTimes): boolean =>
  ![t.months, t.dates, t.yearMonths, t.stretch, t.counted].some((x) => x.length)

/** 앞 답이 첫머리에서 말한 때 — '언제 옮길까?'의 답이 5월 14일이라면 뒤의 '왜?'는 그날을 묻는다. */
function answeredTimes(
  t: TimeText | undefined,
  said: string,
  opts: AskedOptions
): AskedTimes | null {
  if (!t || typeof t === 'string') return null
  const text = t.answer.trim().slice(0, 1200)
  const asked = askedDays(text, {
    today: opts.today,
    months: saidMonths([text], opts),
    over: false,
    picking: false,
  }).filter((d) => d.kind === 'day' && d.from >= opts.today)
  const { months } = talkedTime([t], opts)
  const none = { yearMonths: [], stretch: [], soon: false, over: false, counted: [] }
  if (asked.length && asked.length <= MOST_NAMED) {
    const dates = asked.flatMap((d) =>
      datesOf({ from: addDaysYmd(d.from, -3), through: addDaysYmd(d.from, 3) })
    )
    return {
      ...none,
      months: [],
      dates: [...new Set(dates)].filter((d) => d >= opts.today).sort(),
      named: asked.map((d) => d.from),
    }
  }
  if (!months.length || months.length > MOST_DAY_MONTHS || !asksOfDays(said)) return null
  const dates = months.flatMap((m) => daysOfMonth(m).map((d) => d.ymd))
  return { ...none, months, dates: dates.filter((d) => d >= opts.today), named: [] }
}
/** 답이 이보다 많은 날을 말했으면 어느 날을 가리키는지 모른다. */
const MOST_NAMED = 4

/** 짚은 날들이 든 달의 하루하루 — 두 달까지. */
function monthsOfDays(days: readonly string[], today: string): Pick<AskedTimes, 'dates' | 'named'> {
  const months = [...new Set(days.map((d) => d.slice(0, 7)))].slice(0, MOST_DAY_MONTHS)
  const all = months.flatMap((ym) => {
    const [year, month] = ym.split('-').map(Number)
    return daysOfMonth({ year, month }).map((d) => d.ymd)
  })
  return { dates: all.filter((d) => d >= today), named: [] }
}

/** 때를 새로 말하지 않고 앞을 가리키는 말이면 앞에서 짚은 때 — 아니면 null. */
function followedTimes(texts: readonly TimeText[], opts: AskedOptions): AskedTimes | null {
  const { birthYear, today, ages } = opts
  const currentYear = Number(today.slice(0, 4))
  const said = timeWords(texts[0], currentYear)
  // '그 다음 주는?' 은 오늘이 아니라 앞에서 짚은 날에서 센다.
  if (texts.length < 2 || !pointsBack(said) || SOON.test(said.replace(/그\s*다음\s*주/g, '')))
    return null
  if (namesYear(said, { birthYear, currentYear, ages }) || saidMonths([texts[0]], opts).length)
    return null
  if (DAY_ALONE.test(said)) return null
  const last = pointsToDay(said) ? texts.length : 2
  for (let i = 1; i < last; i++) {
    const before = askedTimes(texts.slice(i), opts)
    // '내년에 언제 옮길까?' 에 '4월이 좋아요' 라고 답했으면 '날짜로 말해줘' 는 그 4월의 날을 묻는다.
    const wide = asksOfDays(said) && !before.dates.length && !before.months.length
    const answered = isEmpty(before) || wide ? answeredTimes(texts[i], said, opts) : null
    const found = answered ?? (isEmpty(before) ? null : before)
    if (!found) continue
    if (found.named.length && asksOtherDays(said))
      return { ...found, ...monthsOfDays(found.named, today) }
    if (found.named.length && asksWeekLater(said)) {
      const last = found.named[found.named.length - 1]
      const week = datesOf({ from: last, through: addDaysYmd(last, 10) })
      return { ...found, dates: week, named: [addDaysYmd(last, 7)] }
    }
    const wish = wishedWeekdays(said)
    if (!wish.length) return found
    // '토요일은?' — 앞에서 짚은 달의 토요일. 달을 짚지 않았으면 그날들의 앞뒤 두 주.
    const pool = found.months.length
      ? found.months.flatMap((m) => daysOfMonth(m).map((d) => d.ymd))
      : found.dates.length
        ? datesOf({
            from: addDaysYmd(found.dates[0], -SOON_DAYS),
            through: addDaysYmd(found.dates[found.dates.length - 1], SOON_DAYS),
          })
        : []
    return {
      ...found,
      dates: pool.filter((d) => wish.includes(weekdayNo(d)) && (found.over || d >= today)),
      named: [],
    }
  }
  return null
}

/** 이번 질문이 부르는 때 — 제 때를 말하지 않는 짧은 말은 앞 질문의 때로 읽는다. */
export function askedTimes(texts: readonly TimeText[], opts: AskedOptions): AskedTimes {
  const own = ownTimes(texts, opts)
  const before = followedTimes(texts, opts)
  return before ? { ...before, soon: own.soon || before.soon } : own
}

// ─── 부른 때의 날들 ─────────────────────────────────────────────────────────────────────

export const monthRange = (m: NamedMonth): DayRange => {
  const days = daysOfMonth(m)
  return { from: days[0].ymd, through: days[days.length - 1].ymd }
}
export const yearRange = (y: number): DayRange => ({ from: `${y}-01-01`, through: `${y}-12-31` })
export const datesOf = ({ from, through }: DayRange): string[] => {
  const out: string[] = []
  for (let d = from; d <= through; d = addDaysYmd(d, 1)) out.push(d)
  return out
}

/** 그 날들에 빠른 행성이 태어난 자리에 정확히 닿는 것 — 잇달은 날은 한 번에 훑는다. */
export function fastExactsOn(v: SheetView, dates: readonly string[], timeZone: string): ExactHit[] {
  if (!v.sky) return []
  const side = {
    chart: v.sky._chart,
    placeUnreliable: v.sky.natal.placeUnreliable,
    timeUnknown: v.person.birthTimeUnknown,
  }
  const runs = dates.reduce<DayRange[]>((out, d) => {
    const last = out.at(-1)
    if (last && addDaysYmd(last.through, 1) === d) last.through = d
    else out.push({ from: d, through: d })
    return out
  }, [])
  return runs.flatMap((r) => {
    needPlaces(FAST_BODIES, r, timeZone)
    const [t0, t1] = [r.from, addDaysYmd(r.through, 1)].map((d) => dayStartUtcMs(d, timeZone))
    return FAST_BODIES.flatMap((b) => findExacts(b, keyTargets(side), t0, t1, timeZone))
  })
}
