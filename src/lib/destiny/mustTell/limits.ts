/**
 * '언제까지'로 말한 때 — '35세 이전에', '3년 안에', 'next 6 months', '내년 상반기', '추석 전에'. 긴 메모만 읽는다. 이것을
 * 모르면 '35세 이전에'는 서른다섯 되는 해 하나로 읽히고, '여섯 달 안에'에는 아홉 달 뒤의 때로 답하게 된다. 순수.
 */
import type { DayRange } from '@/lib/destiny/askedSpan'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import { namedHolidays } from '@/lib/destiny/holidayDates'
import { timeWords } from '@/lib/destiny/lifeYearQuery'

export interface Limit {
  /** 올해부터 그때까지의 해들 — 한 해가 넘는 것. */
  years: number[]
  /** 한 해 안의 동안. */
  span?: DayRange
  /** 때를 이 동안 안에서만 고르나 — '상반기', '여섯 달 안에'. 분기나 명절 뒤처럼 짧으면 그 뒤의 때도 견준다. */
  only?: true
  /** 며칠이나 몇 주 안의 명절인가 — '크리스마스에 고백할까요?'. */
  near?: true
  /** 세기에는 너무 먼 때인가 — '60살까지'. */
  far?: true
  /** 이미 지난 때인가 — 서른여섯에게 '서른 전에'. */
  past?: true
}

const NUMBERS: Readonly<Record<string, number>> = {
  ...{ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 },
  ...{ nine: 9, ten: 10, eleven: 11, twelve: 12, 'a couple of': 2, 'a couple': 2, couple: 2 },
  ...{ 'couple of': 2, few: 3, 'a few': 3 },
  ...{
    한: 1,
    두: 2,
    세: 3,
    석: 3,
    네: 4,
    넉: 4,
    다섯: 5,
    여섯: 6,
    일곱: 7,
    여덟: 8,
    아홉: 9,
    열: 10,
  },
  ...{ 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9, 십: 10, 몇: 3 },
}
const EN_COUNT =
  '\\d{1,2}|a\\s+couple(?:\\s+of)?|couple(?:\\s+of)?|a\\s+few|few|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve'
const KO_COUNT =
  '\\d{1,2}|한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열|일|이|삼|사|오|육|칠|팔|구|십|몇'
const countOf = (word: string): number =>
  /^\d/.test(word) ? Number(word) : (NUMBERS[word.toLowerCase().replace(/\s+/g, ' ')] ?? 0)

const TENS: Readonly<Record<string, number>> = {
  ...{ 스물: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80 },
  ...{ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80 },
}
const EN_MONTH = '(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)[a-z]*'
const EN_AGE = `[2-9]\\d|(?:${Object.keys(TENS)
  .filter((x) => /^[a-z]/.test(x))
  .join('|')})(?:[\\s-]+(?:one|two|three|four|five|six|seven|eight|nine))?`
const KO_AGE =
  '[1-9]\\d|(?:스물|서른|마흔|쉰|예순|일흔|여든)\\s*(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)?'
const ageOf = (text: string): number => {
  if (/^\d/.test(text)) return Number(text)
  const ten = Object.keys(TENS).find((x) => text.toLowerCase().startsWith(x)) ?? ''
  const one = text.slice(ten.length).replace(/^[\s-]+/, '')
  return TENS[ten] + (one ? countOf(one) : 0)
}

const YEAR4 = '(?:19|20|21)\\d{2}'
const KO_YEAR = `(?:(${YEAR4})\\s*년|(내후년|내년|올해|금년|다음\\s*해))`
const EN_YEAR = `(?:(?:of|in)\\s+)?(?:(${YEAR4})|(next|this|the|that)\\s+year)`
const yearSaid = (digits: string | undefined, word: string | undefined, now: number) =>
  digits
    ? Number(digits)
    : /내후년/.test(word ?? '')
      ? now + 2
      : /내년|다음|next/i.test(word ?? '')
        ? now + 1
        : /올해|금년|this/i.test(word ?? '')
          ? now
          : undefined

