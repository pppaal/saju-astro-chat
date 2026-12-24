// One counselor question and what it costs — shared by the counselor for one
// person and the one for two.
//
// The rule: one full answer costs one credit, an answer that does not reach its
// end costs none, whatever the member does next (tries again, types the
// question once more, reloads, comes back later, leaves).
//
// How it is kept:
//   - Every try has its own key. Try 0 is the idempotency key of the request;
//     when a try was given back, the next request with the same key is try 1,
//     and so on. Claim, charge, refund and stored answer all hang on that key,
//     so a new try is a new charge and each charge is given back at most once.
//   - An answer that breaks off is given back before its last frame is sent.
//   - A server that stops in between leaves a charge without an end; the credit
//     ledger shows it (settleTurnCharges) and it goes back with the next
//     question, the next look at the result, or the nightly job.
//   - A second request for a try that is still being written waits for that
//     answer instead of asking for another one.
//   - A whole answer is in the saved chat (saveFinishedTurn) and stays readable
//     here for a week, so whoever comes back finds the answer that was paid.
//   - Nobody is locked out. After a few long parts of one day that cost nothing,
//     an answer is shown when it is whole (`hold`), and is paid then.

import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { FinalFrame, AnswerCut } from '@/lib/llm/claudeSSE'
import { prisma } from '@/lib/db/prisma'
import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import {
  finishedKey,
  isCharged,
  markTurnFinished,
  settleTurnCharges,
  TURN_OVER_AFTER_MS,
  TURN_REFUND_REASON,
  type TurnLedger,
} from '@/lib/credits/turnCharges'
import { COST_NOTE } from '@/lib/counselor/cutOffAnswer'
import { logger } from '@/lib/logger'
import {
  makeReplayCacheKeys,
  REPLAY_RESULT_TTL_SEC,
  streamCachedAnswer,
} from './counselorReplayCache'
import type { IdempotencyStore } from './idempotency'

type Lang = 'ko' | 'en'

/** One try at one answer. */
export interface TurnTry {
  /** Claim, charge, refund and stored answer of this try. */
  key: string
  n: number
  /** false when the request had no idempotency key: there is nothing to claim. */
  shared: boolean
  /** The charge of this try is in the ledger already: the reply to it was lost. */
  charged?: boolean
  /** The answer is shown when it is whole, and not word by word. */
  hold: boolean
}

export type OpenedTurn =
  | { kind: 'write'; attempt: TurnTry }
  /** The answer exists or is being written: this response carries it. */
  | { kind: 'answer'; response: Response }
  /** No answer now; the response says why. This request charged nothing. */
  | { kind: 'refused'; response: Response }

/** How one answer ended. `whole` is paid, everything else is given back. */
export interface JudgedAnswer {
  whole: boolean
  /** Goes below the answer, for an answer that reached the longest length. */
  note: string
  reason: string
}

const MAX_TRIES = 30
/** After this many long parts in 24 hours that cost nothing, answers are shown when they are whole. */
const FREE_PARTS_A_DAY = 3
/** A cut by our own time limit counts as "longest length" from here on (characters). */
const LONG_ANSWER_CHARS = 12_000
/** A part from here on is worth reading by itself (characters). */
const LONG_PART_CHARS = 1_500
const GIVE_BACK_WAITS_MS = [0, 300, 1_200]
const FOLLOW_WAITS_MS = [300, 700, 1_000]
const FOLLOW_WAIT_MS = 2_000
const RECORD_FOLLOWS_MS = 1_500
const HEARTBEAT_EVERY_MS = 10_000
/** Room to save and to give back before the platform ends the function. */
const TIDY_UP_MS = 8_000

