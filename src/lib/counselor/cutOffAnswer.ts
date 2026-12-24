// An answer that did not reach its end, seen from the browser — shared by the
// counselor for one person and the one for two. What it costs is decided on the
// server (src/lib/api/counselorTurn.ts); here is only what the member sees.

import type { StreamResult } from '@/lib/streaming'

/**
 * whole   — all of it is here
 * cut     — the server says that it broke off
 * unknown — the connection ended first; the server may still be writing, the
 *           result route knows more
 */
export type AnswerEnd = 'whole' | 'cut' | 'unknown'

export function answerEnd(
  result: Pick<StreamResult, 'content' | 'success' | 'truncated' | 'serverEnd'>,
  response?: Pick<Response, 'headers'>
): AnswerEnd {
  // Fixed texts of the server (help lines, safety) come without the closing marker.
  if (response?.headers?.get('x-counselor-fallback') === '1') return 'whole'
  const end = result.serverEnd
  if (end && end.error !== 'still_running') return end.incomplete ? 'cut' : 'whole'
  return !end && result.success && !result.truncated && result.content ? 'whole' : 'unknown'
}

/** Put into an error text when the server has said that the member paid nothing. */
export const NO_CREDIT_USED = 'NO_CREDIT_USED'

/** A failed request that cost nothing: the server has said so, or refused it before the charge. */
export const nothingWasPaid = (message: string): boolean =>
  message.includes(NO_CREDIT_USED) || /API_ERROR:4\d\d|Failed \(4\d\d\)/.test(message)

/** What a try without a full answer has cost. `onlyFull`: true whatever became of it. */
export const COST_NOTE = {
  en: { free: 'No credit was used.', onlyFull: 'You only pay for a full answer.' },
  ko: { free: '크레딧은 쓰지 않았어요.', onlyFull: '크레딧은 끝까지 온 답변에만 들어요.' },
} as const

const NOTE = {
  en: {
    cut: 'This answer was cut off.',
    empty: 'This answer did not come through.',
    button: 'Try again',
  },
  ko: {
    cut: '답변이 끊겼어요.',
    empty: '답변이 오지 않았어요.',
    button: '다시 시도',
  },
} as const

/** The line below an answer that did not reach its end, and its button. */
export function cutOffNote(
  lang: 'ko' | 'en',
  message: { content: string; noCreditUsed?: boolean }
): { note: string; button: string } {
  const t = NOTE[lang]
  const what = message.content.trim() ? t.cut : t.empty
  const cost = COST_NOTE[lang][message.noCreditUsed ? 'free' : 'onlyFull']
  return { note: `${what} ${cost}`, button: t.button }
}

/** On a question whose answer the server may still be writing; saved with the chat. */
export interface OpenTurn {
  /** Key of the turn: the result route and the charge know it by this. */
  id: string
  /** Who the question is about, as aboutKey() gives it. */
  about: string
  /** When it was asked, in milliseconds. */
  at: number
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
  id?: string
  incomplete?: boolean
  noCreditUsed?: boolean
  openTurn?: OpenTurn
}

const isUnfinished = (m: ChatMessage | undefined): boolean =>
  m?.role === 'assistant' && (m.incomplete === true || !m.content.trim())

/**
 * The messages at the end that belong to a turn about `userText` without a full
 * answer: the question, or the question and the part that came. Empty when the
 * chat does not end like that.
 */
export function unfinishedTurnAtEnd<T extends ChatMessage>(messages: T[], userText: string): T[] {
  const n = isUnfinished(messages[messages.length - 1]) ? 2 : 1
  const turn = messages.slice(-n)
  return turn[0]?.role === 'user' && turn[0].content.trim() === userText.trim() ? turn : []
}

/** Changes the unfinished answer to `userText` at the end of the chat, and nothing else. */
export function patchUnfinishedAnswer<T extends ChatMessage>(
  messages: T[],
  userText: string,
  patch: (answer: T) => T
): T[] {
  const turn = unfinishedTurnAtEnd(messages, userText)
  return turn.length === 2 ? [...messages.slice(0, -1), patch(turn[1])] : messages
}

/** Marks the question of the unfinished turn at the end, for a visit from another device. */
export function markOpenTurn<T extends ChatMessage>(
  messages: T[],
  userText: string,
  openTurn: OpenTurn
): T[] {
  const turn = unfinishedTurnAtEnd(messages, userText)
  if (turn.length === 0) return messages
  return [
    ...messages.slice(0, messages.length - turn.length),
    { ...turn[0], openTurn },
    ...turn.slice(1),
  ]
}

/** The outcome of this turn is known: its question is an ordinary one again. */
export function withoutOpenTurn<T extends ChatMessage>(messages: T[], id: string): T[] {
  if (!messages.some((m) => m.openTurn?.id === id)) return messages
  return messages.map((m) => (m.openTurn?.id === id ? { ...m, openTurn: undefined } : m))
}

/** The chat as the next request carries it: a turn without any answer is left out. */
export function withoutEmptyTurns<T extends ChatMessage>(messages: T[]): T[] {
  const empty = (m: T | undefined) => m?.role === 'assistant' && !m.content.trim()
  return messages.filter((m, i) => !empty(m) && !(m.role === 'user' && empty(messages[i + 1])))
}
