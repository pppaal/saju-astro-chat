// What has been asked, what it cost and what was chosen. The book lives in Redis and is changed under a lock only. Before
// a call its worst case is written down, afterwards its real cost: so the limit cannot be passed, not by two open pages
// and not when a call is cut off. Without Redis nothing is asked.
import { randomUUID } from 'node:crypto'
import {
  cacheDelIfValue,
  cacheGetManyResult,
  cacheSetIfLocked,
  cacheSetNx,
  cacheSetResult,
} from '@/lib/cache/redis-cache'
import { CALLS, MAX_USD, ROUND, type Call, type Letter } from './questions'

const NAME = `counselor-compare:${ROUND}`
const BOOK = `${NAME}:book`
const LOCK = `${NAME}:lock`
const answerKey = (id: string) => `${NAME}:answer:${id}`
const KEPT_SECONDS = 180 * 86_400
const LOCK_SECONDS = 30
/** Redis has so long for one thing: well below the time of the lock. */
const REDIS_MS = 8_000

/** So often the scheduled job goes on by itself after a stop. What still fails then needs a person. */
const ALONE_TIMES = 4
/** A server function ends after 300 seconds: a call without an end is lost by then. */
const LOST_MS = 320_000

export interface Answer {
  /** When it was asked. */
  at: number
  status?: number
  text: string
  blocks: string[]
  retries: number
  /** The answer came to its end. */
  complete: boolean
  error?: string
  model?: string
  usage?: Record<string, unknown>
  stop?: string
  firstMs?: number
  totalMs?: number
  usd?: number
  /** Broken off: the most it can have cost, as far as its beginning tells. */
  atMost?: number
  /** Broken answers to the same question from before. */
  earlier?: Answer[]
}

interface Attempt {
  at: number
  worst: number
  /** The real cost, once it is known. */
  usd?: number
  end?: 'done' | 'broken'
}

export interface Choice {
  /** Which answers are worth the money; none is an answer too. */
  good: Letter[]
}

interface Book {
  attempts: Record<string, Attempt[]>
  choices: Record<string, Choice>
  /** Why nothing more is asked until somebody presses the button again or the scheduled job goes on. */
  stop?: string
  /** How often the scheduled job went on by itself after a stop. */
  alone?: number
}

export class BookError extends Error {
  readonly name = 'BookError'
}

/** What Redis says, or nothing when it does not say it in time. */
async function soon<T>(asked: Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<undefined>((done) => {
    timer = setTimeout(() => done(undefined), REDIS_MS)
  })
  try {
    return await Promise.race([asked, late])
  } finally {
    clearTimeout(timer)
  }
}

async function read<T>(keys: string[]): Promise<Array<T | null>> {
  const got = await soon(cacheGetManyResult<T>(keys))
  if (!got?.hit || !got.data) throw new BookError('the book cannot be read')
  return got.data
}

export const readAnswers = (ids: string[]) => read<Answer>(ids.map(answerKey))
export const readBook = async (): Promise<Book> =>
  (await read<Book>([BOOK]))[0] ?? { attempts: {}, choices: {} }

async function change<T>(work: (book: Book) => Promise<T> | T): Promise<T> {
  const mine = randomUUID()
  for (let tries = 0; ; tries++) {
    const got = await soon(cacheSetNx(LOCK, mine, LOCK_SECONDS))
    if (got) break
    if (got !== false || tries === 350) throw new BookError('the book is not free')
    await new Promise((done) => setTimeout(done, 100))
  }
  try {
    const book = await readBook()
    const result = await work(book)
    // Only while the lock is still mine: a write that came late must not undo what was noted after it.
    const kept = await soon(cacheSetIfLocked(BOOK, book, KEPT_SECONDS, { key: LOCK, value: mine }))
    if (!kept) throw new BookError('the book cannot be written')
    return result
  } finally {
    await soon(cacheDelIfValue(LOCK, mine))
  }
}

