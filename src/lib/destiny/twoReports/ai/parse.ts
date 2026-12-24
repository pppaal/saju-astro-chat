/**
 * The plain text of the AI as an AiReport. The page prints only what comes out of here, and the check reads
 * only what comes out of here: a line that is shown is a line that was read.
 *
 * The headings are free. The months are the section that holds rows with the names of months, whatever it is
 * called; the first section is the list of dates; what follows the months is the end.
 */
import { DAY_IN_TEXT, monthRowOf } from './dates'
import type { AiLang, AiOverviewLine, AiPart, AiReport, Fault, ParseAnswer } from './types'

const MOST_LINES = 6
const PARTS = { least: 5, most: 14 } as const
/** Fewer rows than this, and no section is the one with the months. */
const LEAST_ROWS = 6
/** "April 25 to May 9", "Thursday, January 28". Anything longer is a sentence. */
const LONGEST_WHEN = 45

// ── reading ────────────────────────────────────────────────────────

/** One line without its marks. */
interface Line {
  text: string
  /** What stood in bold at its start, or null. */
  bold: string | null
}

interface Section {
  heading: string
  lines: Line[]
}

interface Row {
  month: number
  text: string
}

export interface Draft {
  titles: string[]
  opening: string[]
  sections: Section[]
  /** Index of the section with the months, or -1. */
  monthsAt: number
  lead: string[]
  /** As written: a month can be missing here, or stand twice. */
  rows: Row[]
}

