/**
 * The text of the AI held against its sheet. Strict about facts: a day that the sheet does not name, a
 * weekday that does not fit, heavy weeks left out. Tolerant about how people write them: "until July 25",
 * "the weekend of the 17th", "the day before Thanksgiving".
 *
 * What happens with the faults is decided here once, by `months`:
 *   no fault            the text is stored
 *   any fault           one second try, if there is time (writeYearly)
 *   then `months`       faults only in the rows of a few months: those rows come from the table report
 *   and `months` empty  the table report
 *
 * It cannot tell whether a reason is right, or whether a tone promises too much.
 */
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { addDays, inside, weekdayOf } from '../facts/dates'
import type { Span } from '../types'
import { ANIMAL, dateWords, listBi } from '../words'
import { readDays, type NamedDay } from './dates'
import { isKnownDay } from './knownDays'
import { formOf, readDraft, type Draft } from './parse'
import { findWrongFacts } from './reader'
import { repeatsOf } from './repeats'
import { sentencesOf, type Sentences } from './sentences'
import type { AiLang, CheckAnswer, CheckResult, FactSheet, Fault, FaultCode } from './types'
import { findWords } from './words'

/** Words in English, characters in Korean: what the instruction asks for, with ten percent of room. */
const LENGTH: Readonly<Record<AiLang, { least: number; most: number }>> = {
  en: { least: 1350, most: 2200 },
  ko: { least: 3800, most: 5900 },
}
/** With more rows than this from the table report, the text around them is no whole any more. */
const MOST_TABLE_MONTHS = 4

// ── the lines ──────────────────────────────────────────────────────

type Place = 'headline' | 'opening' | 'list' | 'part' | 'month'

interface Line {
  text: string
  place: Place
  /** The heading of its part. */
  heading: string
  /** Only in the row of a month. */
  month: number | null
  isHeading: boolean
}

function linesOf({ titles, opening, sections, monthsAt, lead, rows }: Draft): Line[] {
  const line = (place: Place, text: string, more: Partial<Line> = {}): Line => ({
    text,
    place,
    heading: '',
    month: null,
    isHeading: false,
    ...more,
  })
  return [
    ...titles.map((text) => line('headline', text, { isHeading: true })),
    ...opening.map((text) => line('opening', text)),
    ...sections.flatMap(({ heading, lines }, i) => {
      const place = i === 0 && monthsAt !== 0 ? 'list' : 'part'
      return [
        line(place, heading, { heading, isHeading: true }),
        ...(i === monthsAt ? lead : lines.map(({ text }) => text)).map((text) =>
          line(place, text, { heading })
        ),
        ...(i === monthsAt ? rows.map(({ month, text }) => line('month', text, { month })) : []),
      ]
    }),
  ]
}

const PLACE: Readonly<Record<AiLang, (line: Line) => string>> = {
  en: ({ place, heading }) =>
    ({
      headline: 'In the headline, ',
      opening: 'In the opening, ',
      list: 'In the list of dates on top, ',
      part: `In "${heading}", `,
      month: '',
    })[place],
  ko: ({ place, heading }) =>
    ({
      headline: '제목, ',
      opening: '첫 문장들, ',
      list: '맨 위 날짜 목록, ',
      part: `"${heading}" 부분, `,
      month: '',
    })[place],
}

/** The words with a little of what stands around them, so that the place can be found again. */
function quote(text: string, at: number, end: number): string {
  const [from, to] = [Math.max(0, at - 30), Math.min(text.length, end + 30)]
  const cut = text.slice(from, to)
  const start = from && cut.includes(' ') ? cut.indexOf(' ') + 1 : 0
  const stop =
    to < text.length && cut.lastIndexOf(' ') > end - from ? cut.lastIndexOf(' ') : to - from
  return `"${from ? '… ' : ''}${cut.slice(Math.min(start, at - from), stop)}${to < text.length ? ' …' : ''}"`
}

// ── one day ────────────────────────────────────────────────────────