export type CallState = 'open' | 'running' | 'done' | 'broken'

export function stateOf(attempts: Attempt[] | undefined, now: number): CallState {
  const last = attempts?.at(-1)
  if (!last) return 'open'
  if (last.end) return last.end
  return now - last.at < LOST_MS ? 'running' : 'broken'
}

/** The real cost where it is known, the worst case where it is not (yet). */
export const spentUsd = (book: Book): number =>
  Object.values(book.attempts)
    .flat()
    .reduce((sum, a) => sum + (a.usd ?? a.worst), 0)

/** The call that may go now. Only one at a time: the real cost of each is known before the next is booked. */
export function nextCall(book: Book, now: number): Call | 'limit' | undefined {
  if (book.stop) return undefined
  const states = CALLS.map((call) => ({ call, state: stateOf(book.attempts[call.id], now) }))
  if (states.some((s) => s.state === 'running')) return undefined
  const next = states.find((s) => s.state !== 'done')?.call
  return next && spentUsd(book) + next.worst > MAX_USD ? 'limit' : next
}

/**
 * Calls whose function ended before it could write the end down. The answer may have come in all the same. Returns
 * whether one of them is really lost.
 */
async function settleLost(book: Book, now: number): Promise<boolean> {
  const lost = Object.entries(book.attempts).flatMap(([id, attempts]) => {
    const last = attempts.at(-1)
    return last && !last.end && stateOf(attempts, now) === 'broken' ? [{ id, last }] : []
  })
  if (!lost.length) return false
  const kept = await readAnswers(lost.map((l) => l.id))
  lost.forEach(({ last }, i) => {
    last.end = kept[i]?.complete ? 'done' : 'broken'
    if (kept[i]?.complete) last.usd = kept[i]?.usd
  })
  return lost.some(({ last }) => last.end === 'broken')
}

/** Somebody pressed the button: what stopped the last round no longer counts. */
export const goOn = () =>
  change(async (book) => {
    await settleLost(book, Date.now())
    delete book.stop
  })

/** The same without anybody there. Counted, and never past the limit. */
export const goOnAlone = () =>
  change(async (book) => {
    if (await settleLost(book, Date.now())) book.stop ??= 'lost'
    const times = book.alone ?? 0
    if (!book.stop || book.stop === 'limit' || times >= ALONE_TIMES) return
    book.alone = times + 1
    delete book.stop
  })

/** Takes the next call and writes down the most it can cost. */
export const claim = (): Promise<Call | undefined> =>
  change(async (book) => {
    const now = Date.now()
    if (await settleLost(book, now)) book.stop ??= 'lost'
    const next = nextCall(book, now)
    if (next === 'limit') book.stop = 'limit'
    if (!next || next === 'limit') return undefined
    ;(book.attempts[next.id] ??= []).push({ at: now, worst: next.worst })
    return next
  })

/** Keeps the answer as it came, then the cost. A broken answer stops the round. Can be done again when it failed. */
export async function keep(call: Call, answer: Answer): Promise<void> {
  const [before] = await readAnswers([call.id])
  if (!before || before.at !== answer.at) {
    const { earlier = [], ...broken } = before ?? {}
    const whole = before ? { ...answer, earlier: [...earlier, broken] } : answer
    const kept = await soon(cacheSetResult(answerKey(call.id), whole, KEPT_SECONDS))
    if (!kept?.ok) throw new BookError('the answer cannot be written')
  }
  await change((book) => {
    const last = book.attempts[call.id]?.at(-1)
    if (!last) return
    last.end = answer.complete ? 'done' : 'broken'
    if (answer.usd !== undefined) last.usd = answer.usd
    else if (answer.atMost !== undefined) last.worst = Math.min(last.worst, answer.atMost)
    if (!answer.complete) book.stop = answer.error || `HTTP ${answer.status}`
  })
}

export const choose = (talk: string, choice: Choice) =>
  change((book) => void (book.choices[talk] = choice))