const plain = (line: string): string =>
  line
    .replace(/\*|`|(?<![\p{L}\p{N}])_+(?=\S)|(?<=\S)_+(?![\p{L}\p{N}])/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim()

/** Bullets, quotation marks of a list, small headings, and the number before a bold date. */
const MARK = /^(?:-\s+|[•·>]\s*|\*(?!\*)\s*|#{3,}\s*|\d{1,2}[.)]\s+(?=\*\*))/

function readLine(raw: string): Line {
  const line = raw.replace(MARK, '')
  const bold = /^\*\*([^*]+)\*\*/.exec(line)?.[1] ?? (raw.startsWith('###') ? line : '')
  return { text: plain(line), bold: plain(bold) || null }
}

/** The rows of the months and what stands before the first one. A line without a month belongs to its row. */
function readMonths({ lines }: Section, lang: AiLang): Pick<Draft, 'lead' | 'rows'> {
  const lead: string[] = []
  const rows: Row[] = []
  for (const { text, bold } of lines) {
    const row = monthRowOf(text, bold, lang)
    const last = rows[rows.length - 1]
    if (row) rows.push(row)
    else if (last) last.text = `${last.text} ${text}`.trim()
    else lead.push(text)
  }
  return { lead, rows }
}

/** Takes the text apart. Whatever stands before the title is thrown away: nobody will see it. */
export function readDraft(text: string, lang: AiLang): Draft {
  const titles: string[] = []
  const opening: string[] = []
  const sections: Section[] = []
  for (const raw of text.split('\n')) {
    const line = raw.replace(/[\uFEFF\u200B\r]/g, '').trim()
    // Rules and code fences are no text.
    if (!line || /^(?:[-*_]{3,}|```\w*)$/.test(line)) continue
    const heading = /^(#{1,2})(?!#)\s*(.*)$/.exec(line)
    if (heading) {
      const words = plain(heading[2].replace(/\s#+$/, ''))
      if (!words) continue
      if (heading[1] === '#') titles.push(words)
      else sections.push({ heading: words, lines: [] })
      continue
    }
    const read = readLine(line)
    if (!read.text) continue
    if (sections.length) sections[sections.length - 1].lines.push(read)
    else if (titles.length) opening.push(read.text)
  }
  const months = sections.map((section) => readMonths(section, lang))
  const monthsAt = months.findIndex(({ rows }) => rows.length >= LEAST_ROWS)
  return {
    titles,
    opening,
    sections,
    monthsAt,
    ...(months[monthsAt] ?? { lead: [], rows: [] }),
  }
}

// ── the list on top ────────────────────────────────────────────────

/** "**July 13:** your best day" and "7월 2일 — 사랑에 가장 좋은 날". */
function overviewLine({ text, bold }: Line, lang: AiLang): AiOverviewLine {
  const split = (before: string, after: string): AiOverviewLine | null => {
    if (before.length > LONGEST_WHEN || !DAY_IN_TEXT[lang].test(before)) return null
    const when = before.replace(/[\s:：,.—–-]+$/, '')
    const words = after.replace(/^[\s:：,.—–-]+/, '')
    return when && words ? { when, text: words } : null
  }
  const at = text.search(/[:：]\s|\s[—–]\s/)
  return (
    (bold && text.startsWith(bold) && split(bold, text.slice(bold.length))) ||
    (at > 0 && split(text.slice(0, at), text.slice(at))) || { when: null, text }
  )
}

// ── the form ───────────────────────────────────────────────────────

const SAY = {
  title: {
    en: () => 'The text needs one line "# <headline>" at its start, and only one.',
    ko: () => '맨 앞에 "# <제목>" 줄이 하나만 있어야 해요.',
  },
  opening: {
    en: () => 'Two or three sentences are missing between the headline and the first "##".',
    ko: () => '제목과 첫 "##" 사이에 두세 문장이 빠졌어요.',
  },
  parts: {
    en: (n: number) =>
      `The text has ${n} parts with "##". It needs the list of dates, three to eleven parts of the story, the twelve months and the last part.`,
    ko: (n: number) =>
      `"##" 부분이 ${n}개예요. 날짜 목록, 이야기 부분 셋에서 열하나, 열두 달, 마지막 부분이 있어야 해요.`,
  },
  empty: {
    en: (heading: string) => `The part "${heading}" has a heading and no text.`,
    ko: (heading: string) => `"${heading}" 부분에 제목만 있고 글이 없어요.`,
  },
  lines: {
    en: (n: number) => `The list of dates on top has ${n} lines. It may have six at most.`,
    ko: (n: number) => `맨 위 날짜 목록이 ${n}줄이에요. 여섯 줄까지만 돼요.`,
  },
  dates: {
    en: () => 'The first part has to be the list of the most important dates.',
    ko: () => '첫 부분은 가장 중요한 날짜 목록이어야 해요.',
  },
  months: {
    en: () =>
      'The twelve months have to stand in one part, each once: **January** to **December**.',
    ko: () => '열두 달은 한 부분에 **1월**부터 **12월**까지 차례대로 한 번씩 있어야 해요.',
  },
  month: { en: () => 'the line of this month is missing.', ko: () => '이 달의 글이 빠졌어요.' },
  last: {
    en: () => 'The last part, what is sure and what is not, is missing after the twelve months.',
    ko: () => '열두 달 뒤에 마지막 부분(확실한 것과 아닌 것)이 빠졌어요.',
  },
} as const

const toPart = ({ heading, lines }: Section): AiPart => ({
  heading,
  paragraphs: lines.map(({ text }) => text),
})

/** The draft as a report, or null, with the faults of its form. */
export function formOf(draft: Draft, lang: AiLang): ReturnType<ParseAnswer> {
  const { titles, opening, sections, monthsAt, lead } = draft
  const faults: Fault[] = []
  const wrong = (detail: string, month: number | null = null): void => {
    faults.push({ code: 'form', month, detail })
  }

  if (titles.length !== 1) wrong(SAY.title[lang]())
  if (!opening.length) wrong(SAY.opening[lang]())
  if (sections.length < PARTS.least || sections.length > PARTS.most)
    wrong(SAY.parts[lang](sections.length))
  for (const { heading, lines } of sections) if (!lines.length) wrong(SAY.empty[lang](heading))

  const list = monthsAt === 0 ? [] : (sections[0]?.lines ?? [])
  const overview = list.map((line) => overviewLine(line, lang))
  if (list.length > MOST_LINES) wrong(SAY.lines[lang](list.length))
  else if (sections.length && !overview.some(({ when }) => when)) wrong(SAY.dates[lang]())

  const inOrder = draft.rows.every(({ month }, i, all) => !i || month > all[i - 1].month)
  if (monthsAt < 0 || !inOrder) wrong(SAY.months[lang]())
  else if (monthsAt === sections.length - 1) wrong(SAY.last[lang]())

  // A month that is not there can still come from the table report: an empty row, and its fault.
  const rows = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    text: draft.rows.find(({ month }) => month === i + 1)?.text ?? '',
  }))
  if (monthsAt >= 0 && inOrder)
    for (const { month, text } of rows) if (!text) wrong(SAY.month[lang](), month)

  const parts = sections.slice(1, Math.max(1, monthsAt)).map(toPart)
  const after = sections.slice(monthsAt + 1).map(toPart)
  const whole =
    titles.length === 1 &&
    opening.length > 0 &&
    overview.length > 0 &&
    monthsAt > 1 &&
    inOrder &&
    after.length > 0 &&
    [...parts, ...after].every(({ paragraphs }) => paragraphs.length)
  const report: AiReport | null = whole
    ? {
        title: titles[0],
        opening,
        overview: { heading: sections[0].heading, lines: overview },
        parts,
        months: { heading: sections[monthsAt].heading, lead, rows },
        after,
      }
    : null
  return { report, faults }
}

export const parseAnswer: ParseAnswer = (text, lang) => formOf(readDraft(text, lang), lang)
