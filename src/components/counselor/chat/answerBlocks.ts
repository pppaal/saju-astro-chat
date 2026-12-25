// An answer arrives as text with a few marks in it: **bold**, # headings, lists, tables. This turns
// it into blocks the page can draw. Pure, and small on purpose: a chat page carries no markdown
// library for it. Two things are different from a library:
//   - a line that is only bold is a heading, because that is how the counselor writes one
//   - while the answer is still being written, half a line never shows its marks (standing())
// No mark ever reaches the reader: what can't be read as a mark is left out or shown as plain words.

export type Words = readonly (string | Marked)[]
export interface Marked {
  mark: 'strong' | 'em' | 'link'
  words: Words
  /** Only for a link. */
  href?: string
}

export interface ListItem {
  words: Words
  /** What stands indented under the point. */
  below: readonly Block[]
}

export type Block =
  /** `part`: a "## Title", which begins a part of a long answer. */
  | { kind: 'heading'; level: 3 | 4; words: Words; part?: true }
  | { kind: 'paragraph'; words: Words }
  | { kind: 'list'; ordered: boolean; start: number; items: readonly ListItem[] }
  | { kind: 'table'; head: readonly Words[]; rows: readonly (readonly Words[])[] }
  | { kind: 'quote'; blocks: readonly Block[] }

/** A bold line longer than this is a sentence with weight, not a heading. */
const LONGEST_HEADING = 120
/** A line that opens with an emoji is a heading up to this length. */
const LONGEST_EMOJI_HEADING = 60

const EMOJI = /^(?:(?![©®™])\p{Extended_Pictographic}[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]*\s*)+/u
const KEYCAP = /^([^\S\n]*)(\d)\uFE0F?\u20E3[^\S\n]*/gm
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const BOLD_LINE = /^\s{0,3}(['"‘“]?)\*\*([^*]+)\*\*(['"’”]?)[:：]?\s*$/
const FRAMED_LINE = /^\s*(?:【([^】]+)】|\[([^[\]]{1,30})\])\s*$/
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/
/** A dash, a dot, one of the arrows and squares a writer uses for points, or a number. */
const ITEM =
  /^(\s*)(?:([-*+\u2022\u00B7\u2192\u25AA\u25B6-\u25B8\u25C6\u25CF])|(\d{1,3})[.)])\s+(\S.*)$/u
/** The start of a point whose words have not come yet. */
const LONE_MARK = /^\s*(?:[-*+\u2022]|\d{1,3}[.)]?)?\s*\**$/
/** Up to the last word that has ended: a space or a mark of punctuation stands behind it. */
const WHOLE_WORDS = /^.*(?:\s|[.!?…,;:)。][’”"']*)/
/** A line that opens with a marked phrase, once the phrase has ended and another word follows it. */
const AFTER_MARKED = /^['"‘“]?(?:\*\*[^*]+\*\*|\*[^*]+\*(?!\*)).*[\p{L}\p{N}]/u
const TABLE_ROW = /^\s*\|/
const TABLE_LINE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/
const QUOTE = /^\s{0,3}>\s?(.*)$/
const FENCE = /^\s{0,3}(?:```|~~~)/

/** The whole answer, or what already stands of it while it is being written. */
export function parseAnswer(text: string, writing = false): Block[] {
  const clean = text.replace(/\r\n?/g, '\n').replace(KEYCAP, '$1$2. ')
  return blocksOf((writing ? standing(clean) : clean).split('\n'), writing)
}

/**
 * What can be shown of a text that stops in the middle of a line. Whole words only, and nothing whose
 * look is not decided yet: a heading, a row of a table and a first bold phrase wait until they are
 * complete. So a line, once shown, stays as it is.
 */
export function standing(text: string): string {
  const cut = text.lastIndexOf('\n') + 1
  const last = text.slice(cut)
  const start = last.trimStart()
  const done = /^[^|]/.test(start) ? text.slice(0, cut) : withoutLoneHead(text.slice(0, cut))

  if (/^[#|>【[`~]/.test(start) || EMOJI.test(start)) return done
  const whole = last.match(WHOLE_WORDS)?.[0] ?? ''
  if (LONE_MARK.test(whole) || !/[\p{L}\p{N}]/u.test(whole)) return done
  // "**Love" may become a title or the start of a sentence. The next word after it tells.
  if (/^['"‘“]?\*(?!\s)/.test(start) && !AFTER_MARKED.test(whole.trimStart())) return done
  return done + whole
}

/** A table comes in with its first row, then row by row: its columns have their width from the start. */
function withoutLoneHead(done: string): string {
  const lines = done.split('\n')
  const end = lines.length - 1 // `done` ends with a line break
  let at = end
  while (at > 0 && TABLE_ROW.test(lines[at - 1])) at--
  const first = TABLE_LINE.test(lines[at + 1] ?? '') ? at + 2 : at + 1
  return at === end || first < end ? done : [...lines.slice(0, at), ''].join('\n')
}

function blocksOf(lines: readonly string[], writing: boolean): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  let inParts = false
  const flush = (last = false) => {
    if (paragraph.length) {
      const words = wordsOf(paragraph.join(' '), writing && last)
      if (words.length) blocks.push({ kind: 'paragraph', words })
    }
    paragraph = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim() || RULE.test(line) || FENCE.test(line)) {
      flush()
      continue
    }
    const alone = loneLine(line, inParts)
    if (alone) {
      flush()
      blocks.push(alone)
      if (alone.kind === 'heading' && alone.part) inParts = true
      continue
    }
    if (TABLE_ROW.test(line)) {
      flush()
      let end = i + 1
      while (end < lines.length && TABLE_ROW.test(lines[end])) end++
      const table = tableOf(lines.slice(i, end))
      if (table) blocks.push(table)
      i = end - 1
      continue
    }
    if (QUOTE.test(line)) {
      flush()
      const quoted: string[] = []
      for (; i < lines.length && QUOTE.test(lines[i]); i++) {
        quoted.push(lines[i].replace(QUOTE, '$1'))
      }
      i--
      blocks.push({ kind: 'quote', blocks: blocksOf(quoted, writing && i === lines.length - 1) })
      continue
    }
    if (ITEM.test(line)) {
      flush()
      const end = endOfList(lines, i)
      blocks.push(...listsOf(lines.slice(i, end), writing && end === lines.length))
      i = end - 1
      continue
    }
    paragraph.push(line.trim().replace(EMOJI, ''))
  }
  flush(true)
  return blocks
}

