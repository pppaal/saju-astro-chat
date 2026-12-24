/**
 * 질문에 따라 사실지에 덧붙는 줄(COUNSELOR_FORM=sheet) — 사실지에 없는 달 · 해 · 날만, 사실지와 같은 줄로.
 *
 * 어떤 때를 부르는 질문인지는 옛 표와 같은 잣대로 정한다(lifeYearQuery · turnNeeds). 달을 셋 넘게 짚어도 달 줄은
 * 모두 가고("10월이랑 3월 중에"), 날마다의 줄은 날을 물을 때만, 많아야 두 달이다: 두 달의 날이 사실지보다 길다.
 * 물은 날만 싣는다(askedSpan): 토요일을 바라면 토요일만, 5월 15일을 말하면 그 둘레만, 29일까지 답해야 하면 그날까지.
 * 저장하지 않는다 — 질문마다 다르다.
 */
import { monthWindows, yearWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import {
  askedSpan,
  deadlineOf,
  namedDates,
  weekdayNo,
  wishedWeekdays,
  type DayRange,
} from '@/lib/destiny/askedSpan'
import { pickLines } from '@/lib/destiny/counselorSheet'
import {
  eclipseContacts,
  eclipseHouseOf,
  eclipseKindLabel,
  eclipseWindow,
} from '@/lib/destiny/eclipseRows'
import { addDaysYmd, dayStartUtcMs, weekdayOf, ymdInTz } from '@/lib/destiny/fullDate'
import { yearCoveredByMonthsAhead, type LifeMapPerson } from '@/lib/destiny/lifeMap'
import {
  ASKS_FOR_DAYS,
  DAY_ALONE,
  askedYearView,
  pickDetailMonths,
  pickDetailYears,
  pickStretchYears,
  timeWords,
  type NamedMonth,
  type TimeText,
} from '@/lib/destiny/lifeYearQuery'
import { daysOfMonth, monthLeftBy } from '@/lib/destiny/monthDays'
import { dayReason, pickDays, type MarkedDay } from '@/lib/destiny/pickedTimes'
import {
  dayRow,
  exactLines,
  loadSheetView,
  monthRow,
  periodAge,
  periodRow,
  planetSteps,
  returnsLine,
  sheetLine,
  sheetMonths,
  sheetPeriods,
  sheetYears,
  slowPlanetLines,
  yearRow,
  type SheetPerson,
  type SheetView,
} from '@/lib/destiny/sheetRows'
import {
  aspectWords,
  bodyWords,
  dateWords,
  isSheetBody,
  signOfLongitude,
  signWords,
  type SheetLang,
} from '@/lib/destiny/sheetWords'
import { FAST_BODIES, findExacts, keyTargets } from '@/lib/destiny/skyScan'
import { asksAboutEclipses, needsSingleDays } from '@/lib/destiny/turnNeeds'
import { logger } from '@/lib/logger'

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
  /** 날마다 적을 달 — 날을 물을 때만, 많아야 둘(바라는 요일이 있으면 그 구간 모두). 14일 줄이 다 싣는 달은 뺀다. */
  days: NamedMonth[]
  /** 그 가운데 줄을 적을 하루하루 — 바라는 요일만, 짚은 날의 둘레만, 마감까지만. 14일(soon)은 따로다. */
  dates: string[]
  /** 그해의 달마다 — 많아야 두 해. */
  yearMonths: number[]
  /** 해 한 줄씩 — 여러 해를 통째로 물을 때('my forties'). */
  stretch: number[]
  /** 오늘부터 14일. 두 사람 상담(fortnight: false)에서는 곧 할 일을 언제 할지 물을 때만. */
  soon: boolean
  /** 어린 시절을 묻나 — 그때의 10년은 사실지에 글자만 있다. */
  childhood: boolean
}

export const SOON_DAYS = 14
/** 달이나 다른 해를 짚은 질문에서도 오늘부터의 날이 필요한 말. */
const SOON =
  /\b(?:today|tonight|tomorrow|(?:this|next)\s+week(?:end)?)\b|오늘|내일|모레|(?:이번|다음)\s*주/i
