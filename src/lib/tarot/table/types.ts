// src/lib/tarot/table/types.ts
//
// 타로 테이블 전체가 같이 쓰는 말. 화면 · 서버 · 테스트가 이 파일만 보고 따로 만들 수 있어야 한다.

import type { Card, DrawnCard } from '@/lib/tarot/tarot.types'
import type { AppLocale } from '@/i18n/localeSwitch'

export type TableLang = AppLocale

/** 화면에 나가는 모든 문장은 ko/en 한 쌍이다. */
export interface Pair {
  readonly en: string
  readonly ko: string
}

export const say = (pair: Pair, lang: TableLang): string => pair[lang]

/** 한 자리에서 고를 수 있는 장수. 1·3장 = 1크레딧, 5·7장 = 2크레딧(tarotCreditCostFor 가 정한다). */
export const TABLE_COUNTS = [1, 3, 5, 7] as const
export type TableCount = (typeof TABLE_COUNTS)[number]

export const LIMITS = {
  question: 300,
  /** 되묻는 질문에 직접 쓴 답. */
  ownAnswer: 160,
  /** 되묻는 질문의 답이 요청에 실릴 때의 최대 길이. */
  context: 200,
  /** 리더의 마지막 질문에 대한 답. */
  reply: 300,
} as const

// ── 자리 ─────────────────────────────────────────────────────────────────────

export interface Seat {
  /** 자리 이름표의 코드 값. 한 번 펼친 자리 안에서 겹치지 않는다. */
  readonly id: string
  readonly name: Pair
  /** 카드를 고를 때 리더가 하는 말. "먼저 한 장, …" */
  readonly pick: Pair
}

// ── 뽑기 전에 되묻는 질문 하나 ─────────────────────────────────────────────────

export interface AskOption {
  /** 요청에는 문장이 아니라 이 값이 간다. */
  readonly id: string
  readonly label: Pair
  /** 고른 뒤 카드를 섞는 동안 리더가 하는 말. */
  readonly ack: Pair
}

export interface AskBack {
  readonly id: string
  readonly question: Pair
  readonly options: readonly AskOption[]
}

export type AskAnswer =
  | { readonly kind: 'option'; readonly askId: string; readonly optionId: string }
  | { readonly kind: 'own'; readonly askId: string; readonly text: string }
  | { readonly kind: 'skip'; readonly askId: string }

// ── 리딩 ─────────────────────────────────────────────────────────────────────

/**
 * 리더가 그림의 어디를 보라고 하는지. spot 은 그 카드의 자리 이름(좌표가 아니다), words 는 본문에
 * 그대로 들어 있는 말이다. 목록에 없는 자리면 동그라미를 그리지 않고 글만 보여 준다.
 */
export interface Look {
  readonly spot: string
  readonly words: string
}

export interface CardReading {
  /** 자리 이름. 예전 화면과 저장본이 읽는 그 필드다. */
  readonly position: string
  /** 카드 위에 크게 놓는 짧은 한 줄. 없으면 빈 문자열. */
  readonly title: string
  readonly looks: readonly Look[]
  /** 본문. 문단은 빈 줄로 나눈다. 표시 기호는 들어 있지 않다. */
  readonly interpretation: string
  /** 첫 카드에만: "Not quite" 를 눌렀을 때 이어지는 말. 없으면 빈 문자열. */
  readonly notQuite: string
}

export interface TableAnswer {
  /** 카드들이 어디로 기우는지 한 줄. */
  readonly headline: string
  /** 카드들을 잇는 이야기와 답. */
  readonly overall: string
  /** 답 끝의 마무리 두 벌 — 첫 카드에 "Sounds like me" / "Not quite" 라고 한 사람에게 하나씩. */
  readonly ifYes: string
  readonly ifNot: string
  /** 해 볼 일 하나. */
  readonly advice: string
  /** 리더가 되묻는 질문. */
  readonly ask: string
  /** 그 질문에 눌러서 답할 수 있는 짧은 말. */
  readonly replies: readonly string[]
  /** 공유 카드의 한 줄. */
  readonly hook: string
}

export interface TableReading {
  readonly cards: readonly CardReading[]
  readonly answer: TableAnswer
  /** 진짜 리딩이 아니라 서버의 대체 문구. 크레딧은 이미 돌려준 상태다. */
  readonly degraded: boolean
}

export type { DrawnCard }

/** 그림과 이름만 있으면 되는 곳(상 위의 카드 · 공유 그림)이 받는 카드. 뜻풀이는 화면까지 오지 않아도 된다. */
export interface FaceCard {
  readonly card: Pick<Card, 'id' | 'name' | 'nameKo'>
  readonly isReversed: boolean
}
