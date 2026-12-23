// src/lib/tarot/table/server.ts
//
// 예전 타로 라우트 두 곳(interpret-stream · followup)이 테이블이 보낸 요청에서만 부르는 것들.
// 스위치가 꺼져 있거나 "table" 필드가 없으면 tableRequestIn · tableReplyIn 이 null 이고, 라우트는
// 예전 길 그대로 간다. 크레딧 · 뽑기 키 · 환불 · 저장은 모두 라우트에 있다. 여기는 리더에게 줄 글만 만든다.

import type { CallClaudeOptions } from '@/lib/llm/claude'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import { findCardImageBySavedName } from '@/lib/tarot/cardNameIndex'
import { loadInkCardByNumber } from '@/lib/tarot/inkDeck/load'
import type { PromptCardInput } from '@/lib/tarot/promptBuild'
import { toldInWords } from './askBack'
import { tarotTableEnabled } from './flag'
import {
  readingRequest,
  readingRules,
  replyContext,
  replyRules,
  type PromptCard,
  type Told,
} from './prompt'
import {
  parseTableReply,
  parseTableRequest,
  typedText,
  type TableReply,
  type TableRequest,
} from './request'
import { seatsFor } from './seats'
import { isHeavy } from './topic'
import type { AskAnswer, TableLang } from './types'

export const tableRequestIn = (rawBody: unknown): TableRequest | null =>
  tarotTableEnabled() ? parseTableRequest(rawBody) : null

export const tableReplyIn = (rawBody: unknown): TableReply | null =>
  tarotTableEnabled() ? parseTableReply(rawBody) : null

/**
 * 카드마다 자리 이름을 붙인다. 자리는 질문과 장수만으로 정해지므로(seats.ts) 화면에 놓인 것과 언제나 같다.
 * 리더에게 주는 글 · 대체 문구 · 서버가 남기는 기록이 모두 이 이름을 쓴다.
 */
export function withSeats<T extends PromptCardInput>(cards: readonly T[], question: string): T[] {
  const seats = seatsFor(question, cards.length)
  return cards.map((card, i) => ({
    ...card,
    position: seats[i]?.name.en ?? `Card ${i + 1}`,
    positionKo: seats[i]?.name.ko ?? `${i + 1}번째 카드`,
  }))
}

/** 리딩 한 번에 허용하는 토큰. 한국어 카드 한 장이 400~500 이라 600 이면 끊기지 않는다. */
export const tableMaxTokens = (cardCount: number): number => 1200 + cardCount * 600

const KEYWORDS_PER_CARD = 4

async function promptCard(card: PromptCardInput, lang: TableLang): Promise<PromptCard> {
  const ink = await loadInkCardByNumber(findCardImageBySavedName(card, 0).id)
  const ko = lang === 'ko'
  const keywords = (ko && card.keywordsKo?.length ? card.keywordsKo : card.keywords) ?? []
  return {
    seat: (ko && card.positionKo ? card.positionKo : card.position) ?? '',
    name: card.name,
    nameKo: card.nameKo,
    isReversed: card.isReversed,
    keywords: keywords.slice(0, KEYWORDS_PER_CARD),
    picture: ink?.alt[lang] ?? null,
    spots: ink ? Object.keys(ink.spots) : [],
  }
}

const promptCards = (cards: readonly PromptCardInput[], lang: TableLang): Promise<PromptCard[]> =>
  Promise.all(cards.map((card) => promptCard(card, lang)))

/** 되묻는 질문의 답을 리더가 읽을 말로. 직접 쓴 답은 질문과 같은 정리를 거친다. */
function toldLine(answer: AskAnswer | null, lang: TableLang): Told | null {
  const words = answer && toldInWords(answer, lang)
  return words && { asked: words.asked, told: sanitizeForXmlTagBoundary(words.told) }
}

interface Asked {
  readonly language: TableLang
  /** 자리 이름까지 붙은 카드. */
  readonly cards: readonly PromptCardInput[]
  /** 처음에 물은 것. 라우트가 정리(sanitizeForXmlTagBoundary)해서 넘긴다. */
  readonly userQuestion: string
}

export interface TablePromptInput extends Asked {
  readonly told: AskAnswer | null
  readonly callerName: string | null
}

export async function buildTablePrompts(
  input: TablePromptInput
): Promise<{ systemPrompt: string; userPrompt: string }> {
  const { language, userQuestion, told } = input
  return {
    systemPrompt: readingRules(language),
    userPrompt: readingRequest({
      lang: language,
      cards: await promptCards(input.cards, language),
      question: userQuestion,
      told: toldLine(told, language),
      name: input.callerName,
      heavy: isHeavy(typedText(userQuestion, told)),
    }),
  }
}

export interface TableReplyInput extends Asked {
  readonly reply: TableReply
  /** 답과 마무리. 역시 라우트가 정리해서 넘긴다. */
  readonly overall: string
  /** 손님이 방금 한 말. */
  readonly said: string
  readonly mirrorUserLanguage: boolean
}

/** followup 라우트가 callClaude 에 덮어쓰는 것 — 새 규칙, 지금까지의 리딩, 모델 정책과 길이. */
export async function tableReplyCall(input: TableReplyInput) {
  const { language, reply } = input
  return {
    systemPrompt: replyRules(language, { mirrorUserLanguage: input.mirrorUserLanguage }),
    cachedUserContext: replyContext({
      lang: language,
      cards: await promptCards(input.cards, language),
      said: reply.texts.map(sanitizeForXmlTagBoundary),
      question: input.userQuestion,
      told: toldLine(reply.told, language),
      overall: input.overall,
      advice: sanitizeForXmlTagBoundary(reply.advice),
      ask: sanitizeForXmlTagBoundary(reply.ask),
    }),
    userPrompt: input.said,
    feature: 'tarot.table.followup',
    maxTokens: 1000,
    label: 'tarot-table-followup',
  } satisfies Partial<CallClaudeOptions>
}
