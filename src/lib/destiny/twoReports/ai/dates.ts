/**
 * The days a text names, in English and Korean: "Tuesday, July 13", "the 16th", "June 14 to 28",
 * "7월 7일~19일", "2일(토)". It reads and does not judge: what may stand there is the business of ./check.
 *
 * One pass over a line. Every look around a day is held to a few dozen characters, so a long line costs no
 * more than its length.
 */
import type { AiLang } from './types'

/** What the words around a day allow: "until July 25" for a stretch that ends on the 24th. */
export type Slack = 'none' | 'edge' | 'dayBefore' | 'dayAfter' | 'near' | 'week' | 'weekend'

export interface NamedDay {
  /** Where it stands in the line. */
  at: number
  end: number
  /** As written, with the weekday. */
  words: string
  /** Null: only "the 16th" or "16일". */
  month: number | null
  day: number
  /** Only where the text gives one. */
  year: number | null
  /** 0 is Sunday. Null: none beside it. */
  weekday: number | null
  slack: Slack
  /** Could as well be a number of days: "3일 뒤". Counts where it fits and is no fault where it does not. */
  loose: boolean
}

export interface DaysOfLine {
  days: NamedDay[]
  /** Every month the line names, with or without a day. */
  months: Array<{ at: number; month: number }>
}

const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?![a-z])'
const MONTH_START = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const monthNumber = (word: string): number => MONTH_START.indexOf(word.slice(0, 3)) + 1

const DAY_START = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')
const WEEKDAY_FULL = '(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day'
/** "Sun" alone is the Sun, unless a short month follows: "Sun, Jul 4". */
const WEEKDAY = `(?:${WEEKDAY_FULL}|(?:Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat|Sun(?=,? [A-Z][a-z]{2} ))\\.?)`
const WEEKDAYS_KO = '일월화수목금토'

/** A number before one of these counts something: "June 9, 12 people". */
const COUNTED =
  '(?![\\d%])(?!:\\d)(?!,\\d{3})(?![-–]\\d{3})(?!\\.\\d)(?! ?(?:AM|PM|am|pm|a\\.m|p\\.m)\\b)(?! (?:minutes?|hours?|days|weeks?|months?|years?|times|people|percent|items|words|dollars|friends|more|other)\\b)'
/** "the 7th house", "the 1st of these": no day of a month. */
const NO_ORDINAL =
  '(?![ -](?:birthday|house|part|year|decade|century|anniversary|time|half|quarter|week|weekend|month|grade|floor|person|letter|day|date|try|chance|pass|round|visit|place|reason|line|stretch|opening|meeting|sign|step|one)s?\\b)(?! of (?!the month|the same month))'
const TH = '(?:st|nd|rd|th)\\b'
const YEAR = '(?:,? (20\\d\\d)(?!\\d))?'
/** 1 to 31 in words. */
const ORDINALS = (() => {
  const low =
    'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(
      ' '
    )
  return [...low, ...low.slice(0, 9).map((word) => `twenty-${word}`), 'thirtieth', 'thirty-first']
})()
/** The longest first, so that "twenty-first" is no "twentieth". From the n-th on. */
const ordinalFrom = (n: number): string =>
  `(?:${ORDINALS.slice(n - 1)
    .reverse()
    .join('|')})\\b`