const LONGEST: Record<Lang, string> = {
  en: 'This is as long as one answer can be. Ask me to go on and I will pick up from here. That counts as a new question.',
  ko: '한 번에 드릴 수 있는 답은 여기까지예요. 이어서 듣고 싶으면 계속해 달라고 말해 주세요. 새 질문 하나로 세요.',
}
const UNAVAILABLE: Record<Lang, string> = {
  en: `We could not reach your credits just now. ${COST_NOTE.en.onlyFull} Please try again in a minute.`,
  ko: `지금 크레딧을 확인할 수 없어요. ${COST_NOTE.ko.onlyFull} 잠시 후 다시 시도해 주세요.`,
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The body is complete when only the list of next questions behind it was cut. */
const bodyIsComplete = (text: string): boolean => {
  const at = text.search(/\|\|(?:FOLLOWUP\|\||F?O?L?L?O?W?U?P?\|?$)/)
  return at > 0 && text.slice(0, at).trim() !== ''
}

/** Whole or broken off: decides if the answer is paid, and what is said below it. */
export function judgeAnswer(text: string, cause: AnswerCut | undefined, lang: Lang): JudgedAnswer {
  const whole = { whole: true, note: '', reason: '' }
  if (!cause || bodyIsComplete(text)) return whole
  if (cause === 'length' || (cause === 'time' && text.length >= LONG_ANSWER_CHARS)) {
    return { ...whole, note: `\n\n${LONGEST[lang]}` }
  }
  const { stopped, timeUp, cutOff } = TURN_REFUND_REASON
  const long = text.trim().length >= LONG_PART_CHARS
  return {
    whole: false,
    note: '',
    reason: cause === 'refused' ? stopped : cause === 'time' && long ? timeUp : cutOff,
  }
}

/** What the result route says about a turn. */
export type TurnState =
  | { ready: true; content: string }
  | { ready: false }
  | { ready: false; broken: true; content: string; noCreditUsed?: true }

interface BrokenRecord {
  content: string
  noCreditUsed: boolean
}

/** Name in the cache keys: the counselor for one person, and the one for two. */
type TurnNamespace = 'counselor' | 'compat'

/** What the cache and the ledger know about the turns of one counselor. */
function turnRecords(namespace: TurnNamespace) {
  const { turnResultKey, replayResultKey } = makeReplayCacheKeys(namespace)
  const brokenKey = (tryKey: string) => `${namespace}:turn-broken:${tryKey}`
  const startedKey = (userId: string, turnRef: string, n: number) =>
    `${namespace}:turn-started:${userId}:${turnRef}:${n}`

  // Every record is written once and never changed: cacheGet may serve a copy.
  const put = async (key: string, value: unknown): Promise<void> => {
    try {
      await cacheSet(key, value, REPLAY_RESULT_TTL_SEC)
    } catch {
      /* the answer still reaches the member over the open connection */
    }
  }
  const read = async <T>(key: string): Promise<T | null> => {
    try {
      return await cacheGet<T>(key)
    } catch {
      return null
    }
  }
  const settle = async (userId: string, over?: string): Promise<TurnLedger | null> => {
    try {
      return await settleTurnCharges({ userId, over })
    } catch (err) {
      logger.warn(`[${namespace}/turn] ledger not readable`, { err })
      return null
    }
  }
  return { turnResultKey, replayResultKey, brokenKey, startedKey, put, read, settle }
}

export function createCounselorTurns(config: {
  namespace: TurnNamespace
  /** `maxDuration` of the route, in seconds. */
  maxDurationSec: number
  store: Pick<IdempotencyStore, 'claim' | 'release'>
}) {
  const { namespace, store } = config
  const { turnResultKey, replayResultKey, brokenKey, startedKey, put, read, settle } =
    turnRecords(namespace)

  const readAnswer = async (tryKey: string): Promise<string | null> => {
    const text = await read<string>(replayResultKey(tryKey))
    return typeof text === 'string' && text.trim() !== '' ? text : null
  }

  /** Claims, refunds and finished marks among these keys, with their time. null = not readable. */
  const readRows = async (keys: string[]): Promise<Map<string, number> | null> => {
    try {
      const rows = await prisma.requestIdempotencyLog.findMany({
        where: { scopedKey: { in: keys } },
        select: { scopedKey: true, createdAt: true },
      })
      return new Map(rows.map((r) => [r.scopedKey, r.createdAt.getTime()]))
    } catch (err) {
      logger.warn(`[${namespace}/turn] claims not readable`, { err })
      return null
    }
  }

  /** When the AI service has to stop writing so that everything can be tidied up in time. */
  const writeUntil = (startedAt: number) => startedAt + config.maxDurationSec * 1000 - TIDY_UP_MS

  /**
   * Where this question stands: a new try to write, or an answer that is there
   * already. Gives back what is still owed to the member from earlier.
   */
  async function open(turn: {
    userId: string
    /** Idempotency key of the request, or null. */
    idemKey: string | null
    lang: Lang
    startedAt: number
    /** The answer to this question in the saved chat, if it is there. */
    savedText?: () => Promise<string | null>
  }): Promise<OpenedTurn> {
    const { userId, idemKey, lang } = turn
    const tryKeys = idemKey
      ? Array.from({ length: MAX_TRIES }, (_, n) => (n === 0 ? idemKey : `${idemKey}:r${n}`))
      : []
    // What is kept about one try outside the database.
    const recordsOf = (key: string) =>
      Promise.all([readAnswer(key), read<BrokenRecord>(brokenKey(key))])
    const [ledger, rows, firstRecords] = await Promise.all([
      settle(userId),
      idemKey ? readRows(tryKeys.flatMap((k) => [k, `refund:${k}`, finishedKey(k)])) : null,
      idemKey ? recordsOf(idemKey) : null,
    ])
    const hold = (ledger?.freePartsToday ?? 0) >= FREE_PARTS_A_DAY
    const alone = (n: number): OpenedTurn => ({
      kind: 'write',
      attempt: { key: `${namespace}:once:${userId}:${randomUUID()}`, n, shared: false, hold },
    })
    const stored = (text: string): OpenedTurn => {
      logger.info(`[${namespace}/turn] stored answer`, { userId })
      return { kind: 'answer', response: streamCachedAnswer(text, { 'X-Counselor-Replay': '1' }) }
    }
    if (!idemKey) return alone(0)

    // Not readable: go on with the first try, its claim decides.
    const at = rows ?? new Map<string, number>()
    const now = Date.now()
    for (let n = 0; n < MAX_TRIES; n += 1) {
      const key = tryKeys[n]
      if (ledger?.givenBack.has(key) || at.has(`refund:${key}`)) continue
      const [text, broken] = (n === 0 && firstRecords) || (await recordsOf(key))
      if (text) return stored(text)
      const claimedAt = at.get(key)
      const finished = at.has(finishedKey(key))
      if (claimedAt === undefined && !finished && !broken) {
        const charged = ledger?.open.has(key) === true
        return { kind: 'write', attempt: { key, n, shared: true, charged, hold } }
      }
      if (finished) {
        const saved = await turn.savedText?.()
        if (saved) return stored(saved)
      }
      const over = finished || broken !== null || now - (claimedAt ?? 0) > TURN_OVER_AFTER_MS
      if (!over) return { kind: 'answer', response: follow(key, turn.startedAt) }
      // Over, and no text to show for it: its credit goes back, the next try is a new one.
      const after = await settle(userId, key)
      if (!after || after.owed.has(key)) {
        return {
          kind: 'refused',
          response: NextResponse.json(
            { error: 'charge_failed', message: UNAVAILABLE[lang] },
            { status: 503 }
          ),
        }
      }
    }
    return alone(MAX_TRIES)
  }

  /**
   * Claims the try and charges for it. `taken`: another request has it, use
   * follow(). `failed` and `no_credits` leave neither a claim nor a charge
   * behind. `unclear`: the ledger could not be read after a failed charge; a
   * charge that is there after all pays for the next request of this try.
   */
  async function pay(
    attempt: TurnTry,
    member: { userId: string; turnRef: string },
    charge: (turnKey: string) => Promise<{ success: boolean }>
  ): Promise<'paid' | 'taken' | 'no_credits' | 'failed' | 'unclear'> {
    if (attempt.shared && !(await store.claim(attempt.key))) return 'taken'
    let charged: { success: boolean }
    try {
      charged = attempt.charged ? { success: true } : await charge(attempt.key)
    } catch (err) {
      logger.warn(`[${namespace}/turn] charge failed`, { err })
      const written = await isCharged(member.userId, attempt.key)
      if (written !== true) {
        if (attempt.shared) await store.release(attempt.key)
        return written === false ? 'failed' : 'unclear'
      }
      charged = { success: true }
    }
    if (!charged.success) {
      if (attempt.shared) await store.release(attempt.key)
      return 'no_credits'
    }
    if (member.turnRef) {
      await put(startedKey(member.userId, member.turnRef, attempt.n), {
        key: attempt.key,
        at: Date.now(),
      })
    }
    return 'paid'
  }

  /** The answer reached its end: keep it, and close its charge. */
  async function finish(
    attempt: TurnTry,
    member: { userId: string; turnRef: string },
    text: string
  ): Promise<void> {
    // The text first: a finished answer without a text counts as lost.
    await Promise.all([
      put(replayResultKey(attempt.key), text),
      member.turnRef ? put(turnResultKey(member.userId, member.turnRef), text) : undefined,
    ])
    await markTurnFinished(attempt.key)
  }

  /**
   * The answer did not reach its end: its credit goes back, the part that came
   * is kept for the member. `refund` is true when nothing is left to pay.
   */
  async function giveBack(
    attempt: TurnTry,
    part: string,
    refund: () => Promise<boolean>
  ): Promise<FinalFrame> {
    const shown = attempt.hold ? '' : part
    let back = false
    for (const ms of GIVE_BACK_WAITS_MS) {
      if (ms > 0) await wait(ms)
      back = await refund()
      if (back) break
    }
    if (!back) logger.error(`[${namespace}/turn] credit still owed`, { turnKey: attempt.key })
    await put(brokenKey(attempt.key), { content: shown, noCreditUsed: back } satisfies BrokenRecord)
    return {
      ...(shown.trim() ? { incomplete: true } : {}),
      ...(back ? { noCreditUsed: true } : {}),
    }
  }

  /** The end of a try that another request is writing. */
  type Followed = { text: string; frame: object } | null
  const ended = async (key: string): Promise<Followed> => {
    const text = await readAnswer(key)
    if (text) return { text, frame: {} }
    const broken = await read<BrokenRecord>(brokenKey(key))
    if (!broken) return null
    return {
      text: broken.content,
      frame: {
        ...(broken.content ? { incomplete: true } : { error: 'empty_response' }),
        ...(broken.noCreditUsed ? { noCreditUsed: true } : {}),
      },
    }
  }
  const look = async (key: string, askDb: boolean): Promise<Followed> => {
    const end = await ended(key)
    if (end || !askDb) return end
    const rows = await readRows([key, `refund:${key}`])
    if (!rows) return null
    const nothing = { text: '', frame: { error: 'empty_response' } }
    // The other request could not charge and let go of the claim.
    if (!rows.has(key)) return nothing
    if (!rows.has(`refund:${key}`)) return null
    // Being given back at this moment: its record follows at once.
    await wait(RECORD_FOLLOWS_MS)
    return (await ended(key)) ?? nothing
  }

  /** Waits for the answer that another request of the same try is writing, and passes it on. */
  function follow(key: string, startedAt: number): Response {
    const encoder = new TextEncoder()
    let gone = false
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (line: string) => {
          if (gone) return
          try {
            controller.enqueue(encoder.encode(line))
          } catch {
            gone = true
          }
        }
        const until = writeUntil(startedAt)
        let end: Followed = null
        let spoke = 0
        for (let i = 0; !gone && !end && Date.now() < until; i += 1) {
          if (Date.now() - spoke >= HEARTBEAT_EVERY_MS) {
            spoke = Date.now()
            send(`: hb ${spoke}\n\n`)
          }
          end = await look(key, i % 3 === 2)
          if (!end) await wait(FOLLOW_WAITS_MS[i] ?? FOLLOW_WAIT_MS)
        }
        if (end?.text) send(`data: ${JSON.stringify({ content: end.text, done: false })}\n\n`)
        // Nothing yet: the client goes on asking the result route.
        const last = end ? end.frame : { error: 'still_running' }
        send(`data: ${JSON.stringify({ content: '', done: true, ...last })}\n\n`)
        try {
          controller.close()
        } catch {
          /* closed by cancel() */
        }
      },
      cancel() {
        gone = true
      },
    })
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'X-Counselor-Replay': '1',
      },
    })
  }

  return { open, pay, follow, finish, giveBack, writeUntil }
}

