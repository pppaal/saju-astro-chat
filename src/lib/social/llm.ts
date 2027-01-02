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
 * 프롬프트 텍스트는 절대 로그에 남기지 않는다 — kind / mode / usd / model / reason / detail 와,
 * API 오류면 apiError(Anthropic 오류 type + 메시지 최대 200자, anthropicErrorSummary) 만.
 *
 * 프롬프트 계약 (호출자 책임):
 *   - systemPrompt 는 하루 동안 고정(캐시 prefix) — 날짜·후보 번호 등 가변값은 userPrompt 로.
 *   - userPrompt 안의 신뢰할 수 없는 텍스트(댓글 등)는 이미 구분 블록 안에 있어야 한다.
 *
 * 어드민 에이전트(kind agent)는 callSocialAgentModel 로 같은 문을 지난다 — 도구 정의 +
 * 콘텐츠 블록 히스토리를 보내는 callClaudeMessages 를 쓰고, 같은 순서(킬 스위치 → 키 → 모드 →
 * 마감 → 추정 → 예약 → 호출 → 정산 1회)와 같은 정산 규칙을 따른다. 에이전트 폴더는
 * '@/lib/llm/claude' 를 직접 import 하지 않는다 — 필요한 타입은 여기서 다시 내보낸다.
 */

import {
  callClaude,
  callClaudeMessages,
  extractJsonObject,
  isClaudeAvailable,
  type ClaudeContentBlock,
  type ClaudeImage,
  type ClaudeMessageParam,
  type ClaudeToolDefinition,
} from '@/lib/llm/claude'
import { resolveLlmPolicy, worstCaseCallUsd, type LlmFeature } from '@/lib/config/llm-policy'
import { logger } from '@/lib/logger'
import {
  getSocialBudget,
  kindAllowedInMode,
  reserveSocialSpend,
  reserveSocialSpendDetailed,
  settleSocialSpend,
  socialLlmEnabled,
  type SocialBudgetMode,
  type SocialSpendKind,
  type SpendReservation,
} from './spend'

export type { ClaudeContentBlock, ClaudeMessageParam, ClaudeToolDefinition } from '@/lib/llm/claude'

export const SOCIAL_FEATURE: Record<SocialSpendKind, LlmFeature> = {
  draft: 'social.draft',
  judge: 'social.judge',
  safety: 'social.safety',
  reply: 'social.reply',
  learn: 'social.learn',
  visual: 'social.visual',
  look: 'social.look',
  agent: 'social.agent',
}

/**
 * 호출 tier. 'boost' 는 spend.ts getSocialBoost 가 stage 0 일 때만 호출자가 고른다 — 같은 모델,
 * 더 깊은 생각(draft → social.draft.deep, judge → social.judge.boost, reply → social.reply.boost).
 * 장부 kind 는 바뀌지 않는다 (deep 초안도 'draft' 로, 같은 kind 월 상한 안에서). full 모드가
 * 아니면 'boost' 는 'standard' 로 내려간다.
 */
export type SocialClaudeTier = 'standard' | 'boost'

export const SOCIAL_FEATURE_BY_TIER: Record<
  SocialSpendKind,
  Record<SocialClaudeTier, LlmFeature>
> = {
  draft: { standard: 'social.draft', boost: 'social.draft.deep' },
  judge: { standard: 'social.judge', boost: 'social.judge.boost' },
  safety: { standard: 'social.safety', boost: 'social.safety' },
  reply: { standard: 'social.reply', boost: 'social.reply.boost' },
  learn: { standard: 'social.learn', boost: 'social.learn' },
  visual: { standard: 'social.visual', boost: 'social.visual' },
  look: { standard: 'social.look', boost: 'social.look' },
  agent: { standard: 'social.agent', boost: 'social.agent' },
}

/** kind + tier → llm-policy feature. 모르는 tier 는 standard. */
export function socialFeatureFor(
  kind: SocialSpendKind,
  tier: SocialClaudeTier = 'standard'
): LlmFeature {
  const row = SOCIAL_FEATURE_BY_TIER[kind]
  return row ? (row[tier] ?? row.standard) : SOCIAL_FEATURE[kind]
}

