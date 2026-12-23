// src/lib/tarot/table/answerPage.ts
//
// 답 한 장을 나누는 규칙. 리더는 overall 하나로 쓰지만, 화면은 카드를 잇는 말(카드 줄 바로 밑)과 답을
// 따로 놓는다. 글은 고치지 않고 자르기만 한다.

import { paragraphsOf } from './looks'
import type { TableState } from './machine'
import type { FaceCard, TableAnswer } from './types'

/** 한 문단을 문장으로. 뒤가 소문자면 자르지 않는다("9 a.m. on Monday"). */
export const sentencesOf = (text: string): string[] =>
  text
    .replace(/([.!?…]["”’')]*)\s+(?=["“‘'(]?[A-Z0-9가-힣])/g, '$1\n')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '')

export interface AnswerParts {
  /** 카드들을 잇는 말, 한 줄에 한 문장. 나눌 수 없으면 비어 있고 전부 body 에 있다. */
  readonly thread: readonly string[]
  readonly headline: string
  readonly body: readonly string[]
  /** 해 볼 일: 크게 놓는 첫 문장과 나머지. */
  readonly act: { readonly first: string; readonly rest: string }
}

export function answerParts(
  {
    overall,
    headline,
    hook,
    advice,
  }: Pick<TableAnswer, 'overall' | 'headline' | 'hook' | 'advice'>,
  count: number
): AnswerParts {
  const paragraphs = paragraphsOf(overall)
  // 한 장짜리에는 이을 카드가 없고, 문단이 하나면 그게 곧 답이다.
  const threaded = count > 1 && paragraphs.length > 1
  const [first = '', ...rest] = sentencesOf(advice)
  return {
    thread: threaded ? sentencesOf(paragraphs[0]) : [],
    // 예전 리딩에는 headline 이 없다. 공유 카드의 한 줄이 같은 일을 한다.
    headline: headline || hook,
    body: threaded ? paragraphs.slice(1) : paragraphs,
    act: { first, rest: rest.join(' ') },
  }
}

/** 공유 그림에 고를 수 있는 카드. lines 는 그 그림에 넣을 한 줄, 쓰고 싶은 차례로. */
export interface ShareCard extends FaceCard {
  readonly lines: readonly string[]
}

/** 견줄 낱말. 한국어는 끝이 바뀌므로 첫 두 글자만 본다. */
const wordsOf = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z’']{4,}|[가-힣]{2,}/g) ?? []).map((word) =>
    /[가-힣]/.test(word) ? word.slice(0, 2) : word
  )

/**
 * 공유 그림의 카드들을 화면 차례(order)대로. 리더가 쓴 한 줄(hook)은 카드 하나의 이야기에서 나온다 — 낱말이
 * 가장 많이 겹치는 카드에 붙이고 그 카드를 먼저 보여 준다. 나머지 카드에는 그 카드의 제목을 쓴다.
 */
export function shareCards(
  {
    reading,
    drawn,
  }: {
    readonly reading: Pick<TableState['reading'], 'cards' | 'answer'>
    readonly drawn: readonly FaceCard[] | null
  },
  order: readonly number[]
): { readonly cards: readonly ShareCard[]; readonly first: number } {
  const { answer } = reading
  if (!answer || !drawn) return { cards: [], first: 0 }
  const line = answer.hook || answer.headline
  const words = new Set(wordsOf(line))
  const shared = order.map((i) => {
    const card = reading.cards[i]
    const said = new Set(wordsOf(`${card?.title} ${card?.interpretation}`))
    return [...words].filter((word) => said.has(word)).length
  })
  const first = shared.indexOf(Math.max(...shared))
  return {
    cards: order.map((i, at) => ({
      ...drawn[i],
      lines: at === first ? [line] : [reading.cards[i]?.title ?? '', line],
    })),
    first,
  }
}