/** '35세 이전에', '서른 전에', 'by 35', 'before i turn 30' — 앞의 것은 그 나이가 되는 해를 뺀다. */
const KO_BEFORE_AGE = new RegExp(
  `(?<![\\d.년])(${KO_AGE})\\s*(?:살|세)?\\s*(?:이?\\s*되기\\s*)?(이?전(?:에|까지|엔|$)|안에|안으로|넘기\\s*전|까지)`
)
const EN_BEFORE_AGE = new RegExp(
  `\\b(before)\\s+(?:(?:i\\s+(?:turn|hit|reach|am|get\\s+to)|i['’]?m|turning|(?:the\\s+)?age(?:\\s+of)?)\\s+)?(${EN_AGE})(?!['’]?s\\b|\\s*(?:%|:|[ap]\\.?m\\b|percent|people|days?|weeks?|months?|years?(?!\\s+old)|${EN_MONTH}))\\b`,
  'i'
)
const EN_BY_AGE = new RegExp(
  `\\b(by)\\s+(?:the\\s+time\\s+i(?:\\s+(?:turn|hit|reach|am|get\\s+to)|['’]?m)\\s+|the\\s+age\\s+of\\s+|age\\s+)?(${EN_AGE})(?!['’]?s\\b|\\s*(?:%|:|[ap]\\.?m\\b|percent|people|days?|weeks?|months?|years?(?!\\s+old)|${EN_MONTH}|dollars|pounds|lbs|k\\b))\\b`,
  'i'
)
/** '2030년까지', 'before 2030', 'by the end of next year'. */
const KO_BY_YEAR = new RegExp(`${KO_YEAR}\\s*(까지|말까지|안에|안으로|이?전에|되기\\s*전에)`)
const EN_BY_YEAR = new RegExp(
  `\\b(by|before|until)\\s+(?:the\\s+)?(?:end\\s+of\\s+)?(?:(${YEAR4})|(next)\\s+year)\\b`,
  'i'
)
/** '3년 안에', '앞으로 5년', 'within 3 years', 'in the next few years'. */
const KO_IN_YEARS = new RegExp(
  `(?<![\\d가-힣])(?:(${KO_COUNT})\\s*년\\s*(?:안에|안으로|내에|내로|이내)|(?:앞으로|향후)\\s*([1-5]|일|이|삼|사|오|몇)\\s*년(?!\\s*(?:뒤|후|만|째)))`
)
const EN_IN_YEARS = new RegExp(
  `\\b(?:within\\s+(?:the\\s+next\\s+)?|(?:in|over|for|during)\\s+the\\s+(?:next|coming)\\s+|next\\s+)(${EN_COUNT})\\s+years?\\b`,
  'i'
)
const KO_IN_MONTHS = new RegExp(
  `(?<![\\d가-힣])(?:(?:(${KO_COUNT})\\s*(?:개월|달)|(반년))\\s*(?:안에|안으로|내에|내로|이내)|(?:앞으로|향후)\\s*(?:(${KO_COUNT})\\s*(?:개월|달)|(반년))(?!\\s*(?:뒤|후|만|째)))`
)
const EN_IN_MONTHS = new RegExp(
  `\\b(?:within\\s+(?:the\\s+next\\s+)?|(?:(?:in|over|for|during)\\s+)?(?:the\\s+)?(?:next|coming)\\s+)(?:(${EN_COUNT})\\s+months?|(half\\s+a\\s+year))\\b`,
  'i'
)
const KO_HALF = new RegExp(`(?:${KO_YEAR}\\s*)?([상하])반기`)
const EN_HALF = new RegExp(
  `\\b(first|1st|second|2nd|last|latter|back)\\s+half(?:\\s+${EN_YEAR})\\b`,
  'i'
)
const KO_QUARTER = new RegExp(`(?:${KO_YEAR}\\s*)?([1-4일이삼사])\\s*[\\/·]?\\s*(?:사\\s*)?분기`)
const EN_QUARTER = new RegExp(
  `\\b(?:q([1-4])|(first|1st|second|2nd|third|3rd|fourth|4th|last)\\s+quarter)(?:\\s+${EN_YEAR})?\\b`,
  'i'
)
/** '올해 안에', '연말까지', 'by the end of the year', 'before new year'. */
const YEAR_END =
  /(?:올해|금년)\s*(?:안에|안으로|내로|내에|말?까지|가기\s*전|지나기\s*전|남은(?!\s*(?:연차|휴가|돈|빚)))|연말\s*(?:까지|전|안에)|\brest\s+of\s+(?:the|this)\s+year\b|\b(?:by|before)\s+(?:the\s+)?(?:year\s*['’]?s?\s+end|end\s+of\s+(?:the|this)\s+year|(?:the|this)\s+year\s+(?:ends|is\s+(?:over|out))|new\s+years?\b)/i
/** 여러 해를 통째로 — '2030년대', 'the 2030s'. */
const DECADE = /(?<!\d)(20[2-9]0)(?:\s*년대|s\b)/i
/** 명절의 앞과 뒤 — '추석 전에', '설 지나고', 'after thanksgiving'. */
const BEFORE_DAY = /^\s*(?:이?전|까지|안에)/
const AFTER_DAY = /^\s*(?:연휴\s*)?(?:지나|이후|후|뒤|쇠고|끝나)/
const EN_BEFORE = /\b(?:by|before|until|till)\s+(?:the\s+)?$/i
const EN_AFTER = /\bafter\s+(?:the\s+)?$/i
const ON_DAY = /^\s*(?:에(?!서)|날(?!씨)|때|즈음|쯤)/
const EN_ON = /\b(?:on|at|over|for|this|around)\s+(?:the\s+)?$/i

/** 이보다 먼 때까지면 해를 세지 않는다 — 인생 전체를 묻는 말이다. */
const MOST_YEARS = 10
/** 이보다 가까운 명절은 지금의 일이다. */
const NEAR_DAYS = 45
/** 해를 말하지 않은 반기와 분기는 이만큼은 남아 있어야 한다. */
const DAYS_LEFT = 30
/** 명절이 지난 뒤로는 석 달을 본다. */
const DAYS_AFTER = 90
const pad = (n: number) => String(n).padStart(2, '0')
const dayAt = (year: number, month: number, day: number) => {
  const at = new Date(Date.UTC(year, month - 1, day))
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
}
/** 석 달이나 여섯 달 — 해를 말하지 않았으면 아직 안 끝난 가장 가까운 것. */
function part(year: number | undefined, first: number, length: number, today: string): DayRange {
  const of = (y: number) => ({
    from: dayAt(y, first, 1),
    through: dayAt(y, first + length, 0),
  })
  const now = Number(today.slice(0, 4))
  const span = of(year ?? now)
  return year === undefined && span.through < addDaysYmd(today, DAYS_LEFT) ? of(now + 1) : span
}

function spanOf(text: string, today: string, talked?: number): Limit | null {
  const [now, month, day] = today.split('-').map(Number)
  /** 반기와 분기의 해 — 말하지 않았으면 앞에서 물은 해다('2028년 어때요?' 뒤의 '하반기는요?'). */
  const yearOf = (digits?: string, word?: string) => yearSaid(digits, word, now) ?? talked
  const within = (span: DayRange, only: boolean): Limit | null =>
    span.through < today
      ? null
      : {
          years: [],
          span: { from: span.from > today ? span.from : today, through: span.through },
          ...(only ? { only } : {}),
        }
  const months = KO_IN_MONTHS.exec(text) ?? EN_IN_MONTHS.exec(text)
  if (months) {
    const [, n, half, m, other] = months
    const count = (n ?? m) ? countOf((n ?? m)!) : half || other ? 6 : 0
    // 열두 달을 통째로 물으면 다가올 한 해의 이야기다(askedYearView).
    if (count > 0 && count < 12)
      return within({ from: today, through: dayAt(now, month + count, day) }, true)
  }
  // '상반기가 나을까요 하반기가 나을까요' 는 그 해 전체를 견주는 말이다.
  const both = [KO_HALF, EN_HALF].some(
    (words) =>
      new Set([...text.matchAll(new RegExp(words, 'gi'))].map((m) => m[3] ?? m[1])).size > 1
  )
  if (both) {
    const [, digits, word] = KO_HALF.exec(text) ?? []
    const year = yearOf(digits, word) ?? Number(part(undefined, 7, 6, today).from.slice(0, 4))
    return { years: [year] }
  }
  const half = KO_HALF.exec(text)
  if (half) return within(part(yearOf(half[1], half[2]), half[3] === '상' ? 1 : 7, 6, today), true)
  const enHalf = EN_HALF.exec(text)
  if (enHalf)
    return within(
      part(yearOf(enHalf[2], enHalf[3]), /^(?:first|1st)/i.test(enHalf[1]) ? 1 : 7, 6, today),
      true
    )
  const quarter = KO_QUARTER.exec(text)
  if (quarter) {
    const n = countOf(quarter[3])
    return within(part(yearOf(quarter[1], quarter[2]), n * 3 - 2, 3, today), false)
  }
  const enQuarter = EN_QUARTER.exec(text)
  if (enQuarter) {
    const word = (enQuarter[1] ?? enQuarter[2]).toLowerCase()
    const n = /^[1-4]/.test(word) ? Number(word[0]) : ({ first: 1, second: 2, third: 3 }[word] ?? 4)
    return within(part(yearOf(enQuarter[3], enQuarter[4]), n * 3 - 2, 3, today), false)
  }
  if (YEAR_END.test(text)) return within({ from: today, through: `${now}-12-31` }, true)
  for (const x of namedHolidays(text)) {
    const [before, after] = [text.slice(0, x.at), text.slice(x.end)]
    const until = BEFORE_DAY.test(after) || EN_BEFORE.test(before)
    const since = AFTER_DAY.test(after) || EN_AFTER.test(before)
    const on = ON_DAY.test(after) || EN_ON.test(before)
    if (!until && !since && !on) continue
    const date = [now, now + 1].map((y) => x.day(y)).find((d) => d && d >= today)
    if (!date) continue
    if (!until && !since) {
      if (date <= addDaysYmd(today, NEAR_DAYS)) return { years: [], near: true }
      const [y, m] = date.split('-').map(Number)
      return within({ from: dayAt(y, m, 1), through: dayAt(y, m + 1, 0) }, false)
    }
    return until
      ? within({ from: today, through: addDaysYmd(date, -1) }, true)
      : within({ from: addDaysYmd(date, 1), through: addDaysYmd(date, DAYS_AFTER) }, false)
  }
  return null
}

/** 질문이 말한 끝 — 없으면 null. year 는 앞에서 물은 해. */
export function askedLimit(
  raw: string,
  { today, birthYear, year }: { today: string; birthYear: number; year?: number }
): Limit | null {
  const now = Number(today.slice(0, 4))
  const text = timeWords(raw, now)
  /** 올해부터 그해까지. */
  const through = (end: number): Limit =>
    end < now
      ? { years: [], past: true }
      : end - now > MOST_YEARS
        ? { years: [], far: true }
        : { years: Array.from({ length: end - now + 1 }, (_, i) => now + i) }
  /** 그 나이 앞까지 — 그 나이가 되는 해는 빼되, 올해나 내년이면 넣는다: 그해의 생일 앞도 있다. */
  const throughAge = (age: number, before: boolean): Limit => {
    const turns = birthYear + age
    return through(before && turns - 1 > now ? turns - 1 : turns)
  }
  const age = KO_BEFORE_AGE.exec(text)
  if (age) return throughAge(ageOf(age[1]), /전/.test(age[2]))
  const enAge = EN_BEFORE_AGE.exec(text) ?? EN_BY_AGE.exec(text)
  if (enAge) return throughAge(ageOf(enAge[2]), /^before/i.test(enAge[1]))
  const years = KO_IN_YEARS.exec(text) ?? EN_IN_YEARS.exec(text)
  if (years) return through(now + countOf(years[1] ?? years[2]))
  const decade = DECADE.exec(text)
  if (decade) return { years: Array.from({ length: 10 }, (_, i) => Number(decade[1]) + i) }
  const span = spanOf(text, today, year)
  if (span) return span
  const byYear = KO_BY_YEAR.exec(text)
  if (byYear) return through(yearSaid(byYear[1], byYear[2], now)! - Number(/전/.test(byYear[3])))
  const enYear = EN_BY_YEAR.exec(text)
  if (enYear)
    return through(
      yearSaid(enYear[2], enYear[3], now)! -
        Number(/^before/i.test(enYear[1]) && !/end\s+of/i.test(enYear[0]))
    )
  return null
}
/** 끝을 말하는 글을 지운 나머지 — '여섯 달 안에는요?' 가 때만 묻는 말인지 볼 때. */
export const withoutLimit = (text: string): string =>
  [
    KO_BEFORE_AGE,
    EN_BEFORE_AGE,
    EN_BY_AGE,
    KO_IN_YEARS,
    EN_IN_YEARS,
    KO_IN_MONTHS,
    EN_IN_MONTHS,
    KO_HALF,
    EN_HALF,
    KO_QUARTER,
    EN_QUARTER,
    YEAR_END,
    DECADE,
    KO_BY_YEAR,
    EN_BY_YEAR,
  ].reduce((rest, words) => rest.replace(words, ' '), text)
