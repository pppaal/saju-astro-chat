/**
 * 소셜 Claude 호출의 유일한 문. 서버 전용.
 *
 * 흐름: 킬 스위치/키 확인 → getSocialBudget() → 모드가 kind 를 허용? → 추정치 예약
 * (reserveSocialSpend) → callClaude(feature = social.*) → 실제 비용으로 정산.
 *
 * 정산 규칙 (실패 시):
 *   - ClaudeRefusalError → 그 에러가 실은 usd (거절도 과금된다)
 *   - ClaudeApiError (4xx / 5xx / 529) → 0 (과금 없음)
 *   - timeout · 네트워크 · 마감 abort · 응답 파싱 실패 → 추정치 그대로 유지 (과금됐을 수
 *     있음 — fail closed)
 * 추정치는 최악 비용(worstCaseCallUsd: 1h 캐시 쓰기 단가 + max_tokens 전부 + 서버측 fallback
 * 1회를 최고 단가로)이라 정산은 돌려주기만 한다 → 기록된 월 합계가 예산을 넘지 않는다.
 * 재시도: timeout · 네트워크 오류 뒤엔 재시도하지 않는다(retryOnTransportError: false) —
 * 장부는 시도 1건만 예약하므로, 과금됐을지 모르는 첫 시도를 숨기는 재시도는 금지. 429/5xx
 * (과금 없음)만 전송 계층이 1회 재시도하고, 그 밖의 재시도는 다음 cron 이 새 예약으로 한다.
 * 마감: deadlineMs 를 주면 그 시각에 진행 중인 호출을 abort 하고(함수 maxDuration 에 죽기
 * 전에), 남은 시간이 MIN_CALL_WINDOW_MS 보다 짧으면 예약도 호출도 하지 않는다.
 * 프롬프트 텍스트는 절대 로그에 남기지 않는다 — kind / mode / usd / model / reason 만.
 *
 * 프롬프트 계약 (호출자 책임):
 *   - systemPrompt 는 하루 동안 고정(캐시 prefix) — 날짜·후보 번호 등 가변값은 userPrompt 로.
 *   - userPrompt 안의 신뢰할 수 없는 텍스트(댓글 등)는 이미 구분 블록 안에 있어야 한다.
 */

import { callClaude, extractJsonObject, isClaudeAvailable } from '@/lib/llm/claude'
import { resolveLlmPolicy, worstCaseCallUsd, type LlmFeature } from '@/lib/config/llm-policy'
import { logger } from '@/lib/logger'
import {
  getSocialBudget,
  kindAllowedInMode,
  reserveSocialSpend,
  settleSocialSpend,
  socialLlmEnabled,
  type SocialBudgetMode,
  type SocialSpendKind,
  type SpendReservation,
} from './spend'

export const SOCIAL_FEATURE: Record<SocialSpendKind, LlmFeature> = {
  draft: 'social.draft',
  judge: 'social.judge',
  reply: 'social.reply',
  learn: 'social.learn',
  visual: 'social.visual',
}

export interface SocialClaudeRequest {
  kind: SocialSpendKind
  /** 하루 동안 고정 ⇒ 캐시됨 */
  systemPrompt: string
  /** 호출마다; 신뢰할 수 없는 텍스트는 이미 구분 블록 안에 */
  userPrompt: string
  /** 메트릭/로그 태그, 기본 `social-${kind}` */
  label?: string
  /**
   * 절대 시각(epoch ms) — 이때 진행 중인 호출을 abort 한다 (라우트 maxDuration 보다 앞에).
   * 남은 시간이 MIN_CALL_WINDOW_MS 미만이면 호출하지 않는다 (reason 'error', detail 'deadline').
   */
  deadlineMs?: number
}

/** 마감까지 이보다 적게 남았으면 새 호출을 시작하지 않는다. */
export const MIN_CALL_WINDOW_MS = 20_000

export type SocialClaudeFailure =
  | 'disabled' // 킬 스위치 / 모드 off / 이 모드에서 허용 안 되는 kind
  | 'budget' // 예약 거절
  | 'unavailable' // API 키 없음
  | 'refusal'
  | 'truncated' // stop_reason max_tokens
  | 'error'
  | 'invalid_json'

export type SocialClaudeResult =
  | { ok: true; text: string; usd: number; model: string; mode: SocialBudgetMode }
  | {
      ok: false
      reason: SocialClaudeFailure
      usd: number
      mode: SocialBudgetMode
      detail?: string
    }

