// src/lib/tarot/table/api.ts
//
// 화면이 서버에 부탁하는 일 전부. 화면은 이 인터페이스만 알고, 진짜 요청(client.ts)과
// 시험용 가짜(tests/fixtures/tarotTable.ts)를 똑같이 쓴다.

import type { DealProblem, RefundState } from './machine'
import type { TableStreamEvent } from './stream'
import type {
  AskAnswer,
  DrawnCard,
  Pair,
  Seat,
  TableAnswer,
  TableCount,
  TableLang,
  TableReading,
} from './types'

/** 장수마다 예전 스프레드 하나. 값과 카드 수 확인은 서버가 이 id 로 한다. */
export const TABLE_CATEGORY = 'general-insight'
export const TABLE_SPREADS: Record<TableCount, { readonly id: string; readonly title: Pair }> = {
  1: { id: 'quick-reading', title: { en: '1-Card Reading', ko: '1장 리딩' } },
  3: { id: 'past-present-future', title: { en: '3-Card Reading', ko: '3장 리딩' } },
  5: { id: 'general-cross', title: { en: '5-Card Reading', ko: '5장 리딩' } },
  7: { id: 'celtic-cross', title: { en: '7-Card Reading', ko: '7장 리딩' } },
}

export type DealResult =
  | { readonly ok: true; readonly cards: readonly DrawnCard[]; readonly drawKey: string }
  | { readonly ok: false; readonly problem: DealProblem }

export interface ReadRequest {
  readonly turnId: string
  readonly drawKey: string
  readonly question: string
  readonly told: AskAnswer | null
  readonly count: TableCount
  readonly cards: readonly DrawnCard[]
  readonly uiLang: TableLang
}

/** 이미 청한 리딩을 되찾는다. 어떤 경우에도 값이 쓰이지 않는다. */
export interface RecoverRequest {
  readonly turnId: string
  readonly drawKey: string
  readonly count: TableCount
  /** 처음 청한 때(ms). 서버가 아직 쓰고 있을 수 있는 동안에만 기다린다. */
  readonly askedAt: number
}

export interface ReadListener {
  /** 글자가 오는 대로. */
  event(event: TableStreamEvent): void
  /** 서버가 정한 저장 id. 글보다 먼저 온다 — 끊겨도 같은 줄에 저장하려고 바로 넘긴다. */
  readingId(id: string): void
}

export type ReadResult =
  | { readonly kind: 'done' }
  /** 서버의 위기 확인에 걸렸다. 크레딧은 쓰이지 않았다. */
  | { readonly kind: 'care' }
  | { readonly kind: 'failed'; readonly refund: RefundState; readonly problem: DealProblem }

export interface Exchange {
  readonly said: string
  readonly answer: string
}

export interface ReplyRequest {
  readonly readingId: string | null
  readonly question: string
  /** 되묻는 질문에 한 답. */
  readonly told: AskAnswer | null
  readonly count: TableCount
  readonly cards: readonly DrawnCard[]
  readonly seats: readonly Seat[]
  /** 카드마다 화면에 나간 글. */
  readonly texts: readonly string[]
  readonly answer: TableAnswer
  /** 이미 주고받은 말, 오래된 것부터. */
  readonly before: readonly Exchange[]
  readonly said: string
  readonly uiLang: TableLang
}

export type ReplyResult =
  | { readonly kind: 'done'; readonly answer: string }
  | { readonly kind: 'care' }
  | {
      readonly kind: 'failed'
      readonly refund: RefundState
      readonly problem: DealProblem
      /** 서버의 답을 아예 못 받았다 — 쓰였는지 모르므로 다시 보낼 때 같은 key 를 써야 한다. */
      readonly lost: boolean
    }

export interface SaveRequest {
  readonly readingId: string | null
  readonly question: string
  readonly count: TableCount
  readonly cards: readonly DrawnCard[]
  readonly reading: TableReading
  readonly uiLang: TableLang
}

export interface TableApi {
  /** 서버가 카드를 뽑는다. 값은 아직 쓰이지 않는다. */
  deal(req: { readonly question: string; readonly count: TableCount }): Promise<DealResult>
  /** 리딩 한 번(크레딧이 쓰인다). 끊기면 스스로 recover 를 해 보고 나서 실패를 말한다. */
  read(req: ReadRequest, on: ReadListener): Promise<ReadResult>
  /** 끊긴 리딩을 되찾는다. 서버에 없으면 null. */
  recover(req: RecoverRequest): Promise<TableReading | null>
  /**
   * 리더의 질문에 답한다(1크레딧). 같은 key 와 같은 글이면 두 번 쓰이지 않는다. 대신 환불도 key 하나에
   * 한 번뿐이라, 서버가 실패라고 답한 뒤에는 새 key 로 보내야 한다(lost 일 때만 같은 key).
   */
  reply(req: ReplyRequest, key: string): Promise<ReplyResult>
  /** 예전 저장 요청 그대로. 저장된 id, 실패면 null. 주고받은 말은 followup 서버가 그 줄에 붙인다. */
  save(req: SaveRequest): Promise<string | null>
}
