// The one place where the sales AI calls the model: reserve the worst case, ask once, settle, check the answer. The
// thinking of a week and the look at a month go the same way and share the same money.
//
// What a failed call costs: a refusal what it says itself, a call the API did not take nothing, everything else (time
// over, line broken, an error while it was answering) the worst case, because it may have been billed. So nothing is
// asked twice.
// The log names the outcome, the dollars and what failed the check, never the prompt or the text.
import { resolveLlmPolicy, worstCaseCallUsd } from '@/lib/config/llm-policy'
import { callClaude, extractJsonObject, isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { checkAnswer, type Checked } from './answer'
import { MONTH_SYSTEM, checkMonth, monthFacts, type MonthChecked, type MonthInput } from './month'
import { SALES_SYSTEM, salesFacts, type FactsInput } from './prompt'
import { reserveSpend, settleSpend } from './spend'
import type { PlanReason } from './types'

const FEATURE = 'sales.plan'
/** It thinks long. Started with less time than this, it would be cut off and the worst case be spent for nothing. */
const LEAST_MS = 90_000

export type Thought<T = Checked> = { checked: T } | { failed: 'no_money' | 'ai_failed' }

/** Korean takes three bytes a letter and about one and a half tokens, so this is rather too many. */
const tokensAtMost = (text: string) => Math.ceil(Buffer.byteLength(text, 'utf8') / 2)

/** Turned away before it began: a wrong request, too many, or 529 "overloaded". */
const notTaken = (status: unknown) =>
  typeof status === 'number' && ((status >= 400 && status < 500) || status === 529)

interface Question<T> {
  /** For the log. */
  of: 'week' | 'month'
  system: string
  facts: string
  reason: PlanReason
  now: Date
  /** null: this is no answer. */
  check: (raw: unknown) => T | null
}

/** What the log may hold of an answer: names and numbers of our own, no text. */
interface Logged {
  pick: { card: string } | null
  order: { id: string }
  faults: string[]
}

/** The most one question can cost: what is reserved for it. */
export function worstUsd({ system, facts }: Pick<Question<unknown>, 'system' | 'facts'>): number {
  const { model, maxOutputTokens } = resolveLlmPolicy(FEATURE)
  const inputTokens = tokensAtMost(system) + tokensAtMost(facts)
  return worstCaseCallUsd({ model, inputTokens, maxOutputTokens })
}

async function ask<T extends Logged>(
  { of, system, facts, reason, now, check }: Question<T>,
  deadlineMs: number
): Promise<Thought<T>> {
  const failed = (why: string, usd = 0): Thought<T> => {
    logger.warn('[sales] no plan', { of, reason, why, usd })
    return { failed: 'ai_failed' }
  }
  if (!isClaudeAvailable()) return failed('no key')
  const left = deadlineMs - Date.now()
  if (left < LEAST_MS) return failed('no time left')

  const policy = resolveLlmPolicy(FEATURE)
  const most = worstUsd({ system, facts })
  const held = await reserveSpend(most, now, reason)
  if (!held) return { failed: 'no_money' }

  // Every way out below settles; whatever does not know better keeps the worst case.
  let usd = most
  try {
    const answer = await callClaude({
      feature: FEATURE,
      systemPrompt: system,
      userPrompt: facts,
      maxTokens: policy.maxOutputTokens,
      timeoutMs: Math.min(policy.timeoutMs ?? left, left),
      label: 'sales-plan',
      retryOnTransportError: false,
      abortSignal: AbortSignal.timeout(left),
    })
    // No usage in the answer: what it cost is not known.
    usd = answer.usd > 0 ? answer.usd : most
    if (answer.stopReason === 'max_tokens') return failed('cut off', usd)
    const checked = check(extractJsonObject(answer.text))
    if (!checked) return failed('no JSON', usd)
    logger.info('[sales] plan', {
      of,
      reason,
      usd,
      pick: checked.pick?.card ?? null,
      order: checked.order.id,
      faults: checked.faults,
    })
    return { checked }
  } catch (err) {
    const { name, status, usd: billed } = (err ?? {}) as Record<string, unknown>
    if (name === 'ClaudeRefusalError') {
      usd = typeof billed === 'number' ? billed : most
      return failed('refused', usd)
    }
    if (name === 'ClaudeApiError') {
      if (notTaken(status)) usd = 0
      return failed(`API ${typeof status === 'number' ? status : 'error'}`, usd)
    }
    return failed(typeof name === 'string' ? name : 'error', usd)
  } finally {
    await settleSpend(held, usd)
  }
}

/** The week. `deadlineMs`: clock time (epoch ms) at which a running call is given up. */
export function think(input: FactsInput, deadlineMs: number): Promise<Thought> {
  const { reason, now } = input
  const facts = salesFacts(input)
  const check = (raw: unknown) => checkAnswer(raw, { ...input, facts })
  return ask({ of: 'week', system: SALES_SYSTEM, facts, reason, now, check }, deadlineMs)
}

/** The month that is over. */
export function thinkMonth(input: MonthInput, deadlineMs: number): Promise<Thought<MonthChecked>> {
  const { reason, now } = input
  const facts = monthFacts(input)
  const check = (raw: unknown) => checkMonth(raw, input)
  return ask({ of: 'month', system: MONTH_SYSTEM, facts, reason, now, check }, deadlineMs)
}
