/**
 * Writes the lines of the sheet in one language. Every date goes into a line as a mark and becomes words at
 * the very end, so the list of days next to the text holds exactly the days that stand in it.
 */
import type { Bi, Span } from '../../types'
import { dayOf, monthOf, weekdayOf } from '../../facts/dates'
import { monthWord } from '../../words'
import type { AiLang } from '../types'

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토']
const MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

/**
 * A mark: the date, `w` when its weekday is wanted, `f` and `t` for the first and the last day of a stretch.
 * No text of the sheet holds these brackets.
 */
const MARK = /⟦(\d{4}-\d{2}-\d{2})([wft]?)⟧/g

export interface Pen {
  lang: AiLang
  year: number
  /** This language of a pair. */
  t: (x: Bi) => string
  /** The two languages side by side, for a line put together out of parts. */
  l: (en: string, ko: string) => string
  /** Tue, Feb 9 */
  day: (iso: string) => string
  /** Feb 9; outside the year of the report with its year. */
  short: (iso: string) => string
  /** Feb 9 to Mar 1, cut at both ends of the year. */
  range: (s: Span) => string
  /** about March 2031 */
  about: (iso: string) => string
}

export function penOf(lang: AiLang, year: number): Pen {
  const ko = lang === 'ko'
  const l = (en: string, korean: string) => (ko ? korean : en)
  const short = (iso: string) => `⟦${iso}⟧`
  return {
    lang,
    year,
    t: (x) => x[lang],
    l,
    day: (iso) => `⟦${iso}w⟧`,
    short,
    range: (s) => {
      const from = s.from < `${year}-01-01` ? `${year}-01-01` : s.from
      const to = s.to > `${year}-12-31` ? `${year}-12-31` : s.to
      if (from === to) return short(from)
      return l(`⟦${from}f⟧ to ⟦${to}t⟧`, `⟦${from}f⟧~⟦${to}t⟧`)
    },
    about: (iso) =>
      l(
        `about ${monthWord(monthOf(iso)).en} ${iso.slice(0, 4)}`,
        `${iso.slice(0, 4)}년 ${monthOf(iso)}월쯤`
      ),
  }
}

/** "a", "b" and "c" with the joining word of the language, empty parts left out. */
export const row = (
  parts: ReadonlyArray<string | false | null | undefined>,
  between = '; '
): string => parts.filter(Boolean).join(between)

/** "work", "work and family", "work, family and you yourself". */
export const listOf = (words: readonly string[], { l }: Pen): string =>
  words.length < 3
    ? words.join(l(' and ', ', '))
    : `${words.slice(0, -1).join(', ')}${l(' and ', ', ')}${words.at(-1)}`

/** "an Ox day", "a Goat day". */
export const withArticle = (word: string): string => (/^[AEIOU]/i.test(word) ? 'an ' : 'a ') + word

const written = (iso: string, weekday: boolean, { lang, year }: Pen): string => {
  const [y, m, d] = [iso.slice(0, 4), monthOf(iso), dayOf(iso)]
  const far = y !== String(year)
  if (lang === 'ko')
    return `${far ? `${y}년 ` : ''}${m}월 ${d}일${weekday ? `(${WEEKDAY_KO[weekdayOf(iso)]})` : ''}`
  return `${weekday ? `${WEEKDAY[weekdayOf(iso)]}, ` : ''}${MONTH[m - 1]} ${d}${far ? `, ${y}` : ''}`
}

export interface Written {
  text: string
  days: string[]
  past: string[]
  starts: string[]
  ends: string[]
}

/** The lines as one text, with the days in it. */
export function finish(lines: readonly string[], pen: Pen): Written {
  const seen = new Set<string>()
  const edge = { f: new Set<string>(), t: new Set<string>() }
  const text = lines
    .join('\n')
    .replace(MARK, (_, iso: string, kind: string) => {
      seen.add(iso)
      if (kind === 'f' || kind === 't') edge[kind].add(iso)
      return written(iso, kind === 'w', pen)
    })
    // Sentences out of tables end with a full stop of their own.
    .replace(/\.(?:\s*\.)+/g, '.')
    .replace(/\.;/g, ';')
    .replace(/ {2,}/g, ' ')
    // A sentence put together out of parts can start with a word of the middle.
    .replace(
      /(^- |\. )([a-z])/gm,
      (_, before: string, letter: string) => before + letter.toUpperCase()
    )
    .trim()
  const inYear = (d: string) => d.startsWith(`${pen.year}-`)
  const all = [...seen].sort()
  return {
    text: `${text}\n`,
    days: all.filter(inYear),
    past: all.filter((d) => !inYear(d)),
    starts: [...edge.f].sort(),
    ends: [...edge.t].sort(),
  }
}

/** A headed part of the sheet: one fact in each line, empty ones left out. */
export const section = (
  title: string,
  lines: ReadonlyArray<string | null | undefined>
): string[] => [
  '',
  `## ${title}`,
  ...lines.flatMap((x) => (x ? [`- ${/[.!?]$/.test(x) ? x : `${x}.`}`] : [])),
]
