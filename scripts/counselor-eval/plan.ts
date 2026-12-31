// What a paid run would cost, worked out from the requests of a free run: which part of each request the service would
// read from its cache, which part it would write, and how long the answers are likely to be.
import { createHash } from 'node:crypto'
import { pricingFor } from '../../src/lib/config/llm-policy'
import { worstUsdOf } from './api'
import { estimateTokens, piecesOf, type ApiBody } from './tokens'

/** Assumptions, to be replaced by real numbers after the first few paid answers. */
export interface Guess {
  /** Tokens of one answer: what the visitor reads plus what the model thinks. */
  outputTokens: number
  /** The model's own earlier answer that a later question carries, instead of the short made-up one. */
  earlierAnswerTokens: number
  /** Seconds from one question to the next; the cache forgets after an hour without a reader. */
  secondsPerCall: number
}

const HOUR = 3600
/** A shorter beginning is never kept. */
const MIN_KEPT_TOKENS = 512

export interface CallPlan {
  read: number
  written: number
  fresh: number
  usd: number
}

/** The calls in the order they will be made → what each one costs. */
export function planCalls(bodies: ApiBody[], guess: Guess): CallPlan[] {
  const kept = new Map<string, number>()
  return bodies.map((body, i) => {
    const now = i * guess.secondsPerCall
    const hash = createHash('sha256').update(body.model)
    let total = 0
    let read = 0
    let keepUpTo = 0
    for (const p of piecesOf(body)) {
      hash.update(`\n${p.where}\n${p.text}`)
      const tokens = estimateTokens(p.text)
      // The made-up answer of a free run is one line; an earlier answer given by the situation counts as it is.
      total += p.where === 'assistant' ? Math.max(tokens, guess.earlierAnswerTokens) : tokens
      if (!p.keep || total < MIN_KEPT_TOKENS) continue
      const key = hash.copy().digest('hex')
      const at = kept.get(key)
      if (at !== undefined && now - at < HOUR) read = total
      kept.set(key, now)
      keepUpTo = total
    }
    const written = keepUpTo - read
    const fresh = total - keepUpTo
    const p = pricingFor(body.model)
    const usd =
      (read * p.cacheRead +
        written * p.cacheWrite1h +
        fresh * p.input +
        guess.outputTokens * p.output) /
      1_000_000
    return { read, written, fresh, usd }
  })
}

export const sumUsd = (calls: CallPlan[]): number => calls.reduce((sum, c) => sum + c.usd, 0)

/** The most these questions could cost if every answer ran to its limit, was refused once and had to be continued. */
export const worstPlanUsd = (bodies: ApiBody[], continuations: number): number =>
  bodies.reduce((sum, b) => sum + worstUsdOf(b) * (1 + continuations), 0)