const EN = new RegExp(
  [
    '\\b(?<isoYear>20\\d\\d)-(?<isoMonth>\\d\\d)-(?<isoDay>\\d\\d)\\b',
    `(?:\\b(?<w1>${WEEKDAY}),? (?:the )?)?\\b(?<m1>${MONTH})\\.? (?:the )?(?<d1>\\d{1,2})(?:${TH})?${COUNTED}(?:,? (?<y1>20\\d\\d)(?!\\d))?`,
    // "the 30th of May", and the other order, "30 May".
    `(?:\\b(?<w2>${WEEKDAY}),? )?(?:\\bthe )?(?<![\\d:.])(?<d2>\\d{1,2})(?:${TH}(?: day)?(?: of)?)? (?<m2>${MONTH})(?:,? (?<y2>20\\d\\d)(?!\\d))?(?! \\d| (?:days|weeks|weekends|evenings|mornings|dates|rows)\\b)`,
    // In words. "The first of May's two talks" and "in March first" are no dates.
    `\\b[Tt]he (?<o1>${ordinalFrom(1)})(?: day)? of (?<m6>${MONTH})(?!['’]s)`,
    `\\b(?<m7>${MONTH}) (?:the )?(?<o2>${ordinalFrom(4)})${NO_ORDINAL}`,
    `\\b[Tt]he (?<o3>${ordinalFrom(13)})${NO_ORDINAL}`,
    `(?:\\b(?<w3>${WEEKDAY}),? )?(?:\\bthe )?(?<![\\d.,])(?<d3>\\d{1,2})${TH}${NO_ORDINAL}`,
    '(?<![\\d/])(?<m4>1[0-2]|0?[1-9])/(?<d4>3[01]|[12]\\d|0?[1-9])(?![\\d/])',
    `\\b(?<m5>${MONTH})`,
  ].join('|'),
  'g'
)
/** What can follow a day of the same month: " to 28", " and the 27th", ", 18 and 20". */
const EN_NEXT = new RegExp(
  `(?:(?<range> ?[–—-] ?|,? (?:to|through|until|till) )|(?<list>,? (?:and|or|&) )|(?<comma>, ))(?:(?<w>${WEEKDAY}),? )?(?:the )?(?<d>\\d{1,2})(?:(?<th>${TH})${NO_ORDINAL}|(?![a-z]))${COUNTED}${YEAR}`,
  'y'
)
/** ", a Tuesday", "(Tuesday)", " is a Tuesday": the weekday behind the day. */
const EN_WEEKDAY_AFTER = new RegExp(
  `(?:, an? | \\((?:an? )?|,? (?:is|falls|lands|comes) (?:on )?an? )(${WEEKDAY_FULL})\\b`,
  'y'
)
/** "Friday and Wednesday, January 1 and 6": the weekday beside the first day belongs to the second. */
const EN_WEEKDAYS_BEFORE = new RegExp(`\\b${WEEKDAY_FULL}(?:,|,? (?:and|or|to|through)) $`)
/** Halves and quarters are no dates. */
const FRACTIONS = new Set(['1/2', '1/3', '2/3', '1/4', '3/4', '1/5', '1/10', '9/10'])

const EN_BEFORE: ReadonlyArray<readonly [Slack, RegExp]> = [
  ['dayBefore', /\b(?:day|night|evening) before(?: the)? ?$/i],
  ['dayAfter', /\b(?:day|night|evening) after(?: the)? ?$/i],
  ['weekend', /\bweekend (?:of|around|after|before)(?: the)? ?$/i],
  ['week', /\bweeks? (?:of|around|after|before|from|starting|beginning|ending)(?: the)? ?$/i],
  [
    'near',
    /\b(?:around|about|near|roughly|approximately|close to|towards?|(?:days|nights|evenings) (?:after|before|following))(?: the)? ?$/i,
  ],
  [
    'edge',
    /\b(?:until|till|through|by|before|after|since|from|to|past|between|following|starting|beginning|ending|starts?|begins?|ends?)(?: on)?(?: the)?(?: (?:late|early)? ?(?:morning|afternoon|evening|night|day|end|start) of)?(?: the)? ?$/i,
  ],
]
/** Someone's thirtieth, not a day of the month. */
const OWNED = /\b(?:your|my|his|her|their|our|a|an|every|each) $/i
const RANGE_AFTER = /^ ?(?:[–—-]|to|through|until|till)(?: |\d)/
const LOOK = 48

