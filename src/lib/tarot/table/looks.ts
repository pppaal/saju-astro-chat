// src/lib/tarot/table/looks.ts
//
// 본문에서 눌러 볼 수 있는 말을 찾는다: 그림의 한 곳(빨간 동그라미)과 상 위의 다른 카드 이름.
// 글을 고치지 않는다 — 찾은 자리에서 자르기만 하므로 조각을 이으면 원래 글이다.

import type { Look } from './types'

export interface TextPiece {
  readonly text: string
  /** 누르면 이 자리에 동그라미. */
  readonly spot?: string
  /** 누르면 상 위의 이 카드(0부터)를 보여 준다. */
  readonly card?: number
}

interface Mark {
  readonly at: number
  readonly end: number
  readonly spot?: string
  readonly card?: number
}

export function paragraphsOf(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p !== '')
}

function cut(text: string, marks: readonly Mark[]): TextPiece[] {
  const pieces: TextPiece[] = []
  let from = 0
  for (const m of [...marks].sort((a, b) => a.at - b.at)) {
    if (m.at < from) continue // 겹치면 먼저 나온 것만
    if (m.at > from) pieces.push({ text: text.slice(from, m.at) })
    const { at, end, ...what } = m
    pieces.push({ text: text.slice(at, end), ...what })
    from = end
  }
  if (from < text.length || pieces.length === 0) pieces.push({ text: text.slice(from) })
  return pieces
}

/** 리더가 "여기를 보라"고 한 말. 본문에 그대로 없으면 그 표시는 버린다. */
export function piecesWithLooks(text: string, looks: readonly Look[]): TextPiece[] {
  const marks: Mark[] = []
  for (const { spot, words } of looks) {
    const at = words ? text.indexOf(words) : -1
    if (at >= 0) marks.push({ at, end: at + words.length, spot })
  }
  return cut(text, marks)
}

/** 답 속에 나오는 카드 이름. 같은 카드는 처음 한 번만 누를 수 있게 한다. */
export function piecesWithCardNames(
  text: string,
  cards: ReadonlyArray<{ readonly name: string; readonly nameKo?: string }>
): TextPiece[] {
  const marks: Mark[] = []
  cards.forEach(({ name, nameKo }, card) => {
    const found = [name, nameKo]
      .filter((n): n is string => Boolean(n))
      .map((n) => ({ at: text.indexOf(n), length: n.length }))
      .filter((f) => f.at >= 0)
      .sort((a, b) => a.at - b.at)[0]
    if (found) marks.push({ at: found.at, end: found.at + found.length, card })
  })
  return cut(text, marks)
}