const pad = (n: number): string => String(n).padStart(2, '0')
const isDate = (date: string): boolean => {
  const time = Date.parse(`${date}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date)
}

/** A sentence that looks back to the year before or ahead to the year after. */
const OTHER_YEAR: Readonly<Record<AiLang, RegExp>> = {
  en: /\b(?:began|begun|started|passed|opened|came|stood|stands?|was|were|had|happened|touched|ago|since|last (?:year|fall|autumn|summer|winter|spring|november|december|october)|next (?:year|winter|spring|january|february)|back (?:in|to|on)|(?:late|early) (?:november|december|october)|2026|2028)\b/i,
  ko: /2026|2028|작년|지난|내년|다음 해|이듬해|[했였었았]/,
}

/** How well a day fits: 3 in every way, 2 with another weekday, 1 not in the facts, 0 not in a calendar. */
type Fit = 0 | 1 | 2 | 3

interface Judged {
  date: string
  fit: Fit
}

function judge(
  year: string,
  sheet: FactSheet,
  days: ReadonlySet<string>
): (day: NamedDay, month: number, s: Sentences) => Judged {
  const past = new Set(sheet.past)
  const starts = new Set([...sheet.starts, ...sheet.good])
  const ends = new Set([...sheet.ends, ...sheet.good])
  const otherYears = [-1, 1].map((n) => Number(year) + n)
  const someDay = (from: string, to: string): boolean => {
    for (let d = from; d <= to; d = addDays(d, 1)) if (days.has(d)) return true
    return sheet.hard.some((week) => week.from <= to && week.to >= from)
  }
  /** "Until the 25th" for a stretch that ends on the 24th, "after the 13th" for one that starts on the 14th. */
  const atEdge = (date: string): boolean =>
    ends.has(addDays(date, -1)) || starts.has(addDays(date, 1))
  /** The words around a day can mean a little more than the day. */
  const near = ({ slack }: NamedDay, date: string): boolean => {
    const weekday = weekdayOf(date)
    if (slack === 'none') return false
    if (slack === 'dayBefore') return days.has(addDays(date, -1))
    if (slack === 'dayAfter') return days.has(addDays(date, 1))
    if (slack === 'near') return someDay(addDays(date, -1), addDays(date, 1))
    if (slack === 'week' && weekday <= 1 && someDay(date, addDays(date, 6))) return true
    if (slack === 'week' && weekday % 6 === 0 && someDay(addDays(date, -6), date)) return true
    if (slack === 'weekend' && (weekday <= 1 || weekday >= 5)) {
      const friday = addDays(date, weekday <= 1 ? -2 - weekday : 5 - weekday)
      if (someDay(friday, addDays(friday, 3))) return true
    }
    return atEdge(date)
  }
  return (day, month, sentences) => {
    const md = `${pad(month)}-${pad(day.day)}`
    const date = `${day.year ?? year}-${md}`
    if (!isDate(date)) return { date, fit: 0 }
    const rightDay = (d: string): boolean => day.weekday === null || weekdayOf(d) === day.weekday
    if (day.year !== null && String(day.year) !== year)
      return { date, fit: !past.has(date) ? 1 : rightDay(date) ? 3 : 2 }
    const [before, after] = sentences.around(day.at, day.end)
    const fits =
      days.has(date) || near(day, date) || isKnownDay(date, before + day.words + after, sheet.lang)
    if (fits && rightDay(date)) return { date, fit: 3 }
    const known = otherYears.map((y) => `${y}-${md}`).find((d) => past.has(d) && rightDay(d))
    if (known && OTHER_YEAR[sheet.lang].test(sentences.withPrevious(day.at, day.end)))
      return { date: known, fit: 3 }
    return { date, fit: fits ? 2 : 1 }
  }
}

// ── what the faults say ────────────────────────────────────────────

/** In the order of the twelve letters, the Rat first. */
const ANIMALS = Object.values(ANIMAL)
const animalOf = (date: string, lang: AiLang): string => {
  const [y, m, d] = date.split('-').map(Number)
  return ANIMALS[computeDayPillarIndices(y, m, d).branchIndex][lang]
}
const inWords = (date: string, lang: AiLang): string => dateWords.plain(date)[lang]

const SAY = {
  date: {
    en: (d: string) => `the facts do not name ${d}.`,
    ko: (d: string) => `${d}은 계산한 사실에 없는 날짜예요.`,
  },
  noDate: {
    en: (d: string) => `no calendar has ${d}.`,
    ko: (d: string) => `${d}은 달력에 없는 날짜예요.`,
  },
  weekday: {
    en: (d: string, weekday: string) => `${d} is a ${weekday}.`,
    ko: (d: string, weekday: string) => `${d}은 ${weekday}이에요.`,
  },
  animal: {
    en: (d: string, animal: string) => `${d} is not that day. Its animal is the ${animal}.`,
    ko: (d: string, animal: string) => `${d}은 그 날이 아니에요. 이날의 동물은 ${animal}예요.`,
  },
  goodDay: {
    en: (d: string, good: string) => `${d} is none of the good days. They are ${good}.`,
    ko: (d: string, good: string) => `${d}은 고른 좋은 날이 아니에요. 고른 날: ${good}.`,
  },
  main: {
    en: (d: string) => `the best day for love is ${d}.`,
    ko: (d: string) => `사랑에 가장 좋은 날은 ${d}이에요.`,
  },
  hardWeek: {
    en: (span: string) =>
      `The hard weeks from ${span} are missing, or not named with their first day.`,
    ko: (span: string) => `힘든 때 ${span}이 빠졌거나, 첫날 날짜가 없어요.`,
  },
  lightWeek: {
    en: (span: string) => `${span} are hard weeks, not light ones.`,
    ko: (span: string) => `${span}은 힘든 때예요. 편한 때가 아니에요.`,
  },
  askDay: {
    en: (d: string, good: string) => `${d} is no day to ask at work. The days for it: ${good}.`,
    ko: (d: string, good: string) => `${d}은 일에서 부탁하는 날이 아니에요. 그런 날: ${good}.`,
  },
  word: { en: () => 'these words may not be used.', ko: () => '쓰지 않는 말이에요.' },
  claim: {
    en: () => 'no fact can know this. Do not predict or promise it.',
    ko: () => '어떤 사실로도 알 수 없는 일이에요. 예언하거나 약속하지 마세요.',
  },
  acts: {
    en: () => 'a planet or the sky does nothing to people. Say what the time is good for.',
    ko: () => '행성이나 하늘은 사람에게 무엇을 해 주지 않아요. 무엇에 좋은 때인지 말하세요.',
  },
  needsTime: {
    en: () => 'this needs a birth time and a birth place, and one of them is missing.',
    ko: () => '태어난 시간과 도시가 다 있어야 읽을 수 있는데, 하나가 없어요.',
  },
  repeat: {
    en: (other: string) => `this stands in the text twice, the other time as ${other}.`,
    ko: (other: string) => `같은 말이 글에 두 번 있어요. 다른 곳: ${other}.`,
  },
  length: {
    en: (n: number) => `The text has ${n} words. It needs 1,500 to 2,000.`,
    ko: (n: number) => `글이 ${n}자예요. 4,200~5,500자여야 해요.`,
  },
} as const

// ── the check ──────────────────────────────────────────────────────

const GOOD_DAY: Readonly<Record<AiLang, RegExp>> = {
  en: /\b(?:best|good|strong|strongest|great|perfect|ideal) (?:[a-z]+ ){0,2}day\b/i,
  ko: /좋은 날/,
}
const NOT_GOOD: Readonly<Record<AiLang, RegExp>> = {
  en: /\b(?:not|no|never|isn['’]t)\b/i,
  ko: /좋은 날[이은]? ?아니/,
}
const BEST_FOR_LOVE: Readonly<Record<AiLang, readonly RegExp[]>> = {
  en: [
    /(?<!\b(?:next|second|third|other)[ -])\bbest (?:[a-z]+ )?day\b/i,
    /\b(?:love|romance|couple|dating|the two of you|you two|to meet)\b/i,
  ],
  ko: [/가장 좋은 날/, /사랑|연애|둘|만나|짝/],
}
const ANIMAL_DAY: Readonly<Record<AiLang, RegExp>> = {
  en: new RegExp(`\\b(?:an?|the) (${ANIMALS.map(({ en }) => en).join('|')}) day\\b`, 'g'),
  ko: new RegExp(`(?<![가-힣])(${ANIMALS.map(({ ko }) => ko).join('|')})의 날`, 'g'),
}
/** "The best day for the papers is ...", in any place of the text. */
const BEST_DAY: Readonly<Record<AiLang, RegExp>> = {
  en: /(?<!\b(?:next|second|third|other)[ -])\bbest day\b/i,
  ko: /가장 좋은 날/,
}
const ASK_AT_WORK: Readonly<Record<AiLang, RegExp>> = {
  en: /\bask(?:ing)? (?:at work|(?:your )?(?:boss|manager)\b|for (?:the|a|your|more|that) ?(?:[a-z]+ ){0,2}(?:raise|role|promotion|pay|salary|title)\b)/i,
  ko: /(?:월급|연봉|급여|승진|직책)[^.!?]{0,20}(?:말하|말해|말을 꺼|부탁|요청|꺼내|달라고)|(?:상사|팀장|회사)(?:에게|한테|에)[^.!?]{0,15}(?:부탁하|부탁해|요청|말하|말해)/,
}
const LIGHT_WEEKS: Readonly<Record<AiLang, RegExp>> = {
  en: /\b(?:lightest|easiest|quietest|calmest|best) (?:[a-z]+ ){0,2}(?:weeks?|days|stretch|time|part)\b|\b(?:is|are) (?:an? )?(?:very )?(?:light|easy|quiet|calm) (?:weeks?|days|stretch|time)\b/i,
  ko: /가장 (?:편한|편안한|가벼운|좋은|쉬운|조용한|여유로운) (?:때|시기|주(?![가-힣])|주간|날들)|(?:편한|편안한|가벼운|여유로운) (?:때|시기|주|주간)(?:예요|이에요|입니다)/,
}
/** "The first week of the year is tight" names hard weeks that start on January 1. */
const YEAR_START: Readonly<Record<AiLang, { when: RegExp; january: RegExp; hard: RegExp }>> = {
  en: {
    when: /\b(?:first|opening) (?:(?:few|two|three|full) )?(?:days|weeks?) (?:of|in) (?:the (?:new )?year|January|20\d\d)\b|\b(?:start|beginning) of (?:the (?:new )?year|January)\b/i,
    january: /\bfirst (?:(?:few|two|three|full) )?(?:days|weeks?)\b/i,
    hard: /\b(?:hard(?:er|est)?|tight(?:er|est)?|rough|heavy|heaviest|tough|demanding|difficult|tense|pressure|strain)\b/i,
  },
  ko: {
    when: /(?:새해|1월|올해|한 해)(?:의)? ?(?:첫 ?(?:주|며칠|한 주)|초(?![가-힣])|초(?:에|부터|는|순))/,
    january: /첫 ?(?:주|며칠|한 주)/,
    hard: /빡빡|힘[든들]|무거|무겁|버거|버겁|고비|부담|압박/,
  },
}
/** "Not on", "wait until", "once they are over": the sentence is about another day. */
const NOT_THEN: Readonly<Record<AiLang, RegExp>> = {
  en: /\b(?:not|no|never|[a-z]+n['’]t|before|after|until|till|wait|once|instead|than|later|earlier)\b/i,
  ko: /아니|않|말고|마세요|말아|전에|뒤|후|지나|끝나|까지|보다|피하|미루/,
}
/** The day of birth is no day of the year. The words before the animal, `|`, and the words after it. */
const BIRTH_DAY: Readonly<Record<AiLang, RegExp>> = {
  en: /\bborn (?:on|under) \||\bbirth ?day (?:is|as|was) \||\| (?:person|people|birth)\b/i,
  ko: /태어난 (?:날[은이]? )?\||\|에? ?태어/,
}

export const checkAnswer: CheckAnswer = (text, sheet): CheckResult => {
  const { lang } = sheet
  const year = (sheet.days[0] ?? sheet.hard[0]?.from ?? '2027').slice(0, 4)
  const draft = readDraft(text, lang)
  const { report, faults } = formOf(draft, lang)
  const days = new Set(sheet.days)
  const judged = judge(year, sheet, days)
  const goodDays = (dates: readonly string[]): string => listBi(dates.map(dateWords.plain))[lang]
  const work = sheet.extra.filter(({ kind }) => kind === 'work').map(({ date }) => date)
  const askDays = work.length ? work : sheet.good
  const lines = linesOf(draft)

  const seen = new Set<string>()
  const wrong = (code: FaultCode, line: Line | null, detail: string): void => {
    const month = line?.month ?? null
    const full = `${line ? PLACE[lang](line) : ''}${detail}`
    const key = `${code} ${month} ${full}`
    if (seen.has(key)) return
    seen.add(key)
    faults.push({ code, month, detail: full })
  }

  const { least, most } = LENGTH[lang]
  const length = lang === 'ko' ? text.trim().length : text.trim().split(/\s+/).length
  if (length < least || length > most) wrong('length', null, SAY.length[lang](length))

  /** Every day of the report year, with the rows that name it. Null: named outside the months. */
  const named = new Map<string, Set<number | null>>()
  /** The months of the lines before, for "on the 5th" in a paragraph of its own. */
  let monthsBefore: number[] = []
  /** The rows that tell of hard days at the start of the year without a date. */
  const yearStart = new Set<number | null>()

  for (const line of lines) {
    const { days: found, months } = readDays(line.text, lang)
    const sentences = sentencesOf(line.text)
    if (line.isHeading) monthsBefore = []
    const { when, january, hard } = YEAR_START[lang]
    if (
      sentences.texts.some(
        (x) => hard.test(x) && (when.test(x) || (line.month === 1 && january.test(x)))
      )
    )
      yearStart.add(line.month)
    const own = line.month === null ? [] : [line.month]
    /** The days of each sentence, for "a Rat day". */
    const bySentence = new Map<number, Set<string>>()

    let m = 0
    const before: number[] = []
    for (const day of found) {
      while (m < months.length && months[m].at <= day.at) before.unshift(months[m++].month)
      // Without a month: the row's own, the last one named, any other of the paragraph, the one before it.
      const close = [
        ...new Set([...before.slice(0, 12), ...months.slice(m, m + 12).map((x) => x.month)]),
      ]
      const candidates =
        day.month !== null
          ? [day.month]
          : [...own, ...(close.length ? close : own.length ? [] : monthsBefore)]
      const best = candidates
        .map((month) => judged(day, month, sentences))
        .reduce<Judged | null>((a, b) => (a && a.fit >= b.fit ? a : b), null)
      if (!best || (day.loose && best.fit < 3)) continue
      const { date, fit } = best
      if (date.startsWith(year) && fit > 0)
        named.set(date, (named.get(date) ?? new Set()).add(line.month))
      const n = sentences.at(day.at)
      bySentence.set(n, (bySentence.get(n) ?? new Set()).add(date))
      if (fit === 3) continue
      const q = `${quote(line.text, day.at, day.end)}: `
      const words = fit ? inWords(date, lang) : day.words
      if (fit === 2)
        wrong('weekday', line, q + SAY.weekday[lang](words, dateWords.weekday(date)[lang]))
      else wrong('date', line, q + SAY[fit ? 'date' : 'noDate'][lang](words))
    }
    if (months.length)
      monthsBefore = [...new Set(months.map(({ month }) => month).reverse())].slice(0, 12)

    const animals = new Map<number, RegExpMatchArray[]>()
    for (const match of line.text.matchAll(ANIMAL_DAY[lang])) {
      const words = sentences.around(match.index, match.index + match[0].length)
      if (BIRTH_DAY[lang].test(words.join('|'))) continue
      const n = sentences.at(match.index)
      animals.set(n, [...(animals.get(n) ?? []).slice(0, 1), match])
    }
    for (const [n, matches] of animals) {
      const dates = [...(bySentence.get(n) ?? [])]
      // One day and one animal in a sentence belong together. More of either, and nobody can tell.
      if (dates.length !== 1 || matches.length !== 1 || !dates[0].startsWith(year)) continue
      const animal = animalOf(dates[0], lang)
      if (animal === matches[0][1]) continue
      const { index, 0: words } = matches[0]
      const q = quote(line.text, index ?? 0, (index ?? 0) + words.length)
      wrong('animal', line, `${q}: ${SAY.animal[lang](inWords(dates[0], lang), animal)}`)
    }

    for (const [n, dates] of bySentence) {
      const sentence = sentences.texts[n]
      if (NOT_THEN[lang].test(sentence)) continue
      const q = `"${sentence.length > 160 ? `${sentence.slice(0, 160)} …` : sentence}": `
      const all = [...dates]
      const week = sheet.hard.find((w) => all.every((d) => inside(d, w)))
      if (week && LIGHT_WEEKS[lang].test(sentence))
        wrong('hardWeek', line, q + SAY.lightWeek[lang](dateWords.range(week)[lang]))
      if (all.length !== 1 || !all[0].startsWith(year)) continue
      const [date] = all
      const listed = line.place === 'list' && found.length === 1
      if (!listed && BEST_DAY[lang].test(sentence) && !sheet.good.includes(date))
        wrong('goodDay', line, q + SAY.goodDay[lang](inWords(date, lang), goodDays(sheet.good)))
      if (
        ASK_AT_WORK[lang].test(sentence) &&
        !askDays.includes(date) &&
        !sheet.asks.some((w) => inside(date, w))
      )
        wrong('goodDay', line, q + SAY.askDay[lang](inWords(date, lang), goodDays(askDays)))
    }

    for (const { code, why, at, words } of findWords(
      line.text,
      lang,
      sheet.timeKnown,
      sentences.around
    ))
      wrong(code, line, `${quote(line.text, at, at + words.length)}: ${SAY[why][lang]()}`)
    for (const { at, words, truth } of findWrongFacts(line.text, sheet, sentences.around))
      wrong('reader', line, `${quote(line.text, at, at + words.length)}: ${truth}`)

    if (line.place === 'list' && !line.isHeading && found.length === 1) {
      const [date] = [...(bySentence.get(sentences.at(found[0].at)) ?? [])]
      const q = `${quote(line.text, found[0].at, found[0].end)}: `
      if (!date || !GOOD_DAY[lang].test(line.text) || NOT_GOOD[lang].test(line.text)) continue
      if (!sheet.good.includes(date))
        wrong('goodDay', line, q + SAY.goodDay[lang](inWords(date, lang), goodDays(sheet.good)))
      else if (
        sheet.main &&
        date !== sheet.main &&
        BEST_FOR_LOVE[lang].every((re) => re.test(line.text))
      )
        wrong('goodDay', line, q + SAY.main[lang](inWords(sheet.main, lang)))
    }
  }

  // The list on top says shortly what the parts tell in full: a day of its own may stand in both.
  const told = lines.filter(({ isHeading, place }) => !isHeading && place !== 'list')
  for (const { first, second } of repeatsOf(told, lang)) {
    // The row of a month can be replaced, so the fault belongs to it wherever the other sentence is.
    const [at, other] =
      second.line.month === null && first.line.month !== null ? [first, second] : [second, first]
    wrong('repeat', at.line, `"${at.text}": ${SAY.repeat[lang](`"${other.text}"`)}`)
  }

  /** Not named at all, or only in the rows that are about to go. */
  const missing = (without: readonly number[]): Span[] =>
    sheet.hard.filter(({ from, to }) => {
      const stays = (rows: Iterable<number | null>): boolean =>
        [...rows].some((month) => month === null || !without.includes(month))
      const has = (date: string): boolean => stays(named.get(date) ?? [])
      // "After April 28" is the 29th too, unless the 28th has something of its own.
      const before = addDays(from, -1)
      if (has(from) || (has(before) && !days.has(before))) return false
      // "The first two weeks, until January 13", "the first week is tight": the year itself is the first day.
      return !(from.endsWith('-01-01') && (has(to) || stays(yearStart)))
    })
  for (const week of missing([]))
    wrong('hardWeek', null, SAY.hardWeek[lang](dateWords.range(week)[lang]))

  const rows = [...new Set(faults.map(({ month }) => month))]
  const months = rows.filter((month): month is number => month !== null).sort((a, b) => a - b)
  const onlyRows = !!report && months.length === rows.length && months.length <= MOST_TABLE_MONTHS
  const replaced = onlyRows && !missing(months).length ? months : []
  return {
    report,
    faults,
    months: replaced,
    named: [...named.keys()]
      .filter((date) =>
        [...(named.get(date) ?? [])].some((m) => m === null || !replaced.includes(m))
      )
      .sort(),
  }
}
