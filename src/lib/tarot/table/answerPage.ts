// src/lib/tarot/table/answerPage.ts
//
// 답 한 장을 나누는 규칙. 리더는 overall 하나로 쓰지만, 화면은 카드를 잇는 말(카드 줄 바로 밑)과 답을
// 따로 놓는다. 글은 고치지 않고 자르기만 한다.

import { toldInWords } from './askBack'
import { paragraphsOf } from './looks'
import type { TableState } from './machine'
import { typedText } from './request'
import { mayShare } from './topic'
import type { FaceCard, TableAnswer } from './types'

export interface AnswerParts {
  /** 카드 줄 바로 밑의 한 문단: 아직 못 들은 여는 말, 여는 말이 없는 리딩에서는 카드들을 잇는 첫 문단. */
  readonly thread: string
  /** 맨 위에 크게 놓는 한 줄. 답을 먼저 한 리딩(opening)에서는 비어 있다 — 답은 이미 들었다. */
  readonly headline: string
  readonly body: readonly string[]
}

export function answerParts(
  { opening, overall, hook }: Pick<TableAnswer, 'opening' | 'overall' | 'hook'>,
  count: number,
  openingHeard = true
): AnswerParts {
  const paragraphs = paragraphsOf(overall)
  const late = openingHeard ? '' : opening
  // 여는 말이 있으면 첫 문단도 그 뒤에 이어지는 같은 글이다. 한 장짜리에는 이을 카드가 없고, 문단이
  // 하나면 그게 곧 답이다.
  const threaded = !opening && count > 1 && paragraphs.length > 1
  return {
    thread: threaded ? paragraphs[0] : late,
    // 여는 말이 없는 예전 리딩에서는 공유 카드의 한 줄이 그 일을 한다.
    headline: opening ? '' : hook,
    body: threaded ? paragraphs.slice(1) : paragraphs,
  }
}

/** 문장의 끝: 마침표 다음에 빈칸이 온다. "$31.50" 의 점에서는 끝나지 않는다. */
const SENTENCE = /\S[\s\S]*?(?:[.!?…]+["'”’)]*(?=\s|$)|$)/g
/** 이보다 짧은 첫마디("Hi Rosa.")는 혼자 한 줄이 되지 못한다. */
const A_LINE = 16
const HEADLINE_MAX = 120

/** 글 머리에서 한 줄로 크게 놓을 만큼의 온전한 문장들. 첫 문장이 길면 그 문장 하나. */
function leadOf(text: string): string {
  let lead = ''
  for (const sentence of text.match(SENTENCE) ?? []) {
    const longer = lead ? `${lead} ${sentence}` : sentence
    if (lead.length >= A_LINE && longer.length > HEADLINE_MAX) break
    lead = longer
  }
  return lead
}

/** 도움을 받을 곳의 번호(988, 1366, 1-800-...). 다른 숫자여도 글이 조금 더 남을 뿐이다. */
const PHONE = /\d{3}/

/**
 * 간직하는 한 장에 놓는 말. 여는 말은 화면 하나를 다 채우기도 하므로 답이 되는 앞머리만 크게 놓고, 카드를 다 본
 * 다음에 한 말(무엇을 하면 좋은지)을 그 밑에 둔다. 전체는 저장된 리딩에 있다.
 * 도움을 받을 곳은 어느 글에 있든 빠지지 않는다. 카드를 내려놓은 리딩(ask 가 없다)과 떠난 사람 이야기(heavy)는
 * 줄이지 않는다 — 첫 문장이 가장 아픈 말일 수 있다.
 */
export function keptWords(
  { opening, overall, hook, ask }: TableAnswer,
  heavy: boolean
): {
  readonly headline: string
  readonly body: readonly string[]
} {
  const [first = '', ...others] = paragraphsOf(opening)
  if (!first) return { headline: hook, body: paragraphsOf(overall) }
  const headline = leadOf(first)
  const rest = [first.slice(headline.length).trim(), ...others].filter(Boolean)
  const whole = heavy || !ask || rest.some((paragraph) => PHONE.test(paragraph))
  return { headline, body: [...(whole ? rest : []), ...paragraphsOf(overall)] }
}

/** 공유할 그림을 권해도 되는 리딩인가. 리더가 카드를 내려놓았으면(ask 가 없으면) 권하지 않는다. */
export const offersPicture = ({
  question,
  told,
  replies,
  reading,
}: Pick<TableState, 'question' | 'told' | 'replies' | 'reading'>): boolean =>
  Boolean(reading.answer?.ask) &&
  [typedText(question, told), ...replies.map(({ said }) => said)].every(mayShare)

/** 공유 그림에 고를 수 있는 카드. lines 는 그 그림에 넣을 한 줄, 없으면 빈 목록. */
export interface ShareCard extends FaceCard {
  readonly lines: readonly string[]
}

/** 견줄 낱말. 한국어는 끝이 바뀌므로 첫 두 글자만 본다. */
const wordsOf = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z’']{4,}|[가-힣]{2,}/g) ?? []).map((word) =>
    /[가-힣]/.test(word) ? word.slice(0, 2) : word
  )

/** 대답에 흔해서 겹쳐도 그 사람 이야기가 아닌 낱말. */
const EVERYDAY = new Set(
  'know just that this them they what with have from like more really honestly 그냥 정말 솔직 답은'.split(
    ' '
  )
)

/**
 * 공유 그림의 카드들을 화면 차례(order)대로. 리더가 쓴 한 줄(hook)은 카드 하나의 이야기에서 나온다 — 낱말이
 * 가장 많이 겹치는 카드를 먼저 보여 준다.
 * 여는 말은 쓰지 않는다. 손님 혼자 보는 답이라 그 사람의 사정이 들어 있다. 뽑기 전에 들려준 말("Nervous",
 * "겁나요")을 되풀이하는 줄도 뺀다 — 리더에게만 한 말이다. 남는 줄이 없으면 그림에는 카드 이름이 들어간다.
 */
export function shareCards(
  {
    reading,
    drawn,
    told,
    readerLang,
  }: {
    readonly reading: Pick<TableState['reading'], 'cards' | 'answer'>
    readonly drawn: readonly FaceCard[] | null
  } & Pick<TableState, 'told' | 'readerLang'>,
  order: readonly number[]
): { readonly cards: readonly ShareCard[]; readonly first: number } {
  const { answer } = reading
  if (!answer || !drawn) return { cards: [], first: 0 }
  const line = answer.hook
  const words = new Set(wordsOf(line))
  const shared = order.map((i) => {
    const said = new Set(wordsOf(reading.cards[i]?.interpretation ?? ''))
    return [...words].filter((word) => said.has(word)).length
  })
  const first = shared.indexOf(Math.max(...shared))
  const confided = new Set(wordsOf(toldInWords(told, readerLang)?.told ?? ''))
  const canBeSeen = (text: string) =>
    text !== '' && !wordsOf(text).some((word) => confided.has(word) && !EVERYDAY.has(word))
  return {
    cards: order.map((i) => ({ ...drawn[i], lines: [line].filter(canBeSeen) })),
    first,
  }
}