/**
 * A line that stands on its own whatever is around it: a title, or a whole sentence in bold. `inParts`:
 * a "## Title" stands above it, so any other title is one inside that part.
 */
function loneLine(line: string, inParts = false): Block | null {
  const hashes = line.match(HEADING)
  if (hashes) {
    const words = wordsOf(hashes[2].replace(EMOJI, '').replace(/\*\*|__/g, ''))
    if (!words.length) return null
    const depth = hashes[1].length
    if (depth === 2) return { kind: 'heading', level: 3, words, part: true }
    return { kind: 'heading', level: depth > 3 || (depth === 3 && inParts) ? 4 : 3, words }
  }
  const level = inParts ? 4 : 3
  const bold = line.replace(EMOJI, '').match(BOLD_LINE)
  if (bold) {
    const [, before, sentence, after] = bold
    if (sentence.length > LONGEST_HEADING) {
      const words = wordsOf(`${before}${sentence.trim()}${after}`)
      return { kind: 'paragraph', words: [{ mark: 'strong', words }] }
    }
    const title = sentence.trim().replace(/[:：]$/, '')
    return { kind: 'heading', level, words: wordsOf(`${before}${title}${after}`) }
  }
  const framed = line.match(FRAMED_LINE)
  if (framed) return { kind: 'heading', level, words: wordsOf(framed[1] ?? framed[2]) }
  const plain = line.trim()
  if (EMOJI.test(plain) && plain.length <= LONGEST_EMOJI_HEADING && !/[.!?]$/.test(plain)) {
    return {
      kind: 'heading',
      level,
      words: wordsOf(plain.replace(EMOJI, '').replace(/\*\*/g, '')),
    }
  }
  return null
}

/** Lines that begin with a bar. A row that stands alone is no table; it shows without its bars. */
function tableOf([first, ...others]: readonly string[]): Block | null {
  const head = TABLE_LINE.test(first) ? [] : cellsOf(first)
  const rows = others.filter((line, i) => i > 0 || !TABLE_LINE.test(line)).map(cellsOf)
  if (!rows.length || !head.length) {
    const cells = [head, ...rows].flat().filter((cell) => cell.length)
    const words = cells.flatMap((cell, i) => (i ? [' · ', ...cell] : cell))
    return words.length ? { kind: 'paragraph', words } : null
  }
  return {
    kind: 'table',
    head,
    rows: rows.map((cells) => head.map((_, column) => cells[column] ?? [])),
  }
}

/** A line break inside a cell comes as <br>. */
const cellsOf = (row: string): Words[] =>
  row
    .trim()
    .replace(/\\\|/g, '\0')
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) =>
      wordsOf(
        cell
          .replace(/\0/g, '|')
          .replace(/\s*<br\s*\/?>\s*/gi, '\n')
          .trim()
      )
    )

const indentOf = (line: string) => line.length - line.trimStart().length

/** The first line behind the list. A list goes on over an empty line when another point or an indented line follows. */
function endOfList(lines: readonly string[], from: number): number {
  let end = from + 1
  for (let i = from + 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) continue
    const gap = i > end
    if (
      ITEM.test(line) ||
      indentOf(line) >= 2 ||
      (!gap && !loneLine(line) && !TABLE_ROW.test(line))
    ) {
      end = i + 1
    } else {
      break
    }
  }
  return end
}

