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
//
// Fenced code blocks are left alone. Partial text (a stream that has not
// closed its bold yet) matches neither rule, so it is never touched.

const FENCE_RE = /^[ \t]{0,3}(?:```|~~~)/

// A line that is only one bold phrase: "**…**" with no other ** inside, maybe
// wrapped in quotes once rule 2 has moved them outside the bold.
const BOLD_ONLY_LINE_RE = /^[ \t]{0,3}['"‘“]?\*\*[^*\n]+\*\*['"’”]?[ \t]*$/

// One matching pair of quotes wrapping the whole bold phrase, with no quote
// of the same kind inside, so "**'A' and 'B'**" stays as it is.
const QUOTED_BOLD_RES: readonly RegExp[] = [
  /\*\*'([^*'\n]+)'\*\*/g,
  /\*\*"([^*"\n]+)"\*\*/g,
  /\*\*‘([^*‘’\n]+)’\*\*/g,
  /\*\*“([^*“”\n]+)”\*\*/g,
]
const QUOTE_PAIRS: readonly (readonly [string, string])[] = [
  ["'", "'"],
  ['"', '"'],
  ['‘', '’'],
  ['“', '”'],
]

function moveQuotesOutsideBold(line: string): string {
  let out = line
  QUOTED_BOLD_RES.forEach((re, i) => {
    const [open, close] = QUOTE_PAIRS[i]
    out = out.replace(re, (_m, inner: string) => `${open}**${inner}**${close}`)
  })
  return out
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