/** What became of a turn, for a member who lost the connection and is back. */
export async function turnState(
  namespace: TurnNamespace,
  userId: string,
  turnRef: string
): Promise<TurnState> {
  const { turnResultKey, brokenKey, startedKey, read, settle } = turnRecords(namespace)
  const content = await read<string>(turnResultKey(userId, turnRef))
  if (typeof content === 'string' && content.length > 0) return { ready: true, content }

  let last: { key: string; at: number } | null = null
  for (let n = 0; n <= MAX_TRIES; n += 1) {
    const started: { key: string; at: number } | null = await read(startedKey(userId, turnRef, n))
    if (!started) break
    last = started
  }
  if (!last) return { ready: false }

  const broken = await read<BrokenRecord>(brokenKey(last.key))
  let noCreditUsed = broken?.noCreditUsed === true
  const over = Date.now() - last.at > TURN_OVER_AFTER_MS
  if (over && !noCreditUsed) {
    const ledger = await settle(userId)
    noCreditUsed = ledger?.givenBack.has(last.key) === true
    if (!broken && !noCreditUsed && !ledger?.owed.has(last.key)) return { ready: false }
  }
  if (!broken && !over) return { ready: false }
  return {
    ready: false,
    broken: true,
    content: broken?.content ?? '',
    ...(noCreditUsed ? { noCreditUsed: true } : {}),
  }
}