// A count of days, not a day: "3일 동안", "2~3일 정도". With a month before it only the first few are.
const KO_LASTING = '(?! ?(?:동안|간(?![가-힣])|간[의은에]|내내|째|치|연속))'
const KO_COUNT = `${KO_LASTING}(?! ?(?:정도|마다|차(?![가-힣])|차에|만에|씩|이내|안에|넘게|가까이|걸))`
const KO_WEEKDAY = `(?: ?\\((?<wa>[${WEEKDAYS_KO}])(?:요일)?\\)| ?(?<wb>[${WEEKDAYS_KO}])요일)?`
/** The first numbers of "7~19일" and "3, 5, 8일" carry no "일" of their own. */
const koShared = (count: string): string =>
  `(?=(?: ?[~∼〜–-] ?\\d{1,2}|, ?\\d{1,2}){1,8}일${count})`
const MONTHS_KO = '일월 이월 삼월 사월 오월 유월 칠월 팔월 구월 시월 십일월 십이월'.split(' ')
const DIGITS_KO = '일이삼사오육칠팔구'
/** 1 to 31 out of 일 to 삼십일. */
const numberKo = (word: string): number => {
  const digit = (x: string): number => (x ? DIGITS_KO.indexOf(x) + 1 : 0)
  if (!word.includes('십')) return digit(word)
  const [tens, ones] = word.split('십')
  return (digit(tens) || 1) * 10 + digit(ones)
}
const KO = new RegExp(
  [
    '\\b(?<isoYear>20\\d\\d)-(?<isoMonth>\\d\\d)-(?<isoDay>\\d\\d)\\b',
    `(?:(?<y1>20\\d\\d)년 ?)?(?<!\\d)(?<m1>1[0-2]|0?[1-9])월 ?(?<d1>\\d{1,2})(?:일${KO_LASTING}${KO_WEEKDAY}|${koShared(KO_LASTING)})`,
    `(?<![\\d.:/])(?<d3>\\d{1,2})(?:일${KO_COUNT}${KO_WEEKDAY.replace('wa', 'wc').replace('wb', 'wd')}|${koShared(KO_COUNT)})`,
    '(?<![\\d/])(?<m4>1[0-2]|0?[1-9])/(?<d4>3[01]|[12]\\d|0?[1-9])(?![\\d/])',
    '(?<!\\d)(?<m5>1[0-2]|[1-9])월',
    // "오월 이십오일"
    `(?<![가-힣])(?<m6>${MONTHS_KO.join('|')}) ?(?<o1>삼십일?|이십[일이삼사오육칠팔구]?|십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구])일${KO_LASTING}`,
  ].join('|'),
  'g'
)
const KO_WEEKDAY_AFTER = new RegExp(`[은이] ([${WEEKDAYS_KO}])요일(?=이|인|이에요|입)`, 'y')
/** "금요일인 7월 2일". Not in "토요일과 일요일, 7월 3일과 4일". */
const KO_WEEKDAY_BEFORE = new RegExp(`(?<![과와나,·~∼〜–-] ?)([${WEEKDAYS_KO}])요일(?:인|,)? $`)
const KO_AFTER: ReadonlyArray<readonly [Slack, RegExp]> = [
  ['dayBefore', /^(?:의)? ?(?:전날|하루 전)/],
  ['dayAfter', /^(?:의)? ?(?:다음 ?날|하루 뒤)/],
  ['weekend', /^(?:이|가)? ?(?:있는 |낀 |든 |들어 있는 )?(?:그 )?주말/],
  ['week', /^(?:이|가)? ?(?:있는 |낀 |든 |들어 있는 )?(?:그 )?(?:주간|주(?=[에는가의, ]|$))/],
  ['near', /^ ?(?:무렵|쯤|즈음|경(?:에|이|부터|까지|[, .]|$)|께|전후|안팎|언저리|근처|앞뒤|정도)/],
  ['edge', /^ ?(?:까지|부터|이전|이후|전|지나|넘|뒤|후|에서|[~∼〜–-]|다음 ?날|에 (?:끝|시작))/],
]
const KO_BEFORE: ReadonlyArray<readonly [Slack, RegExp]> = [
  ['near', /(?:대략|거의) ?$/],
  ['edge', /(?:[~∼〜–-]|부터|에서) ?$/],
]
/** "일주일에 3일", "주 5일". */
const KO_COUNT_BEFORE =
  /(?:일주일에|한 달에|한 주에|(?<![가-힣])주|(?<![가-힣])단|(?<![가-힣])약|최소|적어도|꼬박|딱) ?$/
