/**
 * The text of the AI on its way to the page. Its words stay as they were checked and stored; only what a
 * printer would do is done here: curly quotation marks, dates in one piece, spoken words on their own line.
 */
import type { AiReport, StoredAi, TextDay } from '@/lib/destiny/twoReports/ai/types'
import { inLanguage, wholeDates, type InLanguage } from '@/lib/destiny/twoReports/inLanguage'

/** What the browser gets of it. */
export interface AiText extends Pick<StoredAi, 'version'> {
  text: AiReport
  days: InLanguage<TextDay>[]
}

const curly = (text: string) =>
  text
    .replace(/(^|[\s(‘“])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(“])'(?=\S)/g, '$1‘')
    .replace(/'/g, '’')

function setInType<T>(value: T): T {
  if (typeof value === 'string') return wholeDates(curly(value)) as T
  if (Array.isArray(value)) return value.map(setInType) as T
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([key, x]) => [key, setInType(x)])) as T
}

/** Null: there is no such text in the language of the page, and the table report opens. */
export function aiText(ai: StoredAi | undefined, locale: 'en' | 'ko'): AiText | null {
  if (!ai || ai.lang !== locale) return null
  return { version: ai.version, text: setInType(ai.text), days: inLanguage(ai.days, locale) }
}

export interface Piece {
  /** Words the reader can say, in their quotation marks. */
  spoken: boolean
  text: string
}

/** "You could say:" */
const ANNOUNCED = /(?:[:：]|\b(?:can|could|may|might) say,)$/i
const SENTENCE_ENDED = /[.!?…][”’)]?$/
/** The sentence goes on after the quotation: "…” 하고 물으니", "…” she says". */
const GOES_ON =
  /^(?:\S|\s+(?:\p{Ll}|하고|하며|하면|하는|하자|했|한다|이?라[고는며]|같[은이]|처럼|정도|말[하을로]|물[어으]|묻))/u
/** "No." is no line of its own. */
const FEWEST_WORDS = 3

/**
 * "You could say: “…” And later: “…”" as four pieces. Only words that stand for themselves are set apart:
 * a quotation inside a sentence stays there, and so does the talk around it, because that is a scene and
 * nothing to say. Nothing is lost: the pieces in a row are the paragraph.
 */
export function spokenApart(paragraph: string): Piece[] {
  let from = 0
  const quotes = [...paragraph.matchAll(/“[^“”]+”/g)].map(({ 0: quote, index: start }) => {
    const before = paragraph.slice(from, start).trimEnd()
    from = start + quote.length
    const after = paragraph.slice(from)
    const whole = !GOES_ON.test(after) && quote.split(/\s+/).length >= FEWEST_WORDS
    const announced = whole && ANNOUNCED.test(before)
    return { quote, start, announced, alone: whole && (!before || SENTENCE_ENDED.test(before)) }
  })
  const scene = quotes.some(({ announced, alone }) => !announced && !alone)

  const pieces: Piece[] = []
  const add = (spoken: boolean, text: string) => {
    if (text.trim()) pieces.push({ spoken, text: text.trim() })
  }
  from = 0
  for (const { quote, start, announced, alone } of quotes) {
    if (!announced && (scene || !alone)) continue
    add(false, paragraph.slice(from, start))
    add(true, quote)
    from = start + quote.length
  }
  add(false, paragraph.slice(from))
  return pieces
}