const CHILDHOOD =
  /\bchildhood\b|\b(?:as|when\s+i\s+was)\s+a\s+(?:kid|child|little)\b|어린\s*시절|어릴\s*(?:때|적)|어렸을|유년/i
/** 이번 주나 다음 주의 요일로 읽히는 말. */
const WEEKDAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|[월화수목금토일]요일(?!\s*마다)/i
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
const asksSoon = (said: string): boolean =>
  said
    .split(/(?<=[.!?…])\s+|\n+/)
    .filter((s) => s.trim())
    .some(
      (s, i, all) =>
        needsSingleDays([s]) &&
        (i === all.length - 1 || /\?\s*$/.test(s) || SOON.test(s) || WEEKDAY.test(s))
    )
/** 곧 하는 일의 때 — '먼저 만나자고 해 볼까요? 언제쯤이 좋아요?', 'what day do i tell them'. */
const WHEN = /언제(?!나|든)|며칠|무슨\s*요일|\bwhen\b|\b(?:what|which)\s+day\b|\bhow\s+soon\b/i
const SOON_ACT =
  /\b(?:tell|ask|call|text|message|email|say|sign|send|reply|apply|submit|hand\s+in|give\s+notice|meet)\b|만나자|말(?:하|할|을|씀)|얘기|이야기|연락|전화|보내|고백|서명|접수|제출|통보|답(?:하|할|을|장)/i
const asksOfSoonAct = (said: string): boolean => WHEN.test(said) && SOON_ACT.test(said)
/** 할지 말지 묻는 말 — '옮겨도 될까요?', 'should i take it'. '왜 혼자일까요?'는 아니다. */
const TO_DO_OR_NOT =
  /(?<![일이])까요|[해아어여]도\s*(?:돼|되|괜찮)|말아요|말까|할지|(?:해야|져야|가야|둬야)\s*(?:돼|되|하|합)|는\s*게\s*(?:나|좋|맞)|\bshould\b|\b(?:do|can|could|shall)\s+(?:i|we)\b|\bworth\s+it\b|\bor\s+not\b|\btime\s+to\b/i
/** 몇 달, 몇 해 뒤의 일 — 고른 때의 줄이 답한다. */
const FAR_OFF =
  /결혼|연애|만나(?!자)|생기|생겨|풀리|풀려|아이|임신|나아지|좋아지|끝나|\bwill\b|\bmarr|\blove\b|\bmeet\b|\bbaby\b|\bkids?\b|\bget\s+better\b/i
const SHORT = 40
/** 무엇을인지 말하지 않고 때만 이어 묻는 짧은 말('그럼 언제?', 'so when') — 앞에서 할지 말지 물은 그 일이다. */
const asksWhenToDoIt = (said: string, before: string): boolean =>
  said.trim().length <= SHORT && WHEN.test(said) && !FAR_OFF.test(said) && TO_DO_OR_NOT.test(before)
/** 일터나 관공서와 하는 일 — 주말에는 말할 사람이 없다. */
const OFFICE =
  /\b(?:company|boss|manager|hr|job|work|office|bank|lawyer|court|school|offer)\b|회사|상사|팀장|인사팀|은행|거래처|학교|법원|직장/i
/** 짚은 날의 앞뒤로 함께 적는 날. */
const AROUND = { before: 10, after: 4 }
/** 한 해의 달보다 많이 짚은 것은 달을 묻는 말이 아니다. */
const MOST_MONTHS = 12