const KO_NO_DAY = /(?:음력|매달|매월) ?$/
const KO_EITHER = /^ ?(?:뒤|후|전(?!후)|이면)/

const slackOf = (
  table: ReadonlyArray<readonly [Slack, RegExp]>,
  words: string
): Slack | undefined => table.find(([, re]) => re.test(words))?.[0]

const weekdayEn = (word: string | undefined): number | null =>
  word ? DAY_START.indexOf(word.slice(0, 3)) : null
const weekdayKo = (letter: string | undefined): number | null =>
  letter ? WEEKDAYS_KO.indexOf(letter) : null

type Groups = Record<string, string | undefined>

const numberOfMonth = (word: string): number =>
  Number(word) || monthNumber(word) || MONTHS_KO.indexOf(word) + 1

function base(found: RegExpExecArray, g: Groups): NamedDay | null {
  const inWords = g.o1 ?? g.o2 ?? g.o3
  const day = inWords
    ? ORDINALS.indexOf(inWords) + 1 || numberKo(inWords)
    : Number(g.isoDay ?? g.d1 ?? g.d2 ?? g.d3 ?? g.d4)
  // "In March 40 people" is no date. A day that a month does not have is one, see ./check.
  if (!(day >= 1 && day <= 31)) return null
  const word = g.m1 ?? g.m2 ?? g.m6 ?? g.m7
  const year = g.isoYear ?? g.y1 ?? g.y2
  return {
    at: found.index,
    end: found.index + found[0].length,
    words: found[0],
    month: Number(g.isoMonth ?? g.m4) || (word ? numberOfMonth(word) : null),
    day,
    year: year ? Number(year) : null,
    weekday: null,
    slack: 'none',
    loose: false,
  }
}

function readEnglish(line: string): DaysOfLine {
  const out: DaysOfLine = { days: [], months: [] }
  EN.lastIndex = 0
  for (let found = EN.exec(line); found; found = EN.exec(line)) {
    const g = found.groups as Groups
    const word = g.m1 ?? g.m2 ?? g.m5 ?? g.m6 ?? g.m7
    if (word) out.months.push({ at: found.index, month: monthNumber(word) })
    if (g.m5 || (g.m4 && FRACTIONS.has(found[0]))) continue
    const day = base(found, g)
    if (!day) continue
    const before = line.slice(Math.max(0, day.at - LOOK), day.at)
    if (g.d3 && !g.w3 && OWNED.test(before)) continue
    if (!EN_WEEKDAYS_BEFORE.test(before)) day.weekday = weekdayEn(g.w1 ?? g.w2 ?? g.w3)
    EN_WEEKDAY_AFTER.lastIndex = day.end
    if (day.weekday === null) day.weekday = weekdayEn(EN_WEEKDAY_AFTER.exec(line)?.[1])
    const own = slackOf(EN_BEFORE, before)
    const after = line.slice(day.end, day.end + LOOK)
    day.slack =
      own ?? (/^ weekend\b/.test(after) ? 'weekend' : RANGE_AFTER.test(after) ? 'edge' : 'none')
    out.days.push(day)

    // "June 14 to 28", "May 26, 27 and 28": the month stands only once.
    let last = day
    for (;;) {
      EN_NEXT.lastIndex = last.end
      const next = EN_NEXT.exec(line)
      const n = next?.groups as Groups | undefined
      if (!next || !n) break
      const end = last.end + next[0].length
      // ", 12" is a day only if the list goes on or ends there.
      if (n.comma && !n.th && !/^(?:$|[,.;:)!?]| (?:and|or|to) )/.test(line.slice(end, end + 5)))
        break
      const number = Number(n.d)
      if (number < 1 || number > 31) break
      const at = last.end + (n.range ?? n.list ?? n.comma ?? '').length
      last = {
        ...day,
        at,
        end,
        words: line.slice(at, end),
        day: number,
        weekday: weekdayEn(n.w),
        slack: n.range ? 'edge' : day.slack,
      }
      out.days.push(last)
    }
    EN.lastIndex = Math.max(EN.lastIndex, last.end)
  }
  return out
}

