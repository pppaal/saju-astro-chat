/**
 * pendingTurn — the question whose full answer has not come yet, kept in the
 * browser from the moment it is sent.
 *
 * The server goes on writing when the connection drops and keeps the answer
 * under `turnId`. With it a reloaded page finds that answer, and the same
 * question asked once more is the same turn instead of a second one.
 *
 * It lives as long as the server keeps the answer.
 */

export type PendingTurnKind = 'compat' | 'destiny'

export type PendingTurn = {
  turnId: string
  userText: string
  ts: number
  /** Whom the question is about (aboutKey); another person is another turn. */
  about?: string
  /** The question before it in the same chat, '' for the first one. */
  before?: string
}

const KEY = (kind: PendingTurnKind) =>
  kind === 'destiny' ? 'destinyCounselor:pendingTurn' : 'compatCounselor:pendingTurn'

/** REPLAY_RESULT_TTL_SEC of the server, in milliseconds. */
export const PENDING_TURN_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** A short mark for the people of a question. Birth data cannot be read from it. */
export function aboutKey(parts: readonly unknown[]): string {
  let hash = 0x811c9dc5
  for (const ch of JSON.stringify(parts)) {
    hash = Math.imul(hash ^ ch.codePointAt(0)!, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

export function readPendingTurn(kind: PendingTurnKind): PendingTurn | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(KEY(kind))
    if (!raw) return null
    const t = JSON.parse(raw) as PendingTurn
    if (!t?.turnId || typeof t.ts !== 'number') return null
    return t
  } catch {
    return null
  }
}

export function writePendingTurn(kind: PendingTurnKind, t: PendingTurn): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(KEY(kind), JSON.stringify(t))
  } catch {
    /* no room or private mode: the open page still knows the turn */
  }
}

export function clearPendingTurn(kind: PendingTurnKind): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY(kind))
  } catch {
    /* noop */
  }
}