export function askedTimes(
  texts: readonly TimeText[],
  opts: {
    birthYear: number
    /** 보는 사람의 오늘. */
    today: string
    timeZone: string
    names?: ReadonlyArray<string | null | undefined>
    /** 오늘부터 14일을 날마다 싣는 상담인가 — 두 사람 상담은 그 가운데 고른 날만 싣는다. */
    fortnight?: boolean
  }
): AskedTimes {
  const { birthYear, today, timeZone, fortnight = true } = opts
  const currentYear = Number(today.slice(0, 4))
  const lastSoon = addDaysYmd(today, SOON_DAYS - 1)
  const thisMonth = today.slice(0, 7)
  const covered = (m: NamedMonth) => fortnight && monthLeftBy(m, today, lastSoon)
  const words = texts.map((t) => timeWords(t, currentYear))
  const [said = '', before = ''] = words
  // '10월 며칠이 좋아요?' 뒤의 '11월은요?'도, 토요일을 바란 뒤의 '5월은 어때요?'도 날을 묻는다.
  const wishBefore = asksWhichDay(before) ? wishedWeekdays(before) : []
  const wishNow = wishedWeekdays(said)
  const wish = wishNow.length ? wishNow : wishBefore
  // 마감을 말한 것('1월 29일까지 답을 달래요. 받을까요?')만으로는 날을 묻는 것이 아니다.
  const due = deadlineOf([said], today)
  const onlyDue =
    due !== null &&
    !asksToPick(said) &&
    !WEEKDAY.test(said) &&
    namedDates(said, today).every((d) => d === due)
  const forDays =
    (asksWhichDay(said) && !onlyDue) || ASKS_FOR_DAYS.test(before) || wishBefore.length > 0

  const span = askedSpan(said, today)
  const own = span.length
    ? span
    : pickDetailMonths(texts.slice(0, 1), { ...opts, max: MOST_MONTHS })
  // 때를 새로 말하지 않고 날을 이어 물으면 앞에서 말한 구간이다.
  const followed = !own.length && asksWhichDay(said) ? askedSpan(before, today) : []
  const months = [span, followed].find((x) => x.length) ?? [
    ...pickDetailMonths(texts, { ...opts, max: MOST_MONTHS }),
  ]
  // 구간의 날을 모두 적으면 사실지보다 길다 — 요일을 바랄 때만.
  const close = months.length <= MOST_DAY_MONTHS || wish.length ? months : []

  const years = {
    birthYear,
    currentYear,
    isCovered: (y: number) => yearCoveredByMonthsAhead(y, today, timeZone),
    hasYearRow: () => true,
  }
  const asksWhen = asksOfSoonAct(said) || asksWhenToDoIt(said, before)
  const deadline =
    asksToPick(said) || asksWhen ? deadlineOf(own.length ? [said] : words, today) : null
  /**
   * 달을 짚은 질문에는 그 달들이 답이다 — 그해 열두 달은 '월별로'라고 물을 때만. 앞 질문의 해는 그 질문이 한 해를
   * 통째로 물었고(달 하나가 아니라) 이번 질문이 곧 할 일의 날을 묻지 않을 때만 이어진다.
   */
  const detail = () => {
    if (months.length || deadline) return []
    const named = pickDetailYears(texts.slice(0, 1), years)
    if (named.length || asksOfSoonAct(said)) return named
    const giver = texts.slice(1).find((t) => pickDetailYears([t], years).length)
    return giver && !pickDetailMonths([giver], opts).length ? pickDetailYears(texts, years) : []
  }
  const view = span.length ? null : askedYearView(texts, { birthYear, today })
  const yearMonths = [...new Set([...(typeof view === 'number' ? [view] : []), ...detail()])]
    .slice(0, 2)
    .sort((a, b) => a - b)
  const stretch = pickStretchYears(texts, { birthYear, currentYear })
  const days = forDays
    ? close.filter(
        (m) => !covered(m) && `${m.year}-${String(m.month).padStart(2, '0')}` >= thisMonth
      )
    : []
  const dates = deadline
    ? datesOf({ from: today, through: deadline }).filter(
        (d) => !OFFICE.test(words.join(' ')) || ![0, 6].includes(weekdayNo(d))
      )
    : askedDates(said, days, wish, today)
  const elsewhere = [...months, ...stretch, ...yearMonths.filter((y) => y > currentYear)].length > 0
  return {
    months,
    days: deadline ? [] : days,
    dates,
    yearMonths,
    stretch,
    soon:
      !deadline &&
      (elsewhere
        ? fortnight && (SOON.test(said) || (forDays && close.some(covered)))
        : asksWhen || (fortnight && (asksSoon(said) || asksSoon(before)))),
    childhood: CHILDHOOD.test(said),
  }
}

