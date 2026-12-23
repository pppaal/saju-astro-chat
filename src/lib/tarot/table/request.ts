// src/lib/tarot/table/request.ts
//
// 테이블이 예전 요청(/api/tarot/interpret-stream · /followup)에 얹는 것은 "table" 필드 하나뿐이다.
// 예전 스키마는 모르는 키를 버리므로, 스위치가 꺼진 서버는 이 필드를 못 본 채 예전처럼 답한다.
// 서버와 화면이 같이 쓰는 모양이라 여기에는 서버 전용 코드를 두지 않는다.

import { askBackById } from './askBack'
import { LIMITS, type AskAnswer } from './types'

export interface TableBody {
  readonly v: 1
  /** 되묻는 질문의 id 와 답. 건너뛰었으면 셋 다 없다. */
  readonly askId?: string
  readonly optionId?: string
  readonly own?: string
}

export function toTableBody(told: AskAnswer | null): TableBody {
  if (!told || told.kind === 'skip') return { v: 1 }
  return told.kind === 'option'
    ? { v: 1, askId: told.askId, optionId: told.optionId }
    : { v: 1, askId: told.askId, own: told.text }
}

export interface TableRequest {
  /** 이상한 값이었으면 null — 리딩을 막지 않고 건너뛴 것으로 본다. */
  readonly told: AskAnswer | null
}

/** 요청 본문에서 테이블 부분만 꺼낸다. 테이블이 보낸 요청이 아니면 null. */
export function parseTableRequest(rawBody: unknown): TableRequest | null {
  const table = (rawBody as { table?: unknown } | null)?.table
  if (typeof table !== 'object' || table === null) return null
  const { v, askId, optionId, own } = table as Record<string, unknown>
  if (v !== 1) return null
  const ask = typeof askId === 'string' ? askBackById(askId) : null
  if (!ask) return { told: null }
  if (typeof optionId === 'string' && ask.options.some((o) => o.id === optionId)) {
    return { told: { kind: 'option', askId: ask.id, optionId } }
  }
  const text = typeof own === 'string' ? own.trim().slice(0, LIMITS.context) : ''
  return { told: text ? { kind: 'own', askId: ask.id, text } : null }
}

/** 이어지는 대화의 요청. followup 서버는 리딩을 다시 읽어 오지 않으므로 화면에 나간 글을 같이 보낸다. */
export interface TableReplyBody extends TableBody {
  /** 카드마다 리더가 한 말, 카드 순서. */
  readonly texts: readonly string[]
  readonly advice: string
  /** 리딩 끝에 리더가 되물은 질문. */
  readonly ask: string
}

export interface TableReply extends TableRequest {
  readonly texts: readonly string[]
  readonly advice: string
  readonly ask: string
}

const REPLY_LIMITS = { cards: 15, text: 1500, line: 600 } as const

const clip = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

/** parseTableRequest 처럼 이상한 값은 버리고 간다 — 이미 읽은 리딩에 대한 대화를 막지 않는다. */
export function parseTableReply(rawBody: unknown): TableReply | null {
  const request = parseTableRequest(rawBody)
  if (!request) return null
  const { texts, advice, ask } = (rawBody as { table: Record<string, unknown> }).table
  const list = Array.isArray(texts) ? texts.slice(0, REPLY_LIMITS.cards) : []
  return {
    ...request,
    texts: list.map((text) => clip(text, REPLY_LIMITS.text)),
    advice: clip(advice, REPLY_LIMITS.line),
    ask: clip(ask, REPLY_LIMITS.line),
  }
}

/** 위기 확인에 넣을 글 — 질문과, 직접 쓴 답이 있으면 그 답까지. */
export function typedText(question: string, told: AskAnswer | null): string {
  return told?.kind === 'own' ? `${question}\n${told.text}` : question
}