type SocialClaudeFailureResult = Extract<SocialClaudeResult, { ok: false }>

// 예약 추정치: ceil(chars(system+user) / 3) 토큰을 worstCaseCallUsd 로 (llm-policy 단가표 —
// claude.ts 정산과 같은 표). 문자 3개 = 토큰 1개는 영어 기준 넉넉한(과대) 추정이다.
const ESTIMATE_CHARS_PER_TOKEN = 3

/** 소셜 호출 1건의 예약 추정치 (USD) — 최악 비용 상한. */
export function estimateSocialClaudeUsd(
  kind: SocialSpendKind,
  systemPrompt: string,
  userPrompt: string
): number {
  const policy = resolveLlmPolicy(SOCIAL_FEATURE[kind])
  const chars = (systemPrompt?.length ?? 0) + (userPrompt?.length ?? 0)
  return worstCaseCallUsd({
    model: policy.model,
    inputTokens: Math.ceil(chars / ESTIMATE_CHARS_PER_TOKEN),
    maxOutputTokens: policy.maxOutputTokens,
  })
}

function errorName(err: unknown): string {
  return err && typeof err === 'object' && 'name' in err
    ? String((err as { name: unknown }).name)
    : ''
}

function logResult(
  level: 'info' | 'warn',
  fields: {
    kind: SocialSpendKind
    mode: SocialBudgetMode
    usd: number
    model?: string
    reason: string
    label: string
    detail?: string
  }
): void {
  logger[level]('[social/llm]', { ...fields, usd: Number(fields.usd.toFixed(6)) })
}

async function settleSafely(res: SpendReservation, usd: number): Promise<void> {
  try {
    await settleSocialSpend(res, usd)
  } catch {
    // 정산 실패 = 추정치가 장부에 남는다 (과대계상 — 예산 쪽으로 안전).
    logger.warn('[social/llm] settle failed — estimate kept on the ledger', { kind: res.kind })
  }
}

