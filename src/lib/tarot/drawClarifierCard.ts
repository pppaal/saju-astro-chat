'use client'

// 클래리파이어 카드 — 상담 대화 중 한 장을 즉석에서 더 뽑아 직전 흐름에
// 보충 단서를 더한다. 운명상담사 / 궁합상담사 / 타로 followup 셋 다 동일
// 헬퍼를 쓴다. LLM 측 별도 엔드포인트 없이, 카드를 클라이언트가 뽑고
// 결과를 user 메시지(또는 systemHint)로 기존 채팅에 흘려보내는 방식이라
// 인프라 변경 없이 동작.
//
// 역방향 확률은 SSOT(TAROT_REVERSED_PROBABILITY)에서 가져온다 — 일반 뽑기·
// 데일리와 같은 비율을 한 곳에서 보장(흐름마다 비율 어긋나는 회귀 방지).

import tarotDeck from '@/lib/tarot/data'
import { TAROT_REVERSED_PROBABILITY } from '@/lib/tarot/reversedProbability'
import type { ClarifierCard } from './clarifierMessage'

export { buildClarifierUserMessage, type ClarifierCard } from './clarifierMessage'

// exclude — 이미 테이블에 깔린 카드 이름들(스프레드 + 앞서 뽑은 클래리파이어).
// 클래리파이어도 같은 리딩에 합류(followup 컨텍스트·TarotReading.clarifierCard 로
// 영속)하므로, 제외하지 않으면 The Fool 이 스프레드에도 뜨고 보충 카드로도 또
// 뜨는 물리 덱 불가능한 중복이 나온다. 제외 후보가 덱을 다 덮는 비정상 입력이면
// 안전하게 전체 덱으로 폴백(빈 배열 방지).
export function drawClarifierCard(exclude: string[] = []): ClarifierCard {
  const excludeSet = new Set(exclude)
  const pool = tarotDeck.filter((c) => !excludeSet.has(c.name))
  const deck = pool.length > 0 ? pool : tarotDeck
  const idx = Math.floor(Math.random() * deck.length)
  const card = deck[idx]
  return {
    name: card.name,
    nameKo: card.nameKo,
    image: card.image,
    isReversed: Math.random() < TAROT_REVERSED_PROBABILITY,
  }
}