/** 날마다의 줄은 많아야 두 달 — 그보다 길면 바라는 요일이 있을 때만. */
const MOST_DAY_MONTHS = 2
/** 그 달들에서 줄을 적을 날 — 요일을 바라면 그 요일만, 날짜를 짚으면(며칠이 좋은지 묻지 않고) 그 둘레만. */
function askedDates(
  said: string,
  days: readonly NamedMonth[],
  wish: readonly number[],
  today: string
): string[] {
  const all = days.flatMap((m) => daysOfMonth(m).map((d) => d.ymd))
  const exact = asksToPick(said)
    ? []
    : namedDates(said, today).flatMap((d) => all.filter((x) => x.slice(5) === d.slice(5)))
  const near = exact.flatMap((d) =>
    datesOf({ from: addDaysYmd(d, -AROUND.before), through: addDaysYmd(d, AROUND.after) })
  )
  const wished = wish.length ? all.filter((d) => wish.includes(weekdayNo(d))) : all
  return [...new Set(exact.length ? near : wished)].filter((d) => d >= today).sort()
}

// ─── 한 사람의 줄 ───────────────────────────────────────────────────────────────────────

const monthRange = (m: NamedMonth): DayRange => {
  const days = daysOfMonth(m)
  return { from: days[0].ymd, through: days[days.length - 1].ymd }
}
const yearRange = (y: number): DayRange => ({ from: `${y}-01-01`, through: `${y}-12-31` })
export const datesOf = ({ from, through }: DayRange): string[] => {
  const out: string[] = []
  for (let d = from; d <= through; d = addDaysYmd(d, 1)) out.push(d)
  return out
}

/** 사실지가 이미 싣는 느린 행성의 날(counselorSheet 의 skyLines) 밖의 토막. */
const beyondSheet = (today: string, r: DayRange): DayRange[] => {
  const [first, last] = [addDaysYmd(today, -180), addDaysYmd(today, 730)]
  return [
    { from: r.from, through: r.through < first ? r.through : addDaysYmd(first, -1) },
    { from: r.from > last ? r.from : addDaysYmd(last, 1), through: r.through },
  ].filter((x) => x.from <= x.through)
}

function yearRows(v: SheetView, asked: AskedTimes, lang: SheetLang): string[] {
  if (!v.saju) return []
  const { timeZone } = v.person
  const shown = new Set(sheetYears(v.today, timeZone).map((w) => w.sajuYear))
  const years = [
    ...new Set([
      ...asked.stretch,
      ...asked.yearMonths,
      // 사주의 해는 2월 초에 바뀐다.
      ...asked.months.map((m) => (m.month === 1 ? m.year - 1 : m.year)),
    ]),
  ]
  return years
    .filter((y) => !shown.has(y))
    .sort((a, b) => a - b)
    .flatMap((y) => yearWindows({ start: `${y}-03-01`, end: `${y}-03-01` }, timeZone))
    .flatMap((w) => sheetLine('extra year', () => yearRow(v, w, lang)))
}

/** 여러 해나 어린 시절을 통째로 물을 때 그 해들에 걸친 10년 — 지금과 다음 것은 사실지에 있다. */
function periodRows(v: SheetView, { stretch, childhood }: AskedTimes, lang: SheetLang): string[] {
  if (!v.saju || !v.person.sex || (!stretch.length && !childhood)) return []
  const shown = new Set(sheetPeriods(v))
  const [from, through] = [`${stretch[0]}-01-01`, `${stretch[stretch.length - 1]}-12-31`]
  return (v.map?.cycles ?? [])
    .filter(
      (c) =>
        !shown.has(c) &&
        ((stretch.length && c.from <= through && c.through >= from) ||
          (childhood && periodAge(v, c) < 13))
    )
    .flatMap((c) => sheetLine('extra period', () => periodRow(v, c, lang)))
}