export interface SocialClaudeImage extends ClaudeImage {
  /** Pixels, for the estimate. */
  width: number
  height: number
}

/** What a picture costs in input tokens: one per 28 x 28 pixels, every started one counts. */
export const imageTokens = (i: { width: number; height: number }): number =>
  Math.ceil(i.width / 28) * Math.ceil(i.height / 28)

export interface SocialClaudeRequest {
  kind: SocialSpendKind
  /** 장부만 이 kind 로 (상한·모드도) — 퇴짜 맞은 만화를 다시 쓰는 호출은 'draft' 정책에 'look' 장부. 기본 kind. */
  bookAs?: SocialSpendKind
  /** 기본 'standard'. 'boost' = 같은 kind 의 깊은 생각 정책 (full 모드에서만). */
  tier?: SocialClaudeTier
  /** 하루 동안 고정 ⇒ 캐시됨 */
  systemPrompt: string
  /** 호출마다; 신뢰할 수 없는 텍스트는 이미 구분 블록 안에 */
  userPrompt: string
  /** Pictures before the text (toon/pipeline/look.ts). They count in the estimate and never reach a log. */
  images?: readonly SocialClaudeImage[]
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

/**
 * effort high 이상 정책(deep 초안·부스트 심사·학습)의 최소 창. 생각이 길어 20초 창에서 시작하면
 * 마감 abort 로 끝나고 최악 추정치만 장부에 남는다 — 그런 호출은 아예 시작하지 않는다.
 */
export const HIGH_EFFORT_MIN_CALL_WINDOW_MS = 90_000

/** feature 의 effort 에 맞는 최소 호출 창 (ms). */
export function minCallWindowMsFor(feature: LlmFeature): number {
  const effort = resolveLlmPolicy(feature).effort
  return effort === 'high' || effort === 'xhigh' || effort === 'max'
    ? HIGH_EFFORT_MIN_CALL_WINDOW_MS
    : MIN_CALL_WINDOW_MS
}

/**
 * 에이전트 한 단계(생각 포함, effort medium)의 최소 창 — 대략 p95 단계 지연. 이보다 적게
 * 남았으면 시작하지 않고 'deadline' 으로 돌려준다 → 턴이 [이어서 진행] 으로 끝나고, continue
 * 라우트가 새 280초로 같은 단계를 다시 보낸다. 짧은 창에서 시작해 마감에 끊기면 추정치만
 * 장부에 남고 아무것도 못 얻는다.
 */
export const AGENT_MIN_STEP_WINDOW_MS = 75_000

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

/** 소셜 호출 1건의 예약 추정치 (USD) — 최악 비용 상한 (tier 의 정책 max_tokens 기준). */
export function estimateSocialClaudeUsd(
  kind: SocialSpendKind,
  systemPrompt: string,
  userPrompt: string,
  tier: SocialClaudeTier = 'standard',
  images: readonly { width: number; height: number }[] = []
): number {
  const policy = resolveLlmPolicy(socialFeatureFor(kind, tier))
  const chars = (systemPrompt?.length ?? 0) + (userPrompt?.length ?? 0)
  return worstCaseCallUsd({
    model: policy.model,
    inputTokens:
      Math.ceil(chars / ESTIMATE_CHARS_PER_TOKEN) + images.reduce((n, i) => n + imageTokens(i), 0),
    maxOutputTokens: policy.maxOutputTokens,
  })
}

function errorName(err: unknown): string {
  return err && typeof err === 'object' && 'name' in err
    ? String((err as { name: unknown }).name)
    : ''
}

/**
 * Anthropic 오류 본문에서 error.type · error.message 만 뽑는다(최대 200자) — 요청이 *왜*
 * 거절됐는지(예: 모르는 베타 헤더, 모델 접근 없음) 로그로 보이게. 프롬프트는 싣지 않는다.
 * ClaudeApiError 메시지는 'Claude API error: <status> <본문 앞부분>' 이고 본문이 잘려 있을 수
 * 있어서(JSON.parse 불가) 정규식으로 읽는다. callClaudeMessages(에이전트)는 본문 대신
 * 'Claude API error: <status> <error type>' 만 싣는다 — 그때는 type 만. 못 읽으면 undefined.
 */
export function anthropicErrorSummary(message: unknown): string | undefined {
  if (typeof message !== 'string') return undefined
  const typeOnly = /^Claude API error: \d{3} ([a-z_]{1,64})\s*$/.exec(message)?.[1]
  if (typeOnly) return typeOnly
  const type = /"error"\s*:\s*\{\s*"type"\s*:\s*"([a-z_]{1,64})"/.exec(message)?.[1] ?? ''
  const raw = /"message"\s*:\s*"((?:[^"\\]|\\.){0,400})/.exec(message)?.[1] ?? ''
  const text = raw
    .replace(/\\(["\\/])/g, '$1')
    .replace(/\\[nrt]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const out = [type, text].filter(Boolean).join(': ')
  return out ? out.slice(0, 200) : undefined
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
    /** Anthropic 이 돌려준 오류 type·message (anthropicErrorSummary) */
    apiError?: string
    /** 'boost' 일 때만 싣는다 */
    tier?: SocialClaudeTier
  }
): void {
  const { tier, ...rest } = fields
  logger[level]('[social/llm]', {
    ...rest,
    ...(tier === 'boost' ? { tier } : {}),
    usd: Number(fields.usd.toFixed(6)),
  })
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
  const label = req.label || `social-${kind}`

  if (!SOCIAL_FEATURE[kind]) {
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
  const bookAs = req.bookAs ?? kind
  if (!kindAllowedInMode(mode, kind) || !kindAllowedInMode(mode, bookAs)) {
    logResult('info', { kind, mode, usd: 0, reason: 'disabled', label, detail: budget.reason })
    return { ok: false, reason: 'disabled', usd: 0, mode, detail: budget.reason }
  }
  // 부스트 tier 는 full 모드에서만 (lean 은 오늘의 절약 설정 그대로).
  const tier: SocialClaudeTier = req.tier === 'boost' && mode === 'full' ? 'boost' : 'standard'
  const feature = socialFeatureFor(kind, tier)

  const remainingMs =
    typeof req.deadlineMs === 'number' && Number.isFinite(req.deadlineMs)
      ? req.deadlineMs - Date.now()
      : null
  if (remainingMs !== null && remainingMs < minCallWindowMsFor(feature)) {
    logResult('info', { kind, mode, usd: 0, reason: 'error', label, detail: 'deadline', tier })
    return { ok: false, reason: 'error', usd: 0, mode, detail: 'deadline' }
  }

  const policy = resolveLlmPolicy(feature)
  const estimateUsd = estimateSocialClaudeUsd(
    kind,
    req.systemPrompt,
    req.userPrompt,
    tier,
    req.images
  )
  // 거절 사유(월 예산 / kind 월 상한)는 spend.ts 가 로그로 남긴다.
  const reservation = await reserveSocialSpend(estimateUsd, bookAs)
  if (!reservation) {
    logResult('info', { kind, mode, usd: 0, reason: 'budget', label, tier })
    return { ok: false, reason: 'budget', usd: 0, mode }
  }

  try {
    const result = await callClaude({
      feature,
      systemPrompt: req.systemPrompt,
      userPrompt: req.userPrompt,
      ...(req.images?.length
        ? { images: req.images.map(({ mediaType, data }) => ({ mediaType, data })) }
        : {}),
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
    logResult('info', { kind, mode, usd, model: result.model, reason: 'ok', label, tier })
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
      const apiError = anthropicErrorSummary((err as { message?: unknown }).message)
      logResult('warn', {
        kind,
        mode,
        usd: 0,
        reason: 'error',
        label,
        detail,
        ...(apiError ? { apiError } : {}),
      })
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

// ── 어드민 에이전트 (kind agent) ────────────────────────────────────────────────

/** 예약 추정 입력 (SPEC §6.3). */
export interface AgentEstimateInput {
  /** system + tools + 요청 messages 의 JSON (생각 서명 제외) — lastUsage 가 없을 때만 쓴다. */
  requestText: string
  /** 이번 호출에 새로 붙는 텍스트 (staged + facts) */
  newText: string
  /** 직전 호출: input+cacheRead+cacheWrite 합, output */
  lastUsage: { inputTotal: number; output: number } | null
}

export interface SocialAgentModelRequest {
  system: Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral'; ttl: '1h' } }>
  tools: readonly ClaudeToolDefinition[]
  /** 캐시 breakpoint 가 이미 찍힌 요청용 복제본 */
  messages: ClaudeMessageParam[]
  /** 절대 시각(epoch ms). 남은 시간이 AGENT_MIN_STEP_WINDOW_MS 미만이면 예약도 호출도 안 한다. */
  deadlineMs: number
  estimate: AgentEstimateInput
  /** 기본 'social-agent' */
  label?: string
}

export type SocialAgentFailure =
  | 'disabled'
  | 'budget'
  | 'agent_daily_cap'
  | 'agent_monthly_cap'
  /** 이 대화 한 단계의 (최악) 예약액이 오늘 에이전트 한도로는 안 들어간다 — 새 대화면 들어간다 */
  | 'conversation_too_large'
  | 'unavailable'
  | 'deadline'
  | 'error'

export type SocialAgentModelResult =
  | {
      ok: true
      content: ClaudeContentBlock[]
      stopReason: string | null
      stopDetails: Record<string, unknown> | null
      usd: number
      model: string
      fallbackRan: boolean
      mode: SocialBudgetMode
      usage: {
        inputTokens: number
        outputTokens: number
        cacheReadTokens: number
        cacheCreationTokens: number
      }
      /** 예약 전에 읽은 예산 + 이번 호출의 정산 usd — SSE cost 이벤트용 */
      agent: { todayUsd: number; dailyCapUsd: number }
    }
  | {
      ok: false
      reason: SocialAgentFailure
      usd: number
      mode: SocialBudgetMode
      /** 'kill_switch' | budget.reason | 'http_429' | 'transport' ... */
      detail?: string
    }

/** Claude 키가 설정돼 있고 소셜 LLM 킬 스위치가 켜져 있는가 (라우트 사전 검사용 — 진짜 관문은 예약). */
export function socialClaudeConfigured(): boolean {
  return socialLlmEnabled() && isClaudeAvailable()
}

/** 토큰 추정 — ASCII 3자 = 1토큰, 그 밖(한글 등)은 1자 = 1토큰. 과소 추정하지 않는다. */
export function estimateAgentTokens(s: string): number {
  if (!s) return 0
  let ascii = 0
  let other = 0
  for (const ch of s) {
    if (ch.charCodeAt(0) < 128) ascii += 1
    else other += 1
  }
  return Math.ceil(ascii / ESTIMATE_CHARS_PER_TOKEN) + other
}

/**
 * 에이전트 호출 1건의 예약 추정치 (USD, 최악 비용 상한).
 * 입력 = lastUsage 가 있으면 직전 입력 합 + 직전 출력(생각 포함, 재생됨) + 새 텍스트, 없으면 요청 전체.
 */
export function estimateSocialAgentUsd(input: AgentEstimateInput): number {
  const policy = resolveLlmPolicy(SOCIAL_FEATURE.agent)
  const last = input.lastUsage
  const inputTokens =
    last && Number.isFinite(last.inputTotal) && Number.isFinite(last.output)
      ? Math.max(0, last.inputTotal) + Math.max(0, last.output) + estimateAgentTokens(input.newText)
      : estimateAgentTokens(input.requestText)
  return worstCaseCallUsd({
    model: policy.model,
    inputTokens,
    maxOutputTokens: policy.maxOutputTokens,
  })
}

/** 새 대화 첫 단계의 대략적 입력 여유분 (facts + 짧은 메시지) — 토큰 */
const FRESH_TURN_EXTRA_TOKENS = 2500

/**
 * 새 대화 첫 단계의 예약 추정치 — system + 도구 정의 JSON + 여유분. "새 대화를 시작하면
 * 들어가는가" 판단용.
 */
export function freshConversationEstimateUsd(
  system: SocialAgentModelRequest['system'],
  tools: readonly ClaudeToolDefinition[]
): number {
  const policy = resolveLlmPolicy(SOCIAL_FEATURE.agent)
  return worstCaseCallUsd({
    model: policy.model,
    inputTokens: estimateAgentTokens(JSON.stringify({ system, tools })) + FRESH_TURN_EXTRA_TOKENS,
    maxOutputTokens: policy.maxOutputTokens,
  })
}

/**
 * 예약 전 크기 판정 — 추정치가 오늘 에이전트 한도(남은 몫)에 들어가는가.
 *   - 들어가면 ok.
 *   - 한도 자체보다 크거나, 남은 몫보다 크지만 새 대화(fresh)는 남은 몫에 들어가면
 *     conversation_too_large (새 대화를 시작하라고 안내).
 *   - 새 대화도 안 들어가면 agent_daily_cap (오늘 쓴 돈이 원인 — 내일, 또는 한도가 너무 작음).
 * 판정은 조언용이고 진짜 관문은 예약의 INCRBY 검사다.
 */
export function agentStepFit(input: {
  estimateUsd: number
  freshEstimateUsd: number
  dailyCapUsd: number
  todayUsd: number
}): 'ok' | 'conversation_too_large' | 'agent_daily_cap' {
  const cap = Math.max(0, input.dailyCapUsd)
  const remaining = Math.max(0, cap - Math.max(0, input.todayUsd))
  if (input.estimateUsd <= remaining) return 'ok'
  // 새 대화조차 한도 자체에 안 들어가면 대화 크기 탓이 아니다(한도가 너무 작음).
  if (input.freshEstimateUsd > cap) return 'agent_daily_cap'
  if (input.estimateUsd > cap) return 'conversation_too_large'
  return input.freshEstimateUsd <= remaining ? 'conversation_too_large' : 'agent_daily_cap'
}

function agentLog(
  level: 'info' | 'warn',
  fields: {
    mode: SocialBudgetMode
    usd: number
    reason: string
    label: string
    model?: string
    stopReason?: string | null
    detail?: string
    /** Anthropic 오류 type (anthropicErrorSummary) */
    apiError?: string
  }
): void {
  logger[level]('[social/llm]', { kind: 'agent', ...fields, usd: Number(fields.usd.toFixed(6)) })
}

/**
 * 에이전트 모델 호출 1건 (도구 루프의 한 단계). 흐름은 callSocialClaude 와 같다:
 * 킬 스위치 → 키 → 모드(agent 허용?) → 마감 → 추정 → reserveSocialSpendDetailed(agent) →
 * callClaudeMessages → 정산 정확히 1회.
 * 정산: 성공(refusal 포함) → usage 있으면 result.usd, 없으면 추정치 · ClaudeApiError → 0 ·
 * 그 밖(timeout·네트워크·abort·파싱 실패) → 추정치 유지.
 */
export async function callSocialAgentModel(
  req: SocialAgentModelRequest
): Promise<SocialAgentModelResult> {
  const label = req.label || 'social-agent'
  if (!socialLlmEnabled()) {
    agentLog('info', { mode: 'off', usd: 0, reason: 'disabled', label, detail: 'kill_switch' })
    return { ok: false, reason: 'disabled', usd: 0, mode: 'off', detail: 'kill_switch' }
  }
  if (!isClaudeAvailable()) {
    return { ok: false, reason: 'unavailable', usd: 0, mode: 'off' }
  }

  const budget = await getSocialBudget()
  const mode = budget.mode
  if (!kindAllowedInMode(mode, 'agent')) {
    agentLog('info', { mode, usd: 0, reason: 'disabled', label, detail: budget.reason })
    return { ok: false, reason: 'disabled', usd: 0, mode, detail: budget.reason }
  }

  const remainingMs = Number.isFinite(req.deadlineMs) ? req.deadlineMs - Date.now() : -1
  if (remainingMs < AGENT_MIN_STEP_WINDOW_MS) {
    agentLog('info', { mode, usd: 0, reason: 'deadline', label })
    return { ok: false, reason: 'deadline', usd: 0, mode }
  }

  const policy = resolveLlmPolicy(SOCIAL_FEATURE.agent)
  const estimateUsd = estimateSocialAgentUsd(req.estimate)
  // 예약은 캐시를 모르는 최악값이라 긴 대화는 한도보다 커질 수 있다 — "오늘 한도 소진" 이 아니라
  // "대화가 너무 길다" 로 구분해 알린다(예약 전, 장부에 아무것도 더하지 않는다).
  const fit = agentStepFit({
    estimateUsd,
    freshEstimateUsd: freshConversationEstimateUsd(req.system, req.tools),
    dailyCapUsd: budget.agent.dailyCapUsd,
    todayUsd: budget.agent.todayUsd,
  })
  if (fit === 'conversation_too_large') {
    agentLog('info', { mode, usd: 0, reason: fit, label, detail: estimateUsd.toFixed(4) })
    return { ok: false, reason: fit, usd: 0, mode, detail: 'estimate_over_cap' }
  }
  const reserved = await reserveSocialSpendDetailed(estimateUsd, 'agent')
  if (!reserved.ok) {
    const reason: SocialAgentFailure =
      reserved.reason === 'agent_day_cap'
        ? 'agent_daily_cap'
        : reserved.reason === 'agent_month_cap'
          ? 'agent_monthly_cap'
          : 'budget'
    agentLog('info', { mode, usd: 0, reason, label, detail: reserved.reason })
    return { ok: false, reason, usd: 0, mode, detail: reserved.reason }
  }
  const reservation = reserved.reservation
  const policyTimeoutMs = policy.timeoutMs ?? 120_000
  const timeoutMs = Math.min(policyTimeoutMs, remainingMs)
  // 라우트 마감이 정책 timeout 보다 먼저면, 끊기는 이유는 마감이다(아래 catch 에서 구분).
  const deadlineBound = remainingMs < policyTimeoutMs

  try {
    const result = await callClaudeMessages({
      feature: SOCIAL_FEATURE.agent,
      system: req.system,
      tools: req.tools,
      messages: req.messages,
      maxTokens: policy.maxOutputTokens,
      timeoutMs,
      abortSignal: AbortSignal.timeout(timeoutMs),
      label,
    })
    const usd = !result.hasUsage
      ? estimateUsd
      : Number.isFinite(result.usd) && result.usd > 0
        ? result.usd
        : 0
    await settleSafely(reservation, usd)
    agentLog(result.stopReason === 'refusal' ? 'warn' : 'info', {
      mode,
      usd,
      reason: 'ok',
      label,
      model: result.model,
      stopReason: result.stopReason,
    })
    return {
      ok: true,
      content: result.content,
      stopReason: result.stopReason,
      stopDetails: result.stopDetails,
      usd,
      model: result.model,
      fallbackRan: result.fallbackRan,
      mode,
      usage: {
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cacheReadTokens: result.cacheReadTokens,
        cacheCreationTokens: result.cacheCreationTokens,
      },
      agent: {
        todayUsd: budget.agent.todayUsd + usd,
        dailyCapUsd: budget.agent.dailyCapUsd,
      },
    }
  } catch (err) {
    if (errorName(err) === 'ClaudeApiError') {
      const status = (err as { status?: unknown }).status
      await settleSafely(reservation, 0)
      const detail = typeof status === 'number' ? `http_${status}` : 'http_error'
      // callClaudeMessages 는 본문 대신 오류 type 만 싣는다 — 그 type 만 남는다.
      const apiError = anthropicErrorSummary((err as { message?: unknown }).message)
      agentLog('warn', {
        mode,
        usd: 0,
        reason: 'error',
        label,
        detail,
        ...(apiError ? { apiError } : {}),
      })
      return { ok: false, reason: 'error', usd: 0, mode, detail }
    }
    // timeout / 네트워크 / abort / 응답 파싱 실패 — 과금됐을 수 있으므로 추정치를 유지한다.
    await settleSafely(reservation, estimateUsd)
    // 라우트 마감에 끊겼으면 'deadline' — 루프가 [이어서 진행] 으로 끝내고 continue 가 새 창으로
    // 같은 단계를 다시 보낸다(staged 는 그대로라 히스토리는 바뀌지 않는다).
    if (deadlineBound && Date.now() >= req.deadlineMs - 1500) {
      agentLog('warn', { mode, usd: estimateUsd, reason: 'deadline', label, detail: 'aborted' })
      return { ok: false, reason: 'deadline', usd: estimateUsd, mode, detail: 'aborted' }
    }
    agentLog('warn', { mode, usd: estimateUsd, reason: 'error', label, detail: 'transport' })
    return { ok: false, reason: 'error', usd: estimateUsd, mode, detail: 'transport' }
  }
}
