// src/lib/tarot/table/server.ts
//
// 예전 타로 라우트 두 곳(interpret-stream · followup)이 테이블이 보낸 요청에서만 부르는 것들.
// 스위치가 꺼져 있거나 "table" 필드가 없으면 tableRequestIn · tableReplyIn 이 null 이고, 라우트는
// 예전 길 그대로 간다. 크레딧 · 뽑기 키 · 환불 · 저장은 모두 라우트에 있다. 여기는 리더에게 줄 글만 만든다.

import type { NextRequest } from 'next/server'
import { VIEWER_TZ_COOKIE } from '@/lib/datetime/dayBasisShared'
import type { CallClaudeOptions } from '@/lib/llm/claude'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import { findCardImageBySavedName } from '@/lib/tarot/cardNameIndex'
import { dailyDate, dailyZone } from '@/lib/tarot/dailyDate'
import { findCardBySavedName } from '@/lib/tarot/findCardByName'
import { loadInkCardByNumber } from '@/lib/tarot/inkDeck/load'
import type { PromptCardInput } from '@/lib/tarot/promptBuild'
import { toldInWords } from './askBack'
import { aroundToday } from './days'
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
import { isHeavy, isUneasyAtHome } from './topic'
import type { AskAnswer, TableLang } from './types'

export const tableRequestIn = (rawBody: unknown): TableRequest | null =>
  tarotTableEnabled() ? parseTableRequest(rawBody) : null

export const tableReplyIn = (rawBody: unknown): TableReply | null =>
  tarotTableEnabled() ? parseTableReply(rawBody) : null

/** 브라우저가 보낸 글이 프롬프트에 새 줄을 만들지 못하게. */
const oneLine = (text: string, max: number): string =>
  text.replace(/\s+/g, ' ').trim().slice(0, max)

/**
 * 서버에 보관한 카드가 없으면(30분) 브라우저가 보낸 이름이 온다. 우리 덱의 카드면 덱의 이름으로 바꾸고, 아니면
 * 한 줄로 줄인다 — 그런 카드에는 그림도 가리킬 자리도 없다(promptCard).
 */
function namedByDeck<T extends PromptCardInput>(card: T): T {
  const known = findCardImageBySavedName(card, 0)
  if (known.id >= 0) return { ...card, name: known.name, nameKo: known.nameKo }
  return { ...card, name: oneLine(card.name, 60), nameKo: undefined }
}

/** 이어지는 말에는 카드 이름과 방향만 온다. 새로 꺼낼 말이 있게 키워드를 덱에서 다시 채운다. */
function refilled<T extends PromptCardInput>(card: T): T {
  const known = findCardBySavedName(card, 0)
  if (known.id < 0) return namedByDeck(card)
  const { keywords } = card.isReversed ? known.reversed : known.upright
  return { ...card, name: known.name, nameKo: known.nameKo, keywords }
}

/**
 * 카드마다 자리 이름을 붙인다. 자리는 질문과 장수만으로 정해지므로(seats.ts) 화면에 놓인 것과 언제나 같다.
 * 리더에게 주는 글 · 대체 문구 · 서버가 남기는 기록이 모두 이 이름을 쓴다.
 */
export function withSeats<T extends PromptCardInput>(cards: readonly T[], question: string): T[] {
  const seats = seatsFor(question, cards.length)
  return cards.map((card, i) => ({
    ...namedByDeck(card),
    position: seats[i]?.name.en ?? `Card ${i + 1}`,
    positionKo: seats[i]?.name.ko ?? `${i + 1}번째 카드`,
  }))
}

/** 이 모델은 언제나 먼저 생각하고, 그 토큰도 아래 두 상한 안에서 나간다. 글이 쓸 자리 위에 이만큼을 더 둔다. */
const THINKING_TOKENS = 3500

/** 리딩 한 번에 허용하는 토큰. 한국어 카드 한 장이 400~500, 답과 마무리가 1,200 안팎이라 끊기지 않는다. */
export const tableMaxTokens = (cardCount: number): number =>
  1600 + cardCount * 600 + THINKING_TOKENS

/** 답장 한 번을 기다리는 시간. 생각하고 쓰느라 길면 40초쯤 걸린다. 한 번 다시 불러도 라우트의 180초 안이다. */
const REPLY_TIMEOUT_MS = 75_000

const KEYWORDS_PER_CARD = 4

async function promptCard(card: PromptCardInput, lang: TableLang): Promise<PromptCard> {
  const ink = await loadInkCardByNumber(findCardImageBySavedName(card, 0).id)
  const ko = lang === 'ko'
  return {
    seat: (ko && card.positionKo ? card.positionKo : card.position) ?? '',
    name: card.name,
    nameKo: card.nameKo,
    isReversed: card.isReversed,
    keywords: ko
      ? []
      : (card.keywords ?? []).slice(0, KEYWORDS_PER_CARD).map((word) => oneLine(word, 40)),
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

/** 손님이 있는 곳의 오늘(YYYY-MM-DD). 하루를 세는 방법은 오늘의 카드와 같다(dailyDate.ts). */
export const visitorToday = (
  req: Pick<NextRequest, 'headers' | 'cookies'>,
  lang: TableLang,
  now: Date = new Date()
): string =>
  dailyDate(
    dailyZone(
      {
        browserZone: req.headers.get('x-dp-tz'),
        cookieZone: req.cookies.get(VIEWER_TZ_COOKIE)?.value,
        ipZone: req.headers.get('x-vercel-ip-timezone'),
      },
      lang
    ),
    now
  )

interface Asked {
  readonly language: TableLang
  /** 손님이 있는 곳의 오늘(visitorToday). */
  readonly today: string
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
  const typed = typedText(userQuestion, told)
  return {
    systemPrompt: readingRules(language),
    userPrompt: readingRequest({
      lang: language,
      cards: await promptCards(input.cards, language),
      question: userQuestion,
      told: toldLine(told, language),
      name: input.callerName,
      heavy: isHeavy(typed),
      uneasy: isUneasyAtHome(typed),
      days: aroundToday(input.today, language),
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
      cards: await promptCards(input.cards.map(refilled), language),
      said: reply.texts.map(sanitizeForXmlTagBoundary),
      question: input.userQuestion,
      told: toldLine(reply.told, language),
      overall: input.overall,
      ask: sanitizeForXmlTagBoundary(reply.ask),
      days: aroundToday(input.today, language),
    }),
    userPrompt: input.said,
    feature: 'tarot.table.followup',
    maxTokens: 1500 + THINKING_TOKENS,
    timeoutMs: REPLY_TIMEOUT_MS,
    label: 'tarot-table-followup',
  } satisfies Partial<CallClaudeOptions>
}