/** 달력의 한 달은 사주의 두 달에 걸치므로 둘 다 적는다. */
function monthRows(v: SheetView, asked: AskedTimes, lang: SheetLang): string[] {
  if (!v.saju) return []
  const shown = new Set(sheetMonths(v).map((w) => w.startDate))
  const got = new Map<string, PeriodWindow>()
  // 올해를 통째로 물으면 지난 달은 답이 아니다.
  const years = asked.yearMonths.map(yearRange).map((r) => ({
    ...r,
    from: r.from.slice(0, 4) === v.today.slice(0, 4) ? v.today : r.from,
  }))
  for (const r of [...years, ...asked.months.map(monthRange)])
    for (const w of monthWindows({ start: r.from, end: r.through }, v.person.timeZone))
      if (!shown.has(w.startDate)) got.set(w.startDate, w)
  return [...got.values()]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .flatMap((w) => sheetLine('extra month', () => monthRow(v, w, lang)))
}

/**
 * 목성과 토성이 있는 곳 — '목성: 2035년 1월 1일에 9하우스, 8월 3일부터 10하우스'. 앞부분이 사실지에 있는 해는
 * '아직 10하우스'로 시작하고(옮긴 날로 읽히지 않게), 남은 날에 옮기지 않으면 뺀다.
 */
function placesLine(v: SheetView, bodies: readonly string[], r: DayRange, lang: SheetLang): string {
  return bodies
    .flatMap((body) => {
      const steps = planetSteps(v, body, r)
      const cut = !r.from.endsWith('-01-01')
      if (cut && steps.length < 2) return []
      const said = steps.map((s, i) => {
        const day = dateWords(s.from, lang)
        const at = s.house
          ? L(lang, `house ${s.house}`, `${s.house}하우스`)
          : signWords(s.sign ?? '', lang)
        if (i) return L(lang, `${at} from ${day}`, `${day}부터 ${at}`)
        return cut
          ? L(lang, `still ${s.house ? 'in ' : ''}${at}`, `아직 ${at}`)
          : L(lang, `${at} on ${day}`, `${day}에 ${at}`)
      })
      return said.length ? [`- ${bodyWords(body, lang)}: ${said.join(', ')}`] : []
    })
    .join('\n')
}

function skyRows(v: SheetView, asked: AskedTimes, lang: SheetLang): string[] {
  if (!v.sky) return []
  const { stretch } = asked
  const years = asked.yearMonths.flatMap((y) => beyondSheet(v.today, yearRange(y)))
  const months = asked.months
    .filter((m) => !asked.yearMonths.includes(m.year))
    .flatMap((m) => beyondSheet(v.today, monthRange(m)))
  // 여러 해는 정확한 날을 다 적으면 길다 — 돌아오는 때와 있는 곳만.
  const long = stretch.length
    ? beyondSheet(v.today, {
        from: `${stretch[0]}-01-01`,
        through: `${stretch[stretch.length - 1]}-12-31`,
      })
    : []
  const places = (r: DayRange, bodies: readonly string[]) => [
    ...sheetLine('extra returns', () => returnsLine(v, r, lang)),
    ...sheetLine('extra places', () => placesLine(v, bodies, r, lang)),
  ]
  return [
    ...[...years, ...months].flatMap((r) =>
      // 60도는 가장 약하다 — 사실지처럼 점성술만 볼 때만.
      slowPlanetLines(v, r, lang, (h) => !v.saju || h.aspect !== 'sextile')
    ),
    ...years.flatMap((r) => places(r, ['Jupiter', 'Saturn'])),
    // 목성은 해마다 하우스를 옮긴다 — 해마다의 줄이 있으면 뺀다.
    ...long.flatMap((r) => places(r, v.saju ? ['Saturn'] : ['Jupiter', 'Saturn'])),
  ]
}

