/**
 * 다음 질문에 함께 보내는 앞 답의 짧은 기억(순수) — 긴 답을 통째로 다시 보내면 질문마다 값이 붙고, 앞에서부터 잘라
 * 보내면(promptSafety 의 8,000자) 뒤쪽의 때와 맺음말을 잊는다. 그래서 제목, 제목 아래 첫 문장, 해나 달을 말한 문장,
 * 첫 문단과 끝 문단만 원래 순서로 남긴다. 표는 때를 말한 줄만 남긴다: 달마다의 표에 그 답이 권한 때와 할 일이 있다.
 *
 * 같은 답은 언제나 같은 글이 된다 — 지난 대화의 앞부분이 턴마다 달라지면 저장해 둔 앞부분(prompt cache)을 버린다.
 */
import { sentencesOf, weightOf } from '@/lib/destiny/priorDates'
import { MAX_PRIOR_TURN_CHARS } from '@/lib/llm/promptSafety'

/** 긴 답의 기억은 많아야 이만큼. 이보다 짧은 답은 그대로 간다. */
export const PRIOR_ANSWER_CHARS = 4_000
const MAX_SENTENCE_CHARS = 300
/** 첫 문단과 끝 문단은 앞에서부터 이만큼까지 통째로. */
const EDGE_CHARS = 900
/** 줄인 글이라고 적는다 — 적지 않으면 다음 답이 이 짧은 모양을 따라 한다. */
const MARK = {
  ko: '(앞 답을 줄여 실었어요. 실제 답은 훨씬 길었어요.)',
  en: '(Shortened here. The answer they got was much longer.)',
}
const HEADING = /^#{1,6}\s+\S/
/** 표의 줄과 가로줄. */
const NOT_TEXT = /^(?:\||[-*_]{3,}$)/
/** '| 2028년 봄 | **계약** |' → '2028년 봄 / 계약.' */
const cellsOf = (row: string): string =>
  `${row
    .replace(/\*\*|__/g, '')
    .split('|')
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(' / ')}.`

interface Piece {
  text: string
  heading: boolean
  /** 먼저 담는 차례 — 0 제목, 1 첫 문단과 끝 문단, 2 제목 아래 첫 문장, 3 달을 말한 문장, 4 해를 말한 문장. */
  rank: number
}

function piecesOf(answer: string): Piece[] {
  const lines = answer
    .split('||FOLLOWUP||')[0]
    .split('\n')
    .map((line) => line.trim())
  const isText = (line: string) => !!line && !HEADING.test(line) && !NOT_TEXT.test(line)
  // 빈 줄이나 제목이나 표가 문단을 가른다.
  let paragraph = 0
  const rows = lines.map((line) => ({ line, paragraph: isText(line) ? paragraph : ++paragraph }))
  const texts = rows.filter((r) => isText(r.line)).map((r) => r.paragraph)
  const edges = [texts[0], texts[texts.length - 1]]

  const edgeLeft = new Map(edges.map((at) => [at, EDGE_CHARS]))
  let first = false
  return rows.flatMap(({ line, paragraph: at }): Piece[] => {
    if (HEADING.test(line)) {
      first = true
      return [{ text: line, heading: true, rank: 0 }]
    }
    if (line.startsWith('|')) {
      const [text, weight] = [cellsOf(line).slice(0, MAX_SENTENCE_CHARS), weightOf(line)]
      return weight ? [{ text, heading: false, rank: 5 - weight }] : []
    }
    if (!isText(line)) return []
    return sentencesOf(line).map((said) => {
      const text =
        said.length > MAX_SENTENCE_CHARS ? `${said.slice(0, MAX_SENTENCE_CHARS - 1)}…` : said
      const left = (edgeLeft.get(at) ?? 0) - text.length
      if (edgeLeft.has(at)) edgeLeft.set(at, left)
      const weight = weightOf(said)
      const rank = left >= 0 ? 1 : first ? 2 : weight ? 5 - weight : Infinity
      first = false
      return { text, heading: false, rank }
    })
  })
}

/** 답 하나의 기억 — whole 자까지는 그대로, 넘으면 PRIOR_ANSWER_CHARS 안으로 줄인 것. */
export function rememberAnswer(answer: string, whole: number = PRIOR_ANSWER_CHARS): string {
  if (answer.length <= whole) return answer
  const mark = MARK[/[가-힣]/.test(answer.slice(0, 500)) ? 'ko' : 'en']
  const pieces = piecesOf(answer)
  const kept = new Set<Piece>()
  let room = PRIOR_ANSWER_CHARS - mark.length - 1
  for (const rank of [0, 1, 2, 3, 4])
    for (const piece of pieces) {
      // 사이의 빈칸이나 줄바꿈 몫까지.
      const size = piece.text.length + 2
      if (piece.rank !== rank || size > room) continue
      kept.add(piece)
      room -= size
    }
  const text = pieces
    .filter((p) => kept.has(p))
    .reduce((out, p, i, all) => {
      const gap = !i ? '' : p.heading || all[i - 1].heading ? '\n' : ' '
      return out + gap + p.text
    }, '')
  return `${mark}\n${text}`
}

/** 지난 대화에서 우리 답만 줄인다 — 묻는 사람의 말은 그대로. long 이 아니면 오늘까지의 자르는 길이를 넘은 답만. */
export function rememberAnswers<T extends { role: string; content: string }>(
  turns: readonly T[],
  { long }: { long: boolean }
): T[] {
  const whole = long ? PRIOR_ANSWER_CHARS : MAX_PRIOR_TURN_CHARS
  return turns.map((turn) =>
    turn.role === 'assistant' && typeof turn.content === 'string'
      ? { ...turn, content: rememberAnswer(turn.content, whole) }
      : turn
  )
}
