// src/lib/tarot/inkDeck/ids.ts
//
// 앱 덱의 카드 번호(0..77, tarot-deck 의 Card.id) ↔ 잉크 카드 파일 이름(m0, w10 …).

import type { InkFaceId } from './types'

export const TAROT_DECK_SIZE = 78

/** 덱 데이터의 번호 순서 — 메이저 22장 다음에 완드 · 컵 · 소드 · 펜타클이 14장씩. */
const SUITS = ['w', 'c', 's', 'p'] as const
const MAJORS = 22
const PER_SUIT = 14

export function inkIdOf(cardId: number): InkFaceId | null {
  if (!Number.isInteger(cardId) || cardId < 0 || cardId >= TAROT_DECK_SIZE) return null
  if (cardId < MAJORS) return `m${cardId}` as InkFaceId
  const rest = cardId - MAJORS
  return `${SUITS[Math.floor(rest / PER_SUIT)]}${(rest % PER_SUIT) + 1}` as InkFaceId
}

export function cardIdOf(inkId: string): number | null {
  const m = /^([mwcsp])(\d{1,2})$/.exec(inkId)
  if (!m) return null
  const n = Number(m[2])
  if (String(n) !== m[2]) return null
  if (m[1] === 'm') return n < MAJORS ? n : null
  if (n < 1 || n > PER_SUIT) return null
  return MAJORS + SUITS.indexOf(m[1] as (typeof SUITS)[number]) * PER_SUIT + (n - 1)
}
