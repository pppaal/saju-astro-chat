/**
 * 답의 글 → 문장들. 굵은 글씨 표시와 목록 표시를 빼되 원래 자리를 기억한다. 순수.
 */

/** 이어 묻기 줄 — 여기부터는 답의 글이 아니다. */
export const FOLLOWUP_MARK = '||FOLLOWUP||'

export interface Sentence {
  /** 화면 표시를 뺀 글. */
  text: string
  /** text 의 글자 i 가 원래 글의 어디였나. */
  origin: readonly number[]
  /** 몇 번째 문단인가 — 표의 줄과 목록의 줄은 저마다 한 문단이다. */
  block: number
  /** 이 문장을 덮는 머리말(없으면 ''). */
  heading: string
  /** 이 문장이 든 문단 전체와, 그 안에서 문장이 시작하는 자리. */
  paragraph: string
  start: number
  /** 표의 칸들 — 표가 아니면 null. */
  cells: readonly string[] | null
  /** 그 표의 첫 줄 — 칸마다 무엇인지 적은 머리. */
  head: readonly string[] | null
}

const MARKS = /\*\*|__|`|^\s*(?:#{1,6}\s+|[-*•]\s+|\d{1,2}[.)]\s+|>\s+)+/g
/** 문장의 끝 — 뒤가 소문자면(e.g. · a.m.) 아직 끝이 아니다. */
const SENTENCE_END = /[.!?。？！…]["”’')\]]*\s+(?=[^a-z\s])/g
/** 화면 표시가 남아 있는 글에서의 문장 끝. */
const RAW_SENTENCE_END = /[.!?。？！…]["”’')\]*_]*\s+(?=[^a-z\s])/g
const TABLE_RULE = /^\s*\|?[\s:|-]+\|?\s*$/

interface Line {
  text: string
  origin: number[]
}
interface Piece extends Line {
  start: number
}

/** 한 줄에서 표시를 뺀다. */
function cleanLine(line: string, base: number): Line {
  let text = ''
  const origin: number[] = []
  let from = 0
  const keep = (to: number) => {
    for (let i = from; i < to; i++) {
      text += line[i]
      origin.push(base + i)
    }
  }
  for (const m of line.matchAll(MARKS)) {
    keep(m.index)
    from = m.index + m[0].length
  }
  keep(line.length)
  return { text, origin }
}

const cut = (l: Line, from: number, to: number): Piece => ({
  text: l.text.slice(from, to),
  origin: l.origin.slice(from, to),
  start: from,
})

function pieces(l: Line): Piece[] {
  const out: Piece[] = []
  let from = 0
  for (const m of l.text.matchAll(SENTENCE_END)) {
    const to = m.index + m[0].length
    out.push(cut(l, from, to))
    from = to
  }
  out.push(cut(l, from, l.text.length))
  return out.filter((x) => x.text.trim())
}

export function sentences(answer: string): Sentence[] {
  const body = answer.split(FOLLOWUP_MARK)[0]
  const out: Sentence[] = []
  let base = 0
  let heading = ''
  let block = 0
  let head: string[] | null = null
  for (const line of body.split('\n')) {
    const at = base
    base += line.length + 1
    if (!line.trim()) continue
    block++
    const clean = cleanLine(line, at)
    if (/^\s*#{1,6}\s/.test(line)) heading = clean.text.trim()
    const table = /^\s*\|/.test(line)
    if (table && TABLE_RULE.test(line)) continue
    const cells = table
      ? clean.text
          .replace(/\|\s*$/, '')
          .split('|')
          .slice(1)
          .map((c) => c.trim())
      : null
    head = cells && (head ?? cells)
    for (const p of table ? [{ ...clean, start: 0 }] : pieces(clean))
      out.push({ ...p, block, heading, paragraph: clean.text, cells, head })
  }
  return out
}

/** 들어오는 중인 글에서 다 쓴 문장과 줄까지의 길이 — 없으면 0. 목록의 번호('1. ')는 문장이 아니다. */
export function finishedUpTo(raw: string): number {
  const line = raw.lastIndexOf('\n') + 1
  let cut = line
  for (const m of raw.slice(line).matchAll(RAW_SENTENCE_END)) {
    if (/^[\s>*_-]*\d{1,2}$/.test(raw.slice(line, line + m.index))) continue
    cut = line + m.index + m[0].length
  }
  return cut
}
