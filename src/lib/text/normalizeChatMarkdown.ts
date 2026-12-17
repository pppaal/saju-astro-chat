// Narrow pre-render fixes for chat answers, applied just before react-markdown
// (CommonMark) renders them in `MarkdownMessage`. Each rule fixes one way a
// counselor answer that reads fine as text turns out wrong on the phone; none
// of them changes a word of the answer.
//
// 1. Bold header line. The counselor may set a tiny heading as a line that is
//    only a bold phrase ("**언제가 좋을까**"). CommonMark treats a single
//    newline as a space, so when the body starts on the very next line the
//    heading runs into it as one paragraph. A line that is only a bold phrase
//    gets a blank line after it (and before it, when text sits right above),
//    so it renders as its own line.
// 2. Quote marks inside bold. "**'지금은 닫아 둘 때'**를" never closes the bold:
//    a closing ** that follows a quote mark and runs into a letter (a Korean
//    particle) is not right-flanking, so the reader sees raw asterisks. When a
//    bold phrase is wrapped whole in one matching pair of quotes, the quotes
//    move outside the bold ("'**지금은 닫아 둘 때**'를"), which always closes.
//    The ** marks on a line are paired left to right, the way the writer
//    opened and closed them, so two bold phrases that are already right
//    ("'**A**'를, '**B**'를") are never read as one bold run across the gap.
//
// Fenced code blocks are left alone. Partial text (a stream that has not
// closed its bold yet) matches neither rule, so it is never touched.

const FENCE_RE = /^[ \t]{0,3}(?:```|~~~)/

// A line that is only one bold phrase: "**…**" with no other ** inside, maybe
// wrapped in quotes once rule 2 has moved them outside the bold. A trailing \r
// (CRLF text) still counts, so the streaming view matches the finished view,
// which has its line endings normalised first.
const BOLD_ONLY_LINE_RE = /^[ \t]{0,3}['"‘“]?\*\*[^*\r\n]+\*\*['"’”]?[ \t\r]*$/

// Opening quote → the quote that closes it.
const QUOTE_CLOSE: Readonly<Record<string, string>> = { "'": "'", '"': '"', '‘': '’', '“': '”' }

// Split on ** and the odd parts are the bold phrases, paired left to right. A
// line with an odd number of ** (a stream that has not closed its bold yet)
// pairs ambiguously and is left alone. Quotes move out only for a phrase
// wrapped whole in one matching pair, with no other quote of that kind (and
// no *) inside and no space just inside the quotes, so "**'A' and 'B'**" and
// "**'반쪽만**" stay as they are.
function moveQuotesOutsideBold(line: string): string {
  const parts = line.split('**')
  if (parts.length < 3 || parts.length % 2 === 0) return line
  for (let i = 1; i < parts.length; i += 2) {
    const body = parts[i]
    const open = body.charAt(0)
    const close = QUOTE_CLOSE[open]
    if (!close || body.length < 3 || !body.endsWith(close)) continue
    const inner = body.slice(1, -1)
    if (inner.includes(open) || inner.includes(close) || inner.includes('*')) continue
    if (inner.trim() !== inner) continue
    parts[i - 1] += open
    parts[i] = inner
    parts[i + 1] = close + parts[i + 1]
  }
  return parts.join('**')
}

function isBlank(line: string | undefined): boolean {
  return line === undefined || line.trim() === ''
}

export function normalizeChatMarkdown(input: string): string {
  if (!input || !input.includes('**')) return input
  const lines = input.split('\n')
  const out: string[] = []
  let inFence = false
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (FENCE_RE.test(raw)) {
      inFence = !inFence
      out.push(raw)
      continue
    }
    if (inFence) {
      out.push(raw)
      continue
    }
    const line = moveQuotesOutsideBold(raw)
    const headerLike = BOLD_ONLY_LINE_RE.test(line)
    if (headerLike && out.length > 0 && !isBlank(out[out.length - 1])) out.push('')
    out.push(line)
    if (headerLike && i + 1 < lines.length && !isBlank(lines[i + 1])) out.push('')
  }
  return out.join('\n')
}