/** 하루하루 — 사주는 날마다, 점성술만 볼 때는 빠른 행성이 태어난 자리에 정확히 닿는 날. */
function dayRows(v: SheetView, asked: AskedTimes, lang: SheetLang): string[] {
  const soon = asked.soon
    ? datesOf({ from: v.today, through: addDaysYmd(v.today, SOON_DAYS - 1) })
    : []
  const dates = [...new Set([...soon, ...asked.dates])].sort()
  if (v.saju) return dates.flatMap((d) => sheetLine('extra day', () => dayRow(v, d, lang)))
  if (!v.sky) return []
  const side = {
    chart: v.sky._chart,
    placeUnreliable: v.sky.natal.placeUnreliable,
    timeUnknown: v.person.birthTimeUnknown,
  }
  const { timeZone } = v.person
  // 잇달은 날은 한 번에 훑는다.
  const runs = dates.reduce<DayRange[]>((out, d) => {
    const last = out.at(-1)
    if (last && addDaysYmd(last.through, 1) === d) last.through = d
    else out.push({ from: d, through: d })
    return out
  }, [])
  const hits = runs.flatMap((r) => {
    const [t0, t1] = [r.from, addDaysYmd(r.through, 1)].map((d) => dayStartUtcMs(d, timeZone))
    return FAST_BODIES.flatMap((b) => findExacts(b, keyTargets(side), t0, t1, timeZone))
  })
  return exactLines(v, FAST_BODIES, hits, lang)
}

/** 앞으로 열두 달의 일식과 월식 — 별자리와 하우스, 태어난 자리에 3도 안으로 드는 것. who 는 두 사람일 때의 이름. */
export function eclipseLine(v: SheetView, lang: SheetLang, who = ''): string {
  if (!v.sky) return ''
  const { timeZone, birthTimeUnknown: timeUnknown } = v.person
  const { _chart: chart, natal } = v.sky
  const { placeUnreliable } = natal
  const noon = new Date(dayStartUtcMs(v.today, timeZone))
  const window = eclipseWindow(noon, timeZone)
  const touched = eclipseContacts(
    chart,
    window.map((w) => w.e),
    { placeUnreliable, timeUnknown }
  )
  const rows = window.map(({ e, day }) => {
    const house = eclipseHouseOf(e, chart, placeUnreliable)
    const at = [
      signWords(signOfLongitude(e.longitude), lang),
      ...(house ? [L(lang, `house ${house}`, `${house}하우스`)] : []),
      ...(touched.get(e) ?? [])
        .filter((c) => isSheetBody(c.point))
        .map((c) => aspectWords(c.aspect, c.point, lang)),
    ]
    const kind = eclipseKindLabel(e, lang)
    return L(
      lang,
      `${kind} eclipse ${dateWords(day, lang)} (${at.join(', ')})`,
      `${dateWords(day, lang)} ${kind}(${at.join(', ')})`
    )
  })
  return rows.length
    ? `- ${who ? `${who}, ` : ''}${L(lang, `${who ? 'e' : 'E'}clipses in the next 12 months: `, '앞으로 열두 달의 일식과 월식: ')}${rows.join('; ')}`
    : ''
}

/** 이 사이트의 달력이 표시한 날 — 날마다 까닭 하나. */
function markedLines(days: readonly MarkedDay[], today: string, lang: SheetLang): string[] {
  const { best, hard } = pickDays(days, today)
  const row = (label: string, xs: readonly MarkedDay[]) =>
    xs.length
      ? [
          `- ${label}: ${[...xs]
            .sort((a, b) => a.iso.localeCompare(b.iso))
            .map((d) => {
              const [wd, date, why] = [weekdayOf(d.iso, lang), dateWords(d.iso, lang), dayReason(d)]
              const day = L(lang, `${wd}, ${date}`, `${date}(${wd})`)
              return why ? `${day}${L(lang, ': ', ': ')}${why}` : day
            })
            .join('; ')}`,
        ]
      : []
  return [
    ...row(L(lang, "Good days in this site's calendar", '이 사이트 달력의 좋은 날'), best),
    ...row(L(lang, "Days to go easy in this site's calendar", '이 사이트 달력의 조심할 날'), hard),
  ]
}