/** 소셜 Claude 호출 (텍스트). 예산 가드를 통과하지 못하면 호출하지 않는다. */
export async function callSocialClaude(req: SocialClaudeRequest): Promise<SocialClaudeResult> {
  const kind = req.kind
  const feature = SOCIAL_FEATURE[kind]
  const label = req.label || `social-${kind}`

  if (!feature) {
    return { ok: false, reason: 'error', usd: 0, mode: 'off', detail: 'unknown_kind' }
  }
  // 킬 스위치는 I/O 없이 즉시 (Redis 도 Claude 도 건드리지 않는다).
  if (!socialLlmEnabled()) {
    logResult('info', {
      kind,
      mode: 'off',
      usd: 0,
      reason: 'disabled',
      label,
      detail: 'kill_switch',
    })
    return { ok: false, reason: 'disabled', usd: 0, mode: 'off', detail: 'kill_switch' }
  }
  if (!isClaudeAvailable()) {
    return { ok: false, reason: 'unavailable', usd: 0, mode: 'off' }
  }

  const budget = await getSocialBudget()
  const mode = budget.mode
  if (!kindAllowedInMode(mode, kind)) {
    logResult('info', { kind, mode, usd: 0, reason: 'disabled', label, detail: budget.reason })
    return { ok: false, reason: 'disabled', usd: 0, mode, detail: budget.reason }
  }

  const remainingMs =
    typeof req.deadlineMs === 'number' && Number.isFinite(req.deadlineMs)
      ? req.deadlineMs - Date.now()
      : null
  if (remainingMs !== null && remainingMs < MIN_CALL_WINDOW_MS) {
    logResult('info', { kind, mode, usd: 0, reason: 'error', label, detail: 'deadline' })
    return { ok: false, reason: 'error', usd: 0, mode, detail: 'deadline' }
  }

  const policy = resolveLlmPolicy(feature)
  const estimateUsd = estimateSocialClaudeUsd(kind, req.systemPrompt, req.userPrompt)
  const reservation = await reserveSocialSpend(estimateUsd, kind)
  if (!reservation) {
    logResult('info', { kind, mode, usd: 0, reason: 'budget', label })
    return { ok: false, reason: 'budget', usd: 0, mode }
  }

  try {
    const result = await callClaude({
      feature,
      systemPrompt: req.systemPrompt,
      userPrompt: req.userPrompt,
      maxTokens: policy.maxOutputTokens,
      timeoutMs: policy.timeoutMs,
      label,
      retryOnTransportError: false,
      ...(remainingMs !== null ? { abortSignal: AbortSignal.timeout(remainingMs) } : {}),
    })
    // usage 가 아예 없는 성공 응답(비정상)은 0 으로 정산하지 않고 추정치를 유지한다 (fail high).
    const hasUsage = result.inputTokens !== undefined || result.outputTokens !== undefined
    const usd = !hasUsage
      ? estimateUsd
      : Number.isFinite(result.usd) && result.usd > 0
        ? result.usd
        : 0
    await settleSafely(reservation, usd)

    if (result.stopReason === 'max_tokens') {
      logResult('warn', { kind, mode, usd, model: result.model, reason: 'truncated', label })
      return { ok: false, reason: 'truncated', usd, mode }
    }
    if (!result.text || !result.text.trim()) {
      logResult('warn', {
        kind,
        mode,
        usd,
        model: result.model,
        reason: 'error',
        label,
        detail: 'empty',
      })
      return { ok: false, reason: 'error', usd, mode, detail: 'empty_response' }
    }
    logResult('info', { kind, mode, usd, model: result.model, reason: 'ok', label })
    return { ok: true, text: result.text, usd, model: result.model, mode }
  } catch (err) {
    const name = errorName(err)
    if (name === 'ClaudeRefusalError') {
      const e = err as { usd?: unknown; category?: unknown; model?: unknown }
      const usd = typeof e.usd === 'number' && Number.isFinite(e.usd) && e.usd > 0 ? e.usd : 0
      const category = typeof e.category === 'string' ? e.category : undefined
      await settleSafely(reservation, usd)
      logResult('warn', {
        kind,
        mode,
        usd,
        model: typeof e.model === 'string' ? e.model : undefined,
        reason: 'refusal',
        label,
        detail: category,
      })
      return { ok: false, reason: 'refusal', usd, mode, ...(category ? { detail: category } : {}) }
    }
    if (name === 'ClaudeApiError') {
      // Anthropic 이 요청을 거절(4xx)하거나 실패(5xx/529)한 것 — 과금 없음.
      const status = (err as { status?: unknown }).status
      await settleSafely(reservation, 0)
      const detail = typeof status === 'number' ? `http_${status}` : 'http_error'
      logResult('warn', { kind, mode, usd: 0, reason: 'error', label, detail })
      return { ok: false, reason: 'error', usd: 0, mode, detail }
    }
    // timeout / 네트워크 / 마감 abort / 응답 파싱 실패 — 과금됐을 수 있으므로 추정치를 유지한다.
    await settleSafely(reservation, estimateUsd)
    logResult('warn', { kind, mode, usd: estimateUsd, reason: 'error', label, detail: 'transport' })
    return { ok: false, reason: 'error', usd: estimateUsd, mode, detail: 'transport' }
  }
}

/**
 * 소셜 Claude 호출 (JSON). 응답에서 첫 JSON 객체를 뽑아 `parse` 로 검증한다.
 * 파싱/검증 실패 ⇒ 'invalid_json' (그 호출의 비용은 이미 장부에 기록됨).
 */
export async function callSocialClaudeJson<T>(
  req: SocialClaudeRequest,
  parse: (raw: unknown) => T | null
): Promise<
  | { ok: true; data: T; usd: number; model: string; mode: SocialBudgetMode }
  | SocialClaudeFailureResult
> {
  const r = await callSocialClaude(req)
  if (!r.ok) return r
  const raw = extractJsonObject<unknown>(r.text)
  let data: T | null = null
  if (raw !== null) {
    try {
      data = parse(raw)
    } catch {
      data = null
    }
  }
  if (data === null || data === undefined) {
    logResult('warn', {
      kind: req.kind,
      mode: r.mode,
      usd: r.usd,
      model: r.model,
      reason: 'invalid_json',
      label: req.label || `social-${req.kind}`,
    })
    return {
      ok: false,
      reason: 'invalid_json',
      usd: r.usd,
      mode: r.mode,
      detail: raw === null ? 'no_json_object' : 'validator_rejected',
    }
  }
  return { ok: true, data, usd: r.usd, model: r.model, mode: r.mode }
}