/** One list, or two when the kind changes ("1." after "-"). */
function listsOf(lines: readonly string[], writing: boolean): Block[] {
  const lists: { ordered: boolean; start: number; items: { first: string; below: string[] }[] }[] =
    []
  const base = indentOf(lines[0])
  for (const line of lines) {
    const point = line.match(ITEM)
    const list = lists[lists.length - 1]
    if (point && indentOf(line) <= base + 1) {
      const ordered = point[3] !== undefined
      const item = { first: point[4], below: [] }
      if (list && list.ordered === ordered) list.items.push(item)
      else lists.push({ ordered, start: ordered ? Number(point[3]) : 1, items: [item] })
      continue
    }
    const item = list.items[list.items.length - 1]
    // A line that only wraps goes on with the point; an indented point or a new paragraph stands below it.
    if (item.below.length === 0 && line.trim() && !point) item.first += ` ${line.trim()}`
    else item.below.push(line.slice(Math.min(indentOf(line), base + 2)))
  }
  return lists.map(({ ordered, start, items }, l) => ({
    kind: 'list',
    ordered,
    start,
    items: items.map(({ first, below }, i) => {
      const last = writing && l === lists.length - 1 && i === items.length - 1
      return {
        words: wordsOf(first.replace(EMOJI, ''), last && below.length === 0),
        below: below.length ? blocksOf(below, last) : [],
      }
    }),
  }))
}

/** Bold, italic and links inside a line. `open`: the line is not finished, so a mark may still lack its end. */
export function wordsOf(text: string, open = false): Words {
  const words: (string | Marked)[] = []
  let plain = ''
  const put = (item: Marked) => {
    if (plain) words.push(plain)
    plain = ''
    if (item.words.length) words.push(item)
  }

  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    const char = text[i]

    if (char === '\\' && /[!-/:-@[-`{-~]/.test(text[i + 1] ?? '')) {
      plain += text[i + 1]
      i += 2
      continue
    }
    if (char === '`') {
      i += 1
      continue
    }
    if (char === '!' || char === '[') {
      const link = rest.match(/^(!?)\[([^[\]]*)\]\(([^()\s]*)\)/)
      if (link) {
        const inner = wordsOf(link[2])
        if (link[1] || !isSafeLink(link[3])) plain += plainWords(inner)
        else put({ mark: 'link', href: link[3], words: inner })
        i += link[0].length
        continue
      }
      if (open && /^!?\[[^[\]]*(?:\](?:\([^()\s]*)?)?$/.test(rest)) break
    }
    if (char === '*' || char === '_') {
      const run = rest.match(/^(\*+|_+)/)?.[0] ?? char
      const size = Math.min(run.length, 3)
      const mark = char.repeat(size)
      const before = text[i - 1] ?? ' '
      const opens =
        /\S/.test(text[i + run.length] ?? '') && (size > 1 || !/[A-Za-z0-9]/.test(before))
      const end = opens ? closeOf(text, i + size, mark) : -1
      if (opens && (end > 0 || open)) {
        const inner = wordsOf(end > 0 ? text.slice(i + size, end) : text.slice(i + size), end < 0)
        put(
          size === 1
            ? { mark: 'em', words: inner }
            : size === 2
              ? { mark: 'strong', words: inner }
              : { mark: 'strong', words: [{ mark: 'em', words: inner }] }
        )
        i = end > 0 ? end + size : text.length
        continue
      }
      // Two or more without a partner are a slip of the writer. One alone may be a real star, but not in
      // front of a word or behind the last one: there it is the first half of a mark that never came.
      const half = opens ? before === ' ' : i === text.length - 1 && (open || before === ' ')
      if (run.length === 1 && !half) plain += char
      i += run.length
      continue
    }
    plain += char
    i += 1
  }
  if (plain) words.push(plain)
  return words
}

/** Where the mark that opened before `from` ends, or -1. */
function closeOf(text: string, from: number, mark: string): number {
  for (let at = text.indexOf(mark, from); at > 0; at = text.indexOf(mark, at + 1)) {
    const single = mark.length === 1
    const doubled = single && (text[at + 1] === mark || text[at - 1] === mark)
    const insideWord = mark === '_' && /[A-Za-z0-9]/.test(text[at + 1] ?? '')
    if (at > from && /\S/.test(text[at - 1]) && text[at - 1] !== '\\' && !doubled && !insideWord) {
      return at
    }
  }
  return -1
}

const isSafeLink = (href: string) => /^(?:https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(href)

export const plainWords = (words: Words): string =>
  words.map((part) => (typeof part === 'string' ? part : plainWords(part.words))).join('')
