// The one place where the sales AI calls the model: reserve the worst case, ask once, settle, check the answer.
//
// What a failed call costs: a refusal what it says itself, a call the API did not take nothing, everything else (time
// over, line broken, an error while it was answering) the worst case, because it may have been billed. So nothing is
// asked twice.
// The log names the outcome, the dollars and what failed the check, never the prompt or the text.
import { resolveLlmPolicy, worstCaseCallUsd } from '@/lib/config/llm-policy'
import { callClaude, extractJsonObject, isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { checkAnswer, type Checked } from './answer'
import { SALES_SYSTEM, salesFacts, type FactsInput } from './prompt'
import { reserveSpend, settleSpend } from './spend'

const FEATURE = 'sales.plan'
/** It thinks long. Started with less time than this, it would be cut off and the worst case be spent for nothing. */
const LEAST_MS = 90_000

export type Thought = { checked: Checked } | { failed: 'no_money' | 'ai_failed' }

/** Korean takes three bytes a letter and about one and a half tokens, so this is rather too many. */
const tokensAtMost = (text: string) => Math.ceil(Buffer.byteLength(text, 'utf8') / 2)

/** Turned away before it began: a wrong request, too many, or 529 "overloaded". */
const notTaken = (status: unknown) =>
  typeof status === 'number' && ((status >= 400 && status < 500) || status === 529)

/** `deadlineMs`: clock time (epoch ms) at which a running call is given up. */
export async function think(input: FactsInput, deadlineMs: number): Promise<Thought> {
  const { reason } = input
  const failed = (why: string, usd = 0): Thought => {
    logger.warn('[sales] no plan', { reason, why, usd })
    return { failed: 'ai_failed' }
  }
  if (!isClaudeAvailable()) return failed('no key')
  const left = deadlineMs - Date.now()
  if (left < LEAST_MS) return failed('no time left')

  const facts = salesFacts(input)
  const policy = resolveLlmPolicy(FEATURE)
  const most = worstCaseCallUsd({
    model: policy.model,
    inputTokens: tokensAtMost(SALES_SYSTEM) + tokensAtMost(facts),
    maxOutputTokens: policy.maxOutputTokens,
  })
  const held = await reserveSpend(most, input.now, reason)
  if (!held) return { failed: 'no_money' }

  // Every way out below settles; whatever does not know better keeps the worst case.
  let usd = most
  try {
    const answer = await callClaude({
      feature: FEATURE,
      systemPrompt: SALES_SYSTEM,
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
    const checked = checkAnswer(extractJsonObject(answer.text), { ...input, facts })
    if (!checked) return failed('no JSON', usd)
    logger.info('[sales] plan', {
      reason,
      usd,
      pick: checked.pick?.card ?? null,
      fromCode: checked.fromCode,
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
