// The policies are written as plain text. This finds their shape, so that a page can show paragraphs,
// lists and headlines instead of one block of text. It never adds, drops or changes a word.

/** One point of a list: words, and maybe a smaller list between them. */
export type PolicyPoint = (string | string[])[]

export type PolicyBlock =
  | { kind: 'headline' | 'text'; text: string }
  | { kind: 'list'; numbered: boolean; points: PolicyPoint[] }

const POINT = /^(-|\d+\.) (.*)$/
const SMALLER_POINT = /^\s+• (.*)$/
const HEADLINE = /^[A-Z]\) /

export function readPolicyText(body: string): PolicyBlock[] {
  const blocks: PolicyBlock[] = []
  let afterGap = true

  for (const line of body.split('\n')) {
    if (!line.trim()) {
      afterGap = true
      continue
    }
    const last = blocks.at(-1)
    const point = line.match(POINT)

    if (point) {
      const numbered = point[1] !== '-'
      if (last?.kind === 'list' && last.numbered === numbered && !afterGap) {
        last.points.push([point[2]])
      } else {
        // A line without an end mark right above a list is the headline of that list.
        if (last?.kind === 'text' && !/[.:!?]$/.test(last.text)) last.kind = 'headline'
        blocks.push({ kind: 'list', numbered, points: [[point[2]]] })
      }
    } else if (last?.kind === 'list' && /^\s/.test(line)) {
      addToPoint(last.points[last.points.length - 1], line)
    } else {
      blocks.push({ kind: HEADLINE.test(line) ? 'headline' : 'text', text: line })
    }
    afterGap = false
  }
  return blocks
}

/** An indented line belongs to the point above it: a smaller point, or the rest of a sentence. */
function addToPoint(point: PolicyPoint, line: string) {
  const smaller = line.match(SMALLER_POINT)
  const last = point[point.length - 1]
  if (typeof last !== 'string') {
    if (smaller) last.push(smaller[1])
    else point.push(line.trim())
  } else if (smaller) {
    point.push([smaller[1]])
  } else {
    point[point.length - 1] = `${last} ${line.trim()}`
  }
}

/** "Refund method: original card" opens with a label. A longer opening is a sentence, not a label. */
const LABEL = /^(?:[^:.(]|\.(?=\S)|\([^)]*\)){1,49}:(?=\s|$)/

export function splitLabel(text: string): [label: string, rest: string] {
  const label = text.match(LABEL)?.[0] ?? ''
  return [label, text.slice(label.length)]
}