function readKorean(line: string): DaysOfLine {
  const out: DaysOfLine = { days: [], months: [] }
  KO.lastIndex = 0
  for (let found = KO.exec(line); found; found = KO.exec(line)) {
    const g = found.groups as Groups
    const word = g.m1 ?? g.m5 ?? g.m6
    const before = line.slice(Math.max(0, found.index - LOOK), found.index)
    if (KO_NO_DAY.test(before)) continue
    if (word) out.months.push({ at: found.index, month: numberOfMonth(word) })
    if (g.m5 || (g.m4 && FRACTIONS.has(found[0]))) continue
    const day = base(found, g)
    if (!day || (g.d3 && KO_COUNT_BEFORE.test(before))) continue
    day.weekday = weekdayKo(g.wa ?? g.wb ?? g.wc ?? g.wd)
    KO_WEEKDAY_AFTER.lastIndex = day.end
    if (day.weekday === null) day.weekday = weekdayKo(KO_WEEKDAY_AFTER.exec(line)?.[1])
    if (day.weekday === null && g.m1) day.weekday = weekdayKo(KO_WEEKDAY_BEFORE.exec(before)?.[1])
    const after = line.slice(day.end, day.end + LOOK)
    day.slack = slackOf(KO_AFTER, after) ?? slackOf(KO_BEFORE, before) ?? 'none'
    day.loose = !!g.d3 && KO_EITHER.test(after)
    out.days.push(day)
  }
  return out
}

/** Every day one line names, in the order of the line. */
export const readDays = (line: string, lang: AiLang): DaysOfLine =>
  lang === 'ko' ? readKorean(line) : readEnglish(line)

// ── for the form ───────────────────────────────────────────────────

/** Somewhere in it is a day. */
export const DAY_IN_TEXT: Readonly<Record<AiLang, RegExp>> = {
  en: new RegExp(`\\b${MONTH}\\.? \\d{1,2}(?!\\d)|\\b\\d{1,2}${TH}`),
  ko: /\d{1,2}월 ?\d{1,2}(?:일| ?[~∼〜–-])/,
}

const ROW: Readonly<Record<AiLang, RegExp>> = {
  en: new RegExp(`^(${MONTH})\\.?(?: 20\\d\\d)?(?:$| ?[:.—–-] ?(?!\\d|${MONTH}))`),
  ko: /^(?:20\d\d년 ?)?(1[0-2]|[1-9])월(?:$| ?[:.—–-] ?(?!\d))/,
}

/** "**January** The door", "**1월:** ...", "### January", "January: ...". Not "**January 28:** the talk". */
export function monthRowOf(
  text: string,
  bold: string | null,
  lang: AiLang
): { month: number; text: string } | null {
  const found = ROW[lang].exec(bold ?? text)
  if (!found || !text.startsWith(found[0].trim())) return null
  return {
    month: lang === 'ko' ? Number(found[1]) : monthNumber(found[1]),
    text: text.slice(found[0].trim().length).replace(/^[\s:：.,—–-]+/, ''),
  }
}