type LoadMonth = (
  person: LifeMapPerson,
  ym: string
) => Promise<{ days: readonly MarkedDay[] } | null>

/** 달력은 사주와 점성을 함께 세므로 둘 다 볼 때만. */
async function markedRows(
  v: SheetView,
  months: readonly NamedMonth[],
  loadMonth: LoadMonth | undefined,
  lang: SheetLang
): Promise<string[]> {
  if (!v.saju || !v.sky || !loadMonth) return []
  const { sex, ...birth } = v.person
  const person = { ...birth, gender: sex ?? ('male' as const) }
  const got = await Promise.all(
    months.map((m) => loadMonth(person, monthRange(m).from.slice(0, 7)))
  )
  return got.flatMap((m) => (m ? markedLines(m.days, v.today, lang) : []))
}

export interface SheetExtrasOptions {
  /** 이번 질문과 앞 대화(timeTexts). */
  texts: readonly TimeText[]
  now: Date
  viewerTimeZone?: string
  lang: SheetLang
  sources: { saju: boolean; astro: boolean }
  /** 이미 만들어 둔 달력의 한 달 — 없으면 null(그 줄을 뺀다). */
  loadMonth?: LoadMonth
}

/** 이번 질문에 덧붙는 한 덩이 — 없으면 ''. 한 부분이 실패해도 나머지는 간다. */
export async function buildSheetExtras(
  person: SheetPerson,
  opts: SheetExtrasOptions
): Promise<string> {
  const { texts, lang, now, sources, loadMonth } = opts
  const { timeZone } = person
  const today = ymdInTz(now, opts.viewerTimeZone ?? timeZone)
  const birthYear = Number(person.birthDate.slice(0, 4))
  const asked = askedTimes(texts, { birthYear, today, timeZone })
  // 식은 이번 질문이 식을 물을 때만 — 겁먹고 토성을 묻는 사람에게 묻지 않은 날들을 주지 않는다.
  const eclipses = sources.astro && asksAboutEclipses(texts.slice(0, 1))
  const { months, days, dates, yearMonths, stretch, soon, childhood } = asked
  const none = ![months, dates, yearMonths, stretch].some((x) => x.length) && !childhood
  if ((none && !soon && !eclipses) || (!sources.saju && !sources.astro)) return ''

  const v = await loadSheetView(person, opts)
  const rows: string[] = []
  const parts: ReadonlyArray<readonly [string, () => string[] | Promise<string[]>]> = [
    ['periods', () => periodRows(v, asked, lang)],
    ['years', () => yearRows(v, asked, lang)],
    ['months', () => monthRows(v, asked, lang)],
    // 사실지의 고른 때는 앞으로 열두 달이다 — 그 밖의 앞날은 그해의 것을. 달 하나를 짚어도 간다: 그 달을 이미
    // 답한 뒤에 다른 말을 하는 셈이 오지 않게.
    [
      'picks',
      () => {
        const last = sheetMonths(v).at(-1)?.endDate ?? today
        const years = [
          ...yearMonths.filter(
            (y) => `${y}-01-01` > today && !yearCoveredByMonthsAhead(y, today, timeZone)
          ),
          ...months.filter((m) => monthRange(m).through > last).map((m) => m.year),
        ]
        return [...new Set(years)].sort((a, b) => a - b).flatMap((y) => pickLines(v, lang, y))
      },
    ],
    ['sky', () => skyRows(v, asked, lang)],
    ['marked days', () => markedRows(v, days, loadMonth, lang)],
    ['days', () => dayRows(v, asked, lang)],
    ['eclipses', () => (eclipses ? sheetLine('eclipses', () => eclipseLine(v, lang)) : [])],
  ]
  for (const [name, make] of parts) {
    try {
      rows.push(...(await make()))
    } catch (err) {
      logger.warn(`[sheetExtras] ${name} failed`, {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return extrasBlock(rows, lang)
}
