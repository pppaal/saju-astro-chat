/**
 * 공유 Claude (Anthropic) 클라이언트.
 *
 * - 우선순위: Claude → (GPT fallback은 호출처에서 결정)
 * - 프롬프트 캐싱: system 블록에 cache_control 마킹 (90% 입력 토큰 할인)
 * - 모델: 기본 Haiku 4.5 (premium은 호출 시 model 옵션으로 격상)
 */

import { fetchWithRetry } from '@/lib/http'
import { logger } from '@/lib/logger'
import { recordCounter, recordExternalCall } from '@/lib/metrics/index'
import { sanitizeForXmlTagBoundary } from '@/lib/llm/promptSafety'
import {
  MIN_MAX_TOKENS_ALWAYS_THINKING,
  modelAlwaysThinks,
  modelRejectsSampling,
  modelSupportsPrefill,
  modelUsesServerFallback,
  pricingFor,
  resolveLlmPolicy,
  type LlmFeature,
  type LlmPolicy,
  type ModelPricing,
} from '@/lib/config/llm-policy'

// 테스트들이 '@/lib/llm/claude' 를 factory 로 mock 하므로, 모델 능력 판정은 mock 되지
// 않는 llm-policy 에 두고 여기서는 재노출만 한다.
export { modelSupportsPrefill }

// 단가표·pricingFor 는 llm-policy 에 있다 (소셜 예약 추정치와 정산이 같은 표를 쓰게 — SSOT).

type AnthropicUsage = {
  input_tokens?: number
  output_tokens?: number
  cache_read_input_tokens?: number
  cache_creation_input_tokens?: number
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number }
  /** output_tokens 안에서 생각에 쓴 몫 — 주는 응답에만 있다. */
  output_tokens_details?: { thinking_tokens?: number }
}

type AnthropicUsageWithIterations = AnthropicUsage & {
  /** 시도(attempt)별 과금 내역 — 서버측 fallback 이 돌면 여러 개. 과금의 진실 공급원. */
  iterations?: Array<AnthropicUsage & { type?: string; model?: string }>
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0
}

/** usage 한 덩어리의 USD (캐시 쓰기 포함). TTL 별 내역이 있으면 그걸 쓰고, 없으면 1h 로 본다. */
function usageUsd(u: AnthropicUsage, p: ModelPricing): number {
  const cc = u.cache_creation
  let write5m = 0
  let write1h = 0
  if (
    cc &&
    (typeof cc.ephemeral_5m_input_tokens === 'number' ||
      typeof cc.ephemeral_1h_input_tokens === 'number')
  ) {
    write5m = num(cc.ephemeral_5m_input_tokens)
    write1h = num(cc.ephemeral_1h_input_tokens)
  } else {
    write1h = num(u.cache_creation_input_tokens)
  }
  return (
    (num(u.input_tokens) * p.input +
      num(u.output_tokens) * p.output +
      num(u.cache_read_input_tokens) * p.cacheRead +
      write5m * p.input * 1.25 +
      write1h * p.cacheWrite1h) /
    1_000_000
  )
}

/**
 * 호출 1건의 USD. `usage.iterations` 가 있으면 시도별 합(각 시도를 그 시도의 모델 단가로),
 * 없으면 최상위 usage 를 응답 모델(없으면 요청 모델) 단가로.
 */
export function calculateCallUsd(
  usage: AnthropicUsageWithIterations | undefined,
  servedModel: string | undefined,
  requestedModel: string
): number {
  if (!usage) return 0
  if (Array.isArray(usage.iterations) && usage.iterations.length > 0) {
    return usage.iterations.reduce(
      (sum, it) => sum + usageUsd(it ?? {}, pricingFor(it?.model ?? servedModel ?? requestedModel)),
      0
    )
  }
  return usageUsd(usage, pricingFor(servedModel ?? requestedModel))
}

/**
 * 호출 1건의 USD(지표용, main #1714 시그니처) — 캐시 쓰기 포함. TTL 별 내역이 있으면 그대로
 * (5분 = input × 1.25, 1시간 = cacheWrite1h), 없으면 이 모듈의 cache_control 이 전부 1h 라
 * 1h 로 본다. 단가는 llm-policy 의 pricingFor (표에 없는 모델은 최고 단가 — fail high).
 */
export function calculateUsdCost(model: string, usage: AnthropicUsage | undefined): number {
  if (!usage) return 0
  return usageUsd(usage, pricingFor(model))
}

export type ClaudeModel =
  | 'claude-haiku-4-5-20251001'
  | 'claude-sonnet-4-6'
  | 'claude-sonnet-5-5'
  | 'claude-opus-5-5'
  | 'claude-opus-5-6'

/** `output_config.effort` 값. effort 를 받는 모델만 보낸다 (기본 싼 모델은 400). */
export type ClaudeEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** `output_config.effort` 를 받는 모델. 그 외 모델엔 effort 를 보내지 않는다. */
const MODELS_WITH_EFFORT: ReadonlySet<string> = new Set<ClaudeModel>([
  'claude-sonnet-4-6',
  'claude-sonnet-5-5',
  'claude-opus-5-5',
  'claude-opus-5-6',
])

/**
 * `stop_reason: "refusal"` (HTTP 200) 을 검사해 ClaudeRefusalError 로 올리는 모델.
 * 기존 모델의 동작은 그대로 둔다 (응답 텍스트만 반환).
 */
const MODELS_WITH_REFUSAL_CHECK: ReadonlySet<string> = new Set<ClaudeModel>([
  'claude-opus-5-5',
  'claude-opus-5-6',
])

/** Anthropic 이 non-2xx 를 돌려줬을 때. 메시지는 기존 문자열 그대로 (테스트가 매칭). */
export class ClaudeApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ClaudeApiError'
    this.status = status
  }
}

/**
 * HTTP 200 + `stop_reason: "refusal"` (MODELS_WITH_REFUSAL_CHECK 에서만). 거절된 호출도
 * 과금되므로 비용(usd)을 싣고 던진다 — 예산 장부가 실제 지출을 기록할 수 있게.
 */
export class ClaudeRefusalError extends Error {
  readonly usd: number
  readonly model: string
  readonly category: string | null
  constructor(p: { usd: number; model: string; category: string | null }) {
    super(`Claude refusal${p.category ? `: ${p.category}` : ''}`)
    this.name = 'ClaudeRefusalError'
    this.usd = p.usd
    this.model = p.model
    this.category = p.category
  }
}

/**
 * 이어쓰기 지시 (prefill 미지원 모델용). 직전 assistant 턴이 잘린 답 본문이다.
 * 모델이 직전 답의 마지막 몇 단어를 글자 그대로 다시 쓰고 이어 쓰면, 앱
 * (claudeWithContinuation → joinContinuationSeam)이 그 겹친 부분을 잘라 내 한 답으로
 * 잇는다. 단어 중간에서 잘렸어도 겹침으로 정확히 이어진다.
 */
export const CONTINUATION_USER_INSTRUCTION =
  'Your previous reply was cut off by the length limit. Continue it. Begin your output by ' +
  'repeating the last few words of your previous reply exactly as written, character for ' +
  'character (including a final word that was cut off part-way), and then carry straight on ' +
  'from there. The app joins the two parts by matching those repeated words, so put nothing ' +
  'before them. Keep the same language, tone and formatting. Do not restart, summarise or ' +
  'repeat anything else, and do not add any preamble, label or acknowledgement.'

/** 정책의 effort 를 모델이 받을 때만 `output_config` 로 만든다. */
function effortConfig(
  model: string,
  effort: ClaudeEffort | undefined
): { output_config?: { effort: ClaudeEffort } } {
  if (!effort || !MODELS_WITH_EFFORT.has(model)) return {}
  return { output_config: { effort } }
}

/**
 * 정책의 thinking 'off' 를 `thinking: {type:'between_tools'}` 로 만든다 — `disabled` 를 400 으로
 * 거부하는 모델의 "생각 끔" 값. 이 모델만 받고(다른 모델은 400 → 그 외엔 필드 생략 = 기존 body
 * 그대로), `thinking` 안에 다른 필드를 둘 수 없으며, effort high 이하에서만 유효하다.
 */
const MODELS_WITH_BETWEEN_TOOLS: ReadonlySet<string> = new Set(['claude-sonnet-5-5'])
const EFFORTS_ALLOWING_THINKING_OFF: ReadonlySet<string> = new Set(['low', 'medium', 'high'])
function thinkingConfig(
  model: string,
  policy: Pick<LlmPolicy, 'thinking' | 'effort'>
): { thinking?: { type: 'between_tools' } } {
  if (policy.thinking !== 'off' || !MODELS_WITH_BETWEEN_TOOLS.has(model)) return {}
  if (policy.effort && !EFFORTS_ALLOWING_THINKING_OFF.has(policy.effort)) return {}
  return { thinking: { type: 'between_tools' } }
}

// 모델 선택의 진실 공급원은 src/lib/config/llm-policy.ts. 아래는 정책 표가
// 참조하는 상수 + 직접 import 하던 기존 호출처 호환용. 신규 코드는 model 을
// 직접 쓰지 말고 feature 라벨을 넘긴다.
export const PREMIUM_CLAUDE_MODEL: ClaudeModel = 'claude-sonnet-4-6'

/** 스트림 하나가 끝났을 때의 숫자(글은 없다). 서버측 fallback 이 돌았으면 토큰은 시도별 내역의 합. */
export interface ClaudeStreamReport {
  requestedModel: string
  servedModel: string
  fallback: boolean
  /** 마지막 usage 까지 왔는가. 아니면 outputTokens 는 실제보다 적다. */
  complete: boolean
  usage: {
    inputTokens: number
    outputTokens: number
    cacheReadTokens: number
    cacheWriteTokens: number
    thinkingTokens?: number
    usd: number
  }
}

/** 세기만 하는 쪽. 보내는 요청도 받는 글도 바꾸지 못하고, 던진 예외는 무시한다. */
export interface ClaudeCallObserver {
  /** 요청 하나를 보낸다. model 은 부르는 모델 — 답이 시작되지 않아도 안다. */
  onRequest?: (why: 'first' | 'retry' | 'continuation', model: string) => void
  onFinished?: (report: ClaudeStreamReport) => void
}

export interface CallClaudeOptions {
  /** 정적인 시스템 프롬프트. 자동으로 cache_control: ephemeral 마킹됨. */
  systemPrompt: string
  /** 동적 사용자 프롬프트. */
  userPrompt: string
  /**
   * 큰 + 거의 정적인 user-side 컨텍스트 (예: 차트 데이터, signals, 대화 히스토리).
   * 별도 user content 블록으로 들어가며 cache_control: ephemeral 마킹.
   * Anthropic은 1024+ 토큰 블록만 캐싱하므로 큰 컨텍스트에만 사용.
   * 같은 유저의 여러 호출에 걸쳐 재사용되면 cache_read 단가 (90% 할인) 적용.
   */
  cachedUserContext?: string
  /**
   * 이전 대화 턴 (user/assistant 번갈아). 제공되면 진짜 multi-turn으로 전송.
   * 첫 user 턴에는 cachedUserContext가 cached block으로 prepend됨.
   * userPrompt는 *마지막* user 턴으로 자동 append.
   * Counselor 같은 대화형 엔드포인트에서 직전 답변을 assistant role로
   * 정확히 인식시키기 위해 사용.
   */
  priorTurns?: Array<{ role: 'user' | 'assistant'; content: string }>
  /** 기본 1500. 큰 출력은 명시적으로 설정. */
  maxTokens?: number
  /**
   * 기본 0.7. 분류 작업은 0.2-0.3, 창작은 0.7-0.8.
   * 샘플링을 거부하는 모델(modelRejectsSampling)에선 무시된다 — 보내면 400.
   */
  temperature?: number
  /** 기본 40000ms. 정책에 timeoutMs 가 있으면 그 값 이상으로 올려진다. */
  timeoutMs?: number
  /**
   * 비용 정책 라벨. 지정하면 `src/lib/config/llm-policy.ts` 의 표가 모델·출력
   * cap·이어쓰기 횟수를 결정한다. 신규 호출처는 `model` 대신 이것을 쓴다.
   */
  feature?: LlmFeature
  /**
   * @deprecated 모델은 `feature` + llm-policy 로 결정한다. 직접 지정하면
   * feature 보다 우선하지만, 새 코드에선 쓰지 말 것 (비용 결정 분산 방지).
   * 미지정 + feature 미지정이면 기본 Haiku 4.5.
   */
  model?: ClaudeModel
  /** 호출 식별용 (메트릭/로그 태그). */
  label?: string
  /**
   * Continuation 용 prefill — 지정 시 messages 끝에
   * `{role:'assistant', content: prefillAssistant}` 추가. LLM 이 그 텍스트
   * 부터 *이어서* 작성 (preamble 없이). max_tokens 잘림 → 자동 이어쓰기
   * 패턴에서 사용. streamClaudeWithContinuation 참고.
   * prefill 을 거부하는 모델(Sonnet 4.6)에선 같은 텍스트를 assistant 턴으로 넣고
   * 그 뒤에 CONTINUATION_USER_INSTRUCTION user 턴을 붙인다 (messages 가 user 로 끝남).
   */
  prefillAssistant?: string
  /**
   * 스트림 종료 시 stop_reason 등 메타 정보 콜백. continuation 판단용.
   * stopReason 값: 'end_turn' | 'max_tokens' | 'stop_sequence' | null
   */
  onStreamComplete?: (info: { stopReason: string | null }) => void
  /** 스트림 호출을 세는 쪽(상담사 숫자 기록) — 스트림 경로만 부른다. 안 넘기면 하는 일이 없다. */
  observer?: ClaudeCallObserver
  /**
   * External AbortSignal — typically `req.signal` from the route handler.
   * When this aborts (client disconnects), we abort the upstream Anthropic
   * fetch and stop reading tokens. Without it the inner reader keeps
   * draining the open connection while Anthropic continues to bill output
   * tokens for a user who's already gone.
   */
  abortSignal?: AbortSignal
  /**
   * timeout · 네트워크 오류 뒤 전송 재시도 여부 (기본 true = 기존 동작). false 면 429/5xx 같은
   * 상태코드 재시도만 한다 — 첫 시도가 이미 과금됐을 수 있는 호출(예산 장부가 시도 1건만
   * 예약하는 소셜 호출)용. 끝난 timeout 은 호출자에게 그대로 올라간다.
   */
  retryOnTransportError?: boolean
}

export interface CallClaudeResult {
  /** 모든 `type === 'text'` 블록을 순서대로 이어 붙인 것 (thinking/fallback 블록 제외). */
  text: string
  inputTokens?: number
  cacheReadTokens?: number
  cacheCreateTokens?: number
  outputTokens?: number
  /** 이 호출의 USD (fallback 시도 포함 전 iteration, 1h 캐시 쓰기 포함). usage 없으면 0. */
  usd: number
  /** 메시지를 실제로 만든 모델 (응답 `model`, 없으면 요청 모델). */
  model: string
  /** 원본 stop_reason ('end_turn' | 'max_tokens' | ...) 또는 null. */
  stopReason: string | null
}

const ANTHROPIC_ENDPOINT = 'https://api.anthropic.com/v1/messages'
const ANTHROPIC_VERSION = '2023-06-01'

export function isClaudeAvailable(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY)
}

// Anthropic prompt-cache TTL extension (beta).
// Default ephemeral TTL is 5 minutes — too short for chat sessions where the
// user reads + thinks between turns. The beta header below + `ttl: '1h'` on
// each cache_control block extends the cache lifetime to 1 hour, so a
// typical multi-turn counselor session keeps re-hitting the cache instead
// of paying full input cost on every later turn.
const PROMPT_CACHE_BETA_HEADER = 'extended-cache-ttl-2025-04-11'
// 서버측 refusal fallback (베타). 거절되면 API 가 같은 호출 안에서 fallback 모델로
// 재실행한다. 캐시 베타와 콤마로 합쳐 한 헤더로 보낸다.
const SERVER_FALLBACK_BETA_HEADER = 'server-side-fallback-2026-07-01'
const CACHE_CONTROL_1H = { type: 'ephemeral' as const, ttl: '1h' as const }

/**
 * 스트림 한 번이 이 값(USD)을 넘으면 경고. 항상 생각하는 세대는 첫 턴(캐시 쓰기)이 평소에도
 * $0.1 을 넘으므로 문턱을 올린다 — 매 첫 턴 울리는 경고는 아무도 안 본다. 상담의 긴 답도 평소에는 넘지 않는
 * 자리다.
 */
const highCostStreamUsd = (model: string): number => (modelAlwaysThinks(model) ? 1 : 0.1)

// 모델별 최소 캐시 prefix (토큰). 이보다 짧은 prefix 는 cache_control 을 달아도
// "조용히" 캐시되지 않는다(에러 없음). Haiku 4.5 는 4096 이라, 1024~4095 토큰
// 프롬프트는 Sonnet 에선 캐시되지만 Haiku 에선 안 된다 — 캐시 미스 경고가 이
// 사각지대를 "버그"로 오탐하지 않도록 모델별 임계값을 쓴다.
const MIN_CACHE_PREFIX_TOKENS: Record<string, number> = {
  'claude-haiku-4-5-20251001': 4096,
  'claude-sonnet-4-6': 1024,
  'claude-sonnet-5-5': 512,
  'claude-opus-5-5': 512,
  'claude-opus-5-6': 512,
}

type UserMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'text'; text: string; cache_control: { type: 'ephemeral'; ttl?: '5m' | '1h' } }
    >

type AnthropicMessage = { role: 'user' | 'assistant'; content: UserMessageContent }

/**
 * userPrompt + 선택적인 cachedUserContext를 Anthropic messages content 형식으로 변환.
 * cachedUserContext가 있으면 두 블록 (cached + dynamic), 없으면 단순 string.
 */
function buildUserMessageContent(
  userPrompt: string,
  cachedUserContext?: string
): UserMessageContent {
  if (!cachedUserContext || !cachedUserContext.trim()) {
    return userPrompt
  }
  return [
    {
      type: 'text',
      text: cachedUserContext,
      cache_control: CACHE_CONTROL_1H,
    },
    { type: 'text', text: userPrompt },
  ]
}

type PriorTurnInput = { role: 'user' | 'assistant'; content: string }

/**
 * priorTurns 를 Anthropic Messages API 의 대화 규칙에 맞춘다 — 모든 호출자 공통 방어선.
 *  - 첫 메시지는 user 여야 한다: 앞쪽 assistant 턴은 버린다(라우트가 히스토리를 짝수 창으로
 *    자르면 창이 assistant 로 시작한다 — 궁합 상담사 5번째 질문부터 400).
 *  - 같은 role 이 연달아 오면 한 턴으로 합친다(빈 줄로 이음).
 *  - 내용이 비었거나 공백뿐인 턴은 버린다 — API 가 빈 text 블록을 거부한다. 실패한 턴
 *    (첫 토큰 전 업스트림 에러)이 클라에 빈 assistant 말풍선을 남기면 다음 요청마다 400 이었다(H2).
 * 정상 교대 대화는 그대로 통과한다(바이트 동일).
 */
export function normalizePriorTurns(
  turns: readonly PriorTurnInput[] | undefined
): PriorTurnInput[] {
  const out: PriorTurnInput[] = []
  for (const turn of turns ?? []) {
    if (turn.role !== 'user' && turn.role !== 'assistant') continue
    if (typeof turn.content !== 'string' || turn.content.trim() === '') continue
    if (out.length === 0 && turn.role !== 'user') continue
    const prev = out[out.length - 1]
    if (prev && prev.role === turn.role) {
      prev.content = `${prev.content}\n\n${turn.content}`
      continue
    }
    out.push({ role: turn.role, content: turn.content })
  }
  return out
}

/**
 * priorTurns + userPrompt + cachedUserContext를 Anthropic messages 배열로.
 * - priorTurns가 비어있으면 기존처럼 단일 user 메시지 (snapshot + userPrompt).
 * - priorTurns가 있으면 진짜 multi-turn: 첫 user 턴에 snapshot이 cached
 *   block으로 prepend되고, 그 뒤로 alternation, 마지막에 userPrompt 추가.
 *   (assistant 답변을 LLM이 자기 발화로 정확히 인식하게 됨)
 * - priorTurns 는 normalizePriorTurns 로 먼저 정리한다(첫 턴 user · 같은 role 연속 병합).
 *   마지막 prior 가 답 없는 user 턴이면 현재 질문을 그 턴에 이어 붙여 user 연속을 피한다.
 */
function buildMessages(
  userPrompt: string,
  cachedUserContext?: string,
  rawPriorTurns?: PriorTurnInput[]
): AnthropicMessage[] {
  const priorTurns = normalizePriorTurns(rawPriorTurns)
  if (priorTurns.length === 0) {
    return [{ role: 'user', content: buildUserMessageContent(userPrompt, cachedUserContext) }]
  }
  // Defense-in-depth — every entry into this function gets priorTurns
  // content scrubbed of `<`/`>` so a stale route that forgot to call
  // sanitizePriorTurns still can't smuggle a tag-close into the prompt
  // window. Routes should also call sanitizePriorTurns at the boundary
  // (which additionally validates role and caps length). See promptSafety.ts.
  const messages: AnthropicMessage[] = []
  let snapshotAttached = false
  for (const turn of priorTurns) {
    const safeContent = sanitizeForXmlTagBoundary(turn.content)
    if (!snapshotAttached && turn.role === 'user' && cachedUserContext?.trim()) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: cachedUserContext, cache_control: CACHE_CONTROL_1H },
          { type: 'text', text: safeContent },
        ],
      })
      snapshotAttached = true
    } else {
      messages.push({ role: turn.role, content: safeContent })
    }
  }
  // 멀티턴 대화 히스토리 캐싱 — 마지막 prior turn 의 마지막 블록에 cache_control
  // breakpoint 를 찍어, 다음 턴부터 system+컨텍스트+직전 대화 전체가 cache read
  // 로 들어가게 한다. 이전엔 priorTurns 에 마커가 없어 매 턴 대화 히스토리가
  // full-price 로 재처리됐다(긴 세션일수록 손해). breakpoint 개수: system +
  // cachedUserContext + 여기 = 최대 3개로 한도(4) 이내.
  const lastPrior = messages[messages.length - 1]
  if (lastPrior) {
    if (typeof lastPrior.content === 'string') {
      lastPrior.content = [
        { type: 'text', text: lastPrior.content, cache_control: CACHE_CONTROL_1H },
      ]
    } else if (Array.isArray(lastPrior.content) && lastPrior.content.length > 0) {
      const i = lastPrior.content.length - 1
      lastPrior.content[i] = { ...lastPrior.content[i], cache_control: CACHE_CONTROL_1H }
    }
  }
  // Latest user question
  if (!snapshotAttached && cachedUserContext?.trim()) {
    // priorTurns에 user 턴이 없었으면 (희귀 케이스) 마지막 user에 붙임
    messages.push({
      role: 'user',
      content: buildUserMessageContent(userPrompt, cachedUserContext),
    })
  } else if (lastPrior && lastPrior.role === 'user' && Array.isArray(lastPrior.content)) {
    // 마지막 prior 가 답 없는 user 턴(직전 턴 실패 등) — user 를 연달아 보내지 않고
    // 현재 질문을 같은 user 턴의 다음 블록으로 잇는다.
    lastPrior.content = [...lastPrior.content, { type: 'text', text: userPrompt }]
  } else {
    messages.push({ role: 'user', content: userPrompt })
  }
  return messages
}

interface AnthropicRequest {
  model: string
  timeoutMs: number
  headers: Record<string, string>
  /** JSON 직렬화된 body (기존 모델은 키 순서까지 14c367f 와 동일 — requestShape 테스트가 고정). */
  body: string
}

/**
 * callClaude / callClaudeStream 공용 요청 빌더 (모델 세대별 규칙을 한 곳에서).
 *
 * - 그 외 모델: 헤더·body(키 순서 포함)가 main(#1714)의 callClaude/callClaudeStream 과
 *   바이트 단위로 같다.
 *   body = model, max_tokens, [temperature], [output_config], [thinking], [stream], system, messages
 *   샘플링을 거부하는 모델(modelRejectsSampling)엔 temperature 를 보내지 않고(옵션 무시),
 *   thinking 은 정책 'off' + between_tools 모델일 때만 (thinkingConfig).
 * - 항상 생각하는 세대(modelAlwaysThinks — 소셜·상담 모델): temperature 를 보내지 않고(옵션 무시),
 *   output_config.effort 를 항상 명시(정책 미지정 ⇒ 'medium'), thinking 필드는 생략,
 *   max_tokens 는 최소 4000 (생각 토큰 여유). 서버측 fallback 모델이면
 *   `fallbacks: "default"` + 베타 헤더(캐시 베타와 콤마로 결합).
 * - prefill 은 스트림 경로에서만: prefill 을 거부하는 모델은 user 턴 이어쓰기로 보낸다.
 */
function buildAnthropicRequest(
  opts: CallClaudeOptions,
  apiKey: string,
  mode: { stream: boolean; defaultMaxTokens: number; defaultTimeoutMs: number }
): AnthropicRequest {
  const {
    systemPrompt,
    userPrompt,
    cachedUserContext,
    priorTurns,
    maxTokens: explicitMaxTokens = mode.defaultMaxTokens,
    temperature = 0.7,
    timeoutMs: requestedTimeoutMs = mode.defaultTimeoutMs,
    model: explicitModel,
    feature,
    prefillAssistant,
  } = opts

  // 비용 정책(SSOT) 적용: 모델·출력 cap 은 라우트가 아니라 llm-policy 가 정한다.
  // 명시적 model 은 (deprecated) 호환을 위해 우선하되, 출력은 항상 정책 cap 으로 clamp.
  const policy = resolveLlmPolicy(feature)
  const model = explicitModel ?? policy.model
  const alwaysThinking = modelAlwaysThinks(model)
  const cappedMaxTokens = Math.min(explicitMaxTokens, policy.maxOutputTokens)
  const maxTokens = alwaysThinking
    ? Math.max(MIN_MAX_TOKENS_ALWAYS_THINKING, cappedMaxTokens)
    : cappedMaxTokens
  const timeoutMs =
    typeof policy.timeoutMs === 'number' && policy.timeoutMs > 0
      ? Math.max(requestedTimeoutMs, policy.timeoutMs)
      : requestedTimeoutMs

  // Build messages — 스트림에서 prefillAssistant 가 있으면 assistant 턴 append
  // (Anthropic prefill 패턴 — LLM 이 그 텍스트 부터 이어서 작성).
  // prefill 을 거부하는 모델(마지막 assistant 턴 → 400)은 잘린 답을
  // assistant 턴으로 넣고 "이어서 써라" user 턴을 덧붙여 messages 가 user 로 끝나게 한다.
  const messages = buildMessages(userPrompt, cachedUserContext, priorTurns) as Array<{
    role: 'user' | 'assistant'
    content: unknown
  }>
  if (mode.stream && prefillAssistant && prefillAssistant.length > 0) {
    messages.push({ role: 'assistant', content: prefillAssistant })
    if (!modelSupportsPrefill(model)) {
      messages.push({ role: 'user', content: CONTINUATION_USER_INSTRUCTION })
    }
  }

  const system = [{ type: 'text', text: systemPrompt, cache_control: CACHE_CONTROL_1H }]
  const serverFallback = modelUsesServerFallback(model)

  const body = alwaysThinking
    ? {
        model,
        max_tokens: maxTokens,
        output_config: { effort: policy.effort ?? ('medium' as ClaudeEffort) },
        ...(mode.stream ? { stream: true } : {}),
        system,
        messages,
        ...(serverFallback ? { fallbacks: 'default' } : {}),
      }
    : {
        model,
        max_tokens: maxTokens,
        ...(modelRejectsSampling(model) ? {} : { temperature }),
        ...effortConfig(model, policy.effort),
        ...thinkingConfig(model, policy),
        ...(mode.stream ? { stream: true } : {}),
        system,
        messages,
      }

  return {
    model,
    timeoutMs,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'anthropic-beta': serverFallback
        ? `${PROMPT_CACHE_BETA_HEADER},${SERVER_FALLBACK_BETA_HEADER}`
        : PROMPT_CACHE_BETA_HEADER,
    },
    body: JSON.stringify(body),
  }
}

export async function callClaude(opts: CallClaudeOptions): Promise<CallClaudeResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set')
  }

  const { label = 'claude', abortSignal } = opts
  const request = buildAnthropicRequest(opts, apiKey, {
    stream: false,
    defaultMaxTokens: 1500,
    defaultTimeoutMs: 40000,
  })
  const { model } = request

  const response = await fetchWithRetry(
    ANTHROPIC_ENDPOINT,
    {
      method: 'POST',
      headers: request.headers,
      body: request.body,
      // 호출자 abortSignal(보통 req.signal)을 fetch 에 연결한다. 직전엔 무시돼,
      // 클라이언트가 끊겨도 비-스트리밍 Claude 호출이 끝까지 진행되며 출력 토큰이
      // 계속 청구됐다. fetchWithRetry 가 이 signal 을 내부 timeout 컨트롤러와 합친다.
      signal: abortSignal,
    },
    {
      maxRetries: 1,
      initialDelayMs: 700,
      maxDelayMs: 4000,
      timeoutMs: request.timeoutMs,
      ...(opts.retryOnTransportError === false ? { retryOnTransportError: false } : {}),
      retryStatusCodes: [408, 409, 425, 429, 500, 502, 503, 504, 529],
      onRetry: (attempt, error, delayMs) => {
        logger.warn(`[${label}] Claude retry scheduled`, {
          attempt,
          delayMs,
          reason: error.message,
        })
      },
    }
  )

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new ClaudeApiError(
      response.status,
      `Claude API error: ${response.status} ${errorText.slice(0, 280)}`
    )
  }

  const rawText = await response.text().catch(() => '')
  let data: {
    model?: string
    content?: Array<{ type: string; text?: string }>
    stop_reason?: string | null
    stop_details?: { category?: string | null } | null
    usage?: AnthropicUsageWithIterations
  } | null = null
  try {
    data = JSON.parse(rawText)
  } catch (err) {
    logger.warn(`[${label}] Claude JSON parse failed`, {
      error: err instanceof Error ? err.message : String(err),
      preview: rawText.slice(0, 280),
    })
    throw new Error('Claude response parse failed')
  }

  // 항상 생각하는 세대(소셜 모델): text 블록만, 순서대로 이어 붙인다 (thinking / fallback
  // 블록은 무시 — fallback 경계에서 text 가 둘로 나뉠 수 있다). 그 외 모델은 main 과 같이
  // "첫 text 블록" 그대로 — 기존 기능의 응답 해석을 바꾸지 않는다.
  const text = !Array.isArray(data?.content)
    ? ''
    : modelAlwaysThinks(model)
      ? data.content
          .filter((c) => c?.type === 'text' && typeof c.text === 'string')
          .map((c) => c.text as string)
          .join('')
      : data.content.find((c) => c.type === 'text')?.text || ''
  const servedModel = typeof data?.model === 'string' && data.model ? data.model : model
  const stopReason = typeof data?.stop_reason === 'string' ? data.stop_reason : null
  const usd = calculateCallUsd(data?.usage, servedModel, model)

  if (data?.usage) {
    const usage = data.usage
    // cache hit ratio = cache_read / (cache_read + uncached input). 새 prefix
    // 첫 호출은 write 만 발생하므로 ratio=0; 같은 prefix 재방문이 일어나면
    // ratio 가 올라간다. 엔드포인트별 가시성 확보를 위해 매 호출 로깅.
    const cacheReadTokens = usage.cache_read_input_tokens || 0
    const cacheCreateTokens = usage.cache_creation_input_tokens || 0
    const uncachedInput = usage.input_tokens || 0
    const cacheable = cacheReadTokens + uncachedInput
    const cacheHitRatio = cacheable > 0 ? cacheReadTokens / cacheable : 0
    logger.info(`[${label}] Claude usage`, {
      input: uncachedInput,
      output: usage.output_tokens,
      cacheRead: cacheReadTokens,
      cacheCreate: cacheCreateTokens,
      cacheHitRatio: cacheHitRatio.toFixed(3),
      model,
      // fallback 이 대신 응답했을 때만 — 기존 모델 로그 모양은 그대로.
      ...(servedModel !== model ? { servedModel } : {}),
    })
    recordCounter('claude.cache.hit_ratio_x1000', Math.round(cacheHitRatio * 1000), {
      model,
      label,
    })
    // 모델 최소 prefix 를 넘는 큰 호출인데 hit ratio 가 0 이면 prefix 가 매번
    // 달라지는(silent invalidator) 신호 — 경고로 surface. 임계값을 모델별 최소
    // 캐시 prefix 로 둬서, Haiku 사각지대(<4096) 의 "어차피 캐시 불가" 케이스를
    // 진짜 버그로 오탐하지 않는다.
    const minCachePrefix = MIN_CACHE_PREFIX_TOKENS[model] ?? 1024
    if (cacheable > minCachePrefix && cacheHitRatio < 0.05 && cacheCreateTokens === 0) {
      logger.warn(`[${label}] Claude cache miss on large prefix`, {
        cacheable,
        minCachePrefix,
        cacheReadTokens,
        cacheCreateTokens,
        model,
      })
    }
    // 비용 모니터링 — metric 카운터로 token + USD 추적.
    // Anthropic dashboard나 외부 모니터링이 polling/scrape 가능.
    // usd 는 위에서 계산 (캐시 쓰기·fallback iteration 포함 — 예전엔 캐시 쓰기가 빠져
    // usd_micro 가 과소계상됐다).
    recordCounter('claude.tokens.input', usage.input_tokens || 0, { model: model, label })
    recordCounter('claude.tokens.output', usage.output_tokens || 0, { model: model, label })
    recordCounter('claude.tokens.cache_read', usage.cache_read_input_tokens || 0, {
      model: model,
      label,
    })
    recordCounter('claude.cost.usd_micro', Math.round(usd * 1_000_000), {
      model: model,
      label,
    })
    recordExternalCall('anthropic', model, 'success', 0, {
      input: usage.input_tokens,
      output: usage.output_tokens,
    })
    // 호출당 임계값 초과 시 alert (1 호출 $0.10 = 100,000 micro)
    if (usd > 0.1) {
      logger.warn(`[${label}] Claude high-cost call`, {
        model: model,
        usd: usd.toFixed(4),
        input: usage.input_tokens,
        output: usage.output_tokens,
      })
    }
  }

  // 거절 (HTTP 200 + stop_reason 'refusal') — 텍스트를 읽기 *전에* 검사한다.
  // 서버측 fallback 까지 거절한 경우에만 여기 도달. 비용은 이미 발생했으므로 싣고 던진다.
  if (MODELS_WITH_REFUSAL_CHECK.has(model) && stopReason === 'refusal') {
    const category =
      typeof data?.stop_details?.category === 'string' ? data.stop_details.category : null
    logger.warn(`[${label}] Claude refusal`, {
      model,
      servedModel,
      category,
      usd: usd.toFixed(4),
    })
    recordCounter('claude.refusal', 1, { model, label })
    throw new ClaudeRefusalError({ usd, model: servedModel, category })
  }

  return {
    text,
    inputTokens: data?.usage?.input_tokens,
    outputTokens: data?.usage?.output_tokens,
    cacheReadTokens: data?.usage?.cache_read_input_tokens,
    cacheCreateTokens: data?.usage?.cache_creation_input_tokens,
    usd,
    model: servedModel,
    stopReason,
  }
}

/**
 * H8 — 스트리밍 첫 호출이 일시적 오류(429 rate limit / 529 overloaded / 5xx)로 실패하면
 * 한 번만 재시도한다. 대기: retry-after(초 또는 HTTP-date)를 존중하되 5 초 상한, 없으면 1.5 초.
 */
const STREAM_RETRY_STATUSES = new Set([429, 500, 502, 503, 504, 529])
const STREAM_RETRY_DEFAULT_MS = 1500
const STREAM_RETRY_MAX_MS = 5000
/**
 * 재시도는 첫 토큰 마감(호출 시작 + timeoutMs)을 늘리지 않는다 — 타이머는 재무장하지 않는다.
 * 과금 라우트는 그 마감의 abort → 환불이 플랫폼 maxDuration 전에 돌아야 한다(재시도가 마감을
 * 'T + 대기 + timeoutMs' 로 밀면 함수가 먼저 죽어 환불이 안 돈다). 그래서 실패 응답이 늦게 온
 * 경우(게이트웨이 504 등: 이미 몇 초 쓴 것)와, 대기 뒤 남은 예산이 이 바닥보다 적은 경우엔 재시도하지
 * 않고 예전처럼 바로 실패(→ 환불)한다.
 */
export const STREAM_RETRY_MAX_ELAPSED_MS = 5000
export const STREAM_RETRY_MIN_BUDGET_MS = 10000

export function streamRetryDelayMs(retryAfter: string | null, nowMs: number = Date.now()): number {
  if (retryAfter) {
    const trimmed = retryAfter.trim()
    let ms = NaN
    if (/^\d+(\.\d+)?$/.test(trimmed)) ms = Number(trimmed) * 1000
    else {
      const at = Date.parse(trimmed)
      if (Number.isFinite(at)) ms = at - nowMs
    }
    if (Number.isFinite(ms)) return Math.min(Math.max(ms, 0), STREAM_RETRY_MAX_MS)
  }
  return STREAM_RETRY_DEFAULT_MS
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(t)
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }
    const t = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** 끝난 스트림의 usage → 세는 쪽에 줄 숫자. 토큰도 값(calculateCallUsd)처럼 시도별 내역이 있으면 그 합. */
function streamReport(
  requestedModel: string,
  servedModel: string,
  usage: AnthropicUsageWithIterations,
  complete: boolean
): ClaudeStreamReport {
  const tries = usage.iterations?.length ? usage.iterations : [usage]
  const total = (read: (u: AnthropicUsage) => unknown) =>
    tries.reduce((sum, t) => sum + num(read(t ?? {})), 0)
  const stoodIn = usage.iterations?.filter((t) => t?.type === 'fallback_message').pop()
  const served = stoodIn?.model ?? servedModel
  const thinking = usage.output_tokens_details?.thinking_tokens
  return {
    requestedModel,
    servedModel: served,
    fallback: !!stoodIn || served !== requestedModel,
    complete,
    usage: {
      inputTokens: total((u) => u.input_tokens),
      outputTokens: total((u) => u.output_tokens),
      cacheReadTokens: total((u) => u.cache_read_input_tokens),
      cacheWriteTokens: total((u) => u.cache_creation_input_tokens),
      ...(typeof thinking === 'number' ? { thinkingTokens: thinking } : {}),
      usd: calculateCallUsd(usage, served, requestedModel),
    },
  }
}

/**
 * Streaming Claude — SSE 형식 token-by-token 출력.
 * 사용처: counselor chat-stream (Python backend `/ask-stream` 대체).
 *
 * @returns ReadableStream<string> — 각 chunk가 token text
 */
export async function callClaudeStream(opts: CallClaudeOptions): Promise<ReadableStream<string>> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set')
  }
  const {
    label = 'claude-stream',
    onStreamComplete,
    abortSignal,
    prefillAssistant,
    observer,
  } = opts

  // 비용 정책(SSOT) 적용 — callClaude 와 같은 빌더. 모델·출력 cap 은 llm-policy 가 정한다.
  // prefill 을 거부하는 모델은 빌더가 user 턴 이어쓰기로 바꿔 보낸다.
  const request = buildAnthropicRequest(opts, apiKey, {
    stream: true,
    defaultMaxTokens: 2000,
    defaultTimeoutMs: 60000,
  })
  const { model, timeoutMs } = request

  const controller = new AbortController()
  // 옛 코드: setTimeout(..., timeoutMs) 가 stream 전체 시간을 제한 → 긴 답변
  // (Sonnet + 2500 토큰 continuation 등) 도중 abort 됨. CHAT timeout 이
  // 처음 응답 헤더 받을 때까지 / 매 chunk 간 idle 만 제한하도록 분리.
  // initial header timeout: timeoutMs (응답 시작 안 하면 abort).
  // chunk-idle timeout: 같은 timeoutMs (마지막 chunk 후 idle 시 abort, chunk 마다 reset).
  let timer: ReturnType<typeof setTimeout> = setTimeout(() => controller.abort(), timeoutMs)
  // 첫 토큰 마감의 기준 시각 — H8 재시도가 남은 예산을 잰다(마감 자체는 위 타이머 그대로).
  const firstTokenClockStart = Date.now()
  const resetIdleTimer = () => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort(), timeoutMs)
  }
  // Forward the caller's abort (client disconnect) into the upstream fetch.
  // If the caller already aborted, abort synchronously before fetch starts.
  let onExternalAbort: (() => void) | null = null
  if (abortSignal) {
    if (abortSignal.aborted) {
      controller.abort()
    } else {
      onExternalAbort = () => controller.abort()
      abortSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  const startStream = (why: 'first' | 'retry' | 'continuation') => {
    try {
      observer?.onRequest?.(why, model)
    } catch {
      /* 세는 쪽의 예외가 호출을 깨지 않게 */
    }
    return fetch(ANTHROPIC_ENDPOINT, {
      method: 'POST',
      headers: request.headers,
      body: request.body,
      signal: controller.signal,
    })
  }

  const releaseExternalAbort = () => {
    if (onExternalAbort && abortSignal) {
      abortSignal.removeEventListener('abort', onExternalAbort)
    }
  }

  let response: Response
  try {
    response = await startStream(prefillAssistant ? 'continuation' : 'first')
    // H8 — 첫 토큰 전에 Anthropic 이 429/529/5xx 로 답하면 한 번만 짧게 기다렸다 재시도.
    // 이 시점엔 클라이언트에 아무 바이트도 안 나갔다. prefillAssistant(=이미 보낸 텍스트의
    // continuation)는 재시도하지 않는다 — 스트리밍이 시작된 뒤엔 절대 재시도 금지.
    // 첫 토큰 마감은 그대로다: 타이머를 재무장하지 않으므로 재시도 요청도 처음 요청의
    // 마감(시작 + timeoutMs)에 abort 된다. 실패가 늦게 왔거나 남은 예산이 바닥보다 적으면 건너뛴다.
    if (
      !prefillAssistant &&
      STREAM_RETRY_STATUSES.has(response.status) &&
      !controller.signal.aborted
    ) {
      const delayMs = streamRetryDelayMs(response.headers?.get?.('retry-after') ?? null)
      const elapsedMs = Date.now() - firstTokenClockStart
      const budgetAfterDelayMs = timeoutMs - elapsedMs - delayMs
      if (
        elapsedMs <= STREAM_RETRY_MAX_ELAPSED_MS &&
        budgetAfterDelayMs >= STREAM_RETRY_MIN_BUDGET_MS
      ) {
        try {
          await response.body?.cancel()
        } catch {
          // 버릴 에러 본문 — 무시
        }
        logger.warn('[claude] stream start failed — retrying once', {
          label,
          status: response.status,
          delayMs,
          elapsedMs,
        })
        recordCounter('claude.stream.retry', 1, { label, status: String(response.status) })
        await abortableSleep(delayMs, controller.signal)
        response = await startStream('retry')
      } else {
        logger.warn('[claude] stream start failed — no retry (first-token budget)', {
          label,
          status: response.status,
          delayMs,
          elapsedMs,
          timeoutMs,
        })
      }
    }
  } catch (err) {
    clearTimeout(timer)
    releaseExternalAbort()
    throw err
  }

  if (!response.ok || !response.body) {
    clearTimeout(timer)
    releaseExternalAbort()
    const errText = await response.text().catch(() => '')
    throw new ClaudeApiError(
      response.status,
      `Claude stream error: ${response.status} ${errText.slice(0, 200)}`
    )
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  return new ReadableStream<string>({
    async start(streamController) {
      let buffer = ''
      let inputTokens = 0
      let outputTokens = 0
      let cacheReadTokens = 0
      let cacheCreateTokens = 0
      let cacheCreation: AnthropicUsage['cache_creation'] = undefined
      let capturedStopReason: string | null = null
      let refusalCategory: string | null = null
      // 서버측 fallback 이 대신 답하면 그 모델 단가로, 시도별 내역이 있으면 그 합으로 과금된다.
      let servedModel = model
      let iterations: AnthropicUsageWithIterations['iterations'] = undefined
      let thinkingDetails: AnthropicUsage['output_tokens_details'] = undefined
      let usageIsFinal = false
      let observed = false
      const tellObserver = () => {
        if (observed || !observer?.onFinished) return
        observed = true
        try {
          const usage = {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cache_read_input_tokens: cacheReadTokens,
            cache_creation_input_tokens: cacheCreateTokens,
            cache_creation: cacheCreation,
            output_tokens_details: thinkingDetails,
            iterations,
          }
          observer.onFinished(streamReport(model, servedModel, usage, usageIsFinal))
        } catch {
          /* 세는 쪽의 예외가 스트림을 깨지 않게 */
        }
      }
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          // 매 chunk 도착 시 idle timer reset — 긴 답변도 chunk 가 꾸준히 흐르면 abort 안 됨.
          resetIdleTimer()
          buffer += decoder.decode(value, { stream: true })
          // SSE format: each event is "data: {...}\n\n"
          let idx
          while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const block = buffer.slice(0, idx)
            buffer = buffer.slice(idx + 2)
            const dataLine = block.split('\n').find((l) => l.startsWith('data: '))
            if (!dataLine) continue
            const json = dataLine.slice(6).trim()
            if (json === '[DONE]') continue
            type StreamUsage = AnthropicUsageWithIterations
            let event: {
              type?: string
              delta?: {
                text?: string
                type?: string
                stop_reason?: string
                stop_details?: { category?: string | null } | null
              }
              message?: { model?: string; usage?: StreamUsage }
              usage?: StreamUsage
              error?: { type?: string; message?: string }
            }
            try {
              event = JSON.parse(json)
            } catch {
              // partial JSON — skip this block (다음 chunk 에서 이어 파싱)
              continue
            }
            // Anthropic SSE 는 업스트림 과부하/오류를 `event: error` 로 흘린다
            // (overloaded_error 등). 직전엔 어떤 분기에도 안 걸려 *무음 누락* 되어
            // 잘린 답이 정상 완료처럼 끝나 과금됐다. 명시적으로 throw 해 outer catch
            // 가 stream 을 error 시키고, 소비자(claudeSSE)가 빈/부분으로 환불·복구.
            if (event.type === 'error') {
              const e = event.error
              throw new Error(
                `Claude stream error: ${e?.type ?? 'unknown'}${e?.message ? ` — ${e.message}` : ''}`
              )
            }
            if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
              const text = event.delta.text || ''
              if (text) streamController.enqueue(text)
            } else if (event.type === 'message_start' && event.message?.usage) {
              inputTokens = event.message.usage.input_tokens || 0
              cacheReadTokens = event.message.usage.cache_read_input_tokens || 0
              cacheCreateTokens = event.message.usage.cache_creation_input_tokens || 0
              cacheCreation = event.message.usage.cache_creation
              if (event.message.model && modelUsesServerFallback(model)) {
                servedModel = event.message.model
              }
            } else if (event.type === 'message_delta') {
              if (event.usage) {
                outputTokens = event.usage.output_tokens || 0
                iterations = event.usage.iterations
                thinkingDetails = event.usage.output_tokens_details
                usageIsFinal = true
              }
              // stop_reason 은 message_delta.delta.stop_reason 으로 옴.
              if (event.delta?.stop_reason) capturedStopReason = event.delta.stop_reason
              if (event.delta?.stop_details) {
                refusalCategory = event.delta.stop_details.category ?? null
              }
            }
          }
        }
        // 안전 분류기 거절(refusal). 이어쓰기는 max_tokens 에서만 돌고, 빈 출력이면
        // 소비자(claudeSSE)의 기존 빈 응답 경로가 처리한다 — 여기선 기록만.
        if (capturedStopReason === 'refusal') {
          logger.warn(`[${label}] Claude stream refusal`, {
            model,
            category: refusalCategory,
            outputTokens,
          })
        }
        // 비용 + 캐시 모니터링 — 비스트림 callClaude 와 같은 지표(USD 포함, 캐시 쓰기 포함).
        // 상담사 두 라우트는 이 경로만 타므로 예전엔 usd_micro 가 아예 안 쌓였다.
        if (inputTokens || outputTokens || cacheReadTokens || cacheCreateTokens) {
          const cacheable = cacheReadTokens + inputTokens
          const cacheHitRatio = cacheable > 0 ? cacheReadTokens / cacheable : 0
          logger.info(`[${label}] Claude stream usage`, {
            input: inputTokens,
            output: outputTokens,
            cacheRead: cacheReadTokens,
            cacheCreate: cacheCreateTokens,
            cacheHitRatio: cacheHitRatio.toFixed(3),
            model,
            ...(servedModel !== model ? { servedModel } : {}),
          })
          recordCounter('claude.tokens.input', inputTokens, { model, label })
          recordCounter('claude.tokens.output', outputTokens, { model, label })
          recordCounter('claude.tokens.cache_read', cacheReadTokens, { model, label })
          recordCounter('claude.cache.hit_ratio_x1000', Math.round(cacheHitRatio * 1000), {
            model,
            label,
          })
          const usd = calculateCallUsd(
            {
              input_tokens: inputTokens,
              output_tokens: outputTokens,
              cache_read_input_tokens: cacheReadTokens,
              cache_creation_input_tokens: cacheCreateTokens,
              cache_creation: cacheCreation,
              iterations,
            },
            servedModel,
            model
          )
          recordCounter('claude.cost.usd_micro', Math.round(usd * 1_000_000), { model, label })
          recordExternalCall('anthropic', model, 'success', 0, {
            input: inputTokens,
            output: outputTokens,
          })
          if (usd > highCostStreamUsd(model)) {
            logger.warn(`[${label}] Claude high-cost stream call`, {
              model,
              usd: usd.toFixed(4),
              input: inputTokens,
              output: outputTokens,
              cacheCreate: cacheCreateTokens,
            })
          }
          if (cacheable > 2000 && cacheHitRatio < 0.05 && cacheCreateTokens === 0) {
            logger.warn(`[${label}] Claude stream cache miss on large prefix`, {
              cacheable,
              cacheReadTokens,
              cacheCreateTokens,
              model,
            })
          }
        }
      } catch (err) {
        recordExternalCall('anthropic', model, 'error', 0, {})
        // 읽는 쪽이 이 에러로 턴을 닫기 전에 센다.
        tellObserver()
        streamController.error(err)
      } finally {
        tellObserver()
        clearTimeout(timer)
        // Reader cleanup — 옛 코드는 throw 후 reader 가 lock 된 채 남아 HTTP
        // 연결이 풀에 안 돌아가고 Anthropic 빌링도 계속 됐다. cancel 로
        // upstream 끊고 reader 해제.
        try {
          await reader.cancel()
        } catch {
          /* 이미 닫혔거나 abort — 무시 */
        }
        if (onExternalAbort && abortSignal) {
          abortSignal.removeEventListener('abort', onExternalAbort)
        }
        // continuation 판단용 메타 콜백 — close 전에 호출 (consumer 가 다음
        // round 결정 가능). 콜백 에러는 절대 stream 깨지 않도록 swallow.
        try {
          onStreamComplete?.({ stopReason: capturedStopReason })
        } catch {
          /* never break the stream on callback error */
        }
        streamController.close()
      }
    },
  })
}

// ── 도구 호출 루프용 Messages 호출 (소셜 어드민 에이전트) ────────────────────────
// 기존 callClaude / callClaudeStream / buildAnthropicRequest 와 완전히 분리된 경로다 —
// 기존 요청은 바이트 단위로 고정돼 있고(requestShape 테스트), 여기서 도구·콘텐츠 블록을
// 다루는 요청을 따로 만든다. 공유하는 것은 돈 계산(calculateCallUsd)과 전송
// (fetchWithRetry, 엔드포인트, ClaudeApiError)뿐.

/** cache_control — 이 클라이언트는 전부 1시간 TTL. */
export type ClaudeCacheControl = { type: 'ephemeral'; ttl: '1h' }

/** 응답 블록은 받은 그대로 보관한다 — 모르는 type 도 그대로 (verbatim). */
export type ClaudeContentBlock =
  | { type: 'text'; text: string; cache_control?: ClaudeCacheControl }
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | {
      type: 'tool_result'
      tool_use_id: string
      content: string
      is_error?: true
      cache_control?: ClaudeCacheControl
    }
  | { type: 'fallback'; from: { model: string }; to: { model: string } }
  | { type: string; [key: string]: unknown }

export interface ClaudeMessageParam {
  role: 'user' | 'assistant' | 'system'
  content: string | ClaudeContentBlock[]
}

export interface ClaudeToolDefinition {
  name: string
  description: string
  input_schema: Record<string, unknown>
  strict: true
}

export interface CallClaudeMessagesOptions {
  /** 필수 — 모델·effort·출력 상한은 정책(llm-policy)이 정한다. */
  feature: LlmFeature
  system: Array<{ type: 'text'; text: string; cache_control?: ClaudeCacheControl }>
  tools: readonly ClaudeToolDefinition[]
  messages: ClaudeMessageParam[]
  /** 정책 상한으로 clamp, 항상 생각하는 모델은 최소 4000. */
  maxTokens?: number
  timeoutMs?: number
  abortSignal?: AbortSignal
  label?: string
}

export interface CallClaudeMessagesResult {
  /** response.content — 파싱한 그대로, 거르지 않는다. */
  content: ClaudeContentBlock[]
  stopReason: string | null
  stopDetails: Record<string, unknown> | null
  /** 응답 model (실제로 답한 모델) */
  model: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
  /** calculateCallUsd — usage.iterations 합 (fallback 시도 포함). */
  usd: number
  /** usage.iterations 에 'fallback_message' 가 있으면 true. */
  fallbackRan: boolean
  hasUsage: boolean
}

interface AnthropicMessagesRequest {
  model: string
  timeoutMs: number
  headers: Record<string, string>
  body: string
}

/**
 * callClaudeMessages 전용 빌더. body 키 순서 고정 (캐시 prefix·테스트가 의존):
 * model, max_tokens, output_config, system, tools, messages, [fallbacks].
 * thinking·temperature·top_p·top_k·tool_choice·stream 은 절대 보내지 않는다 (tool_choice 는
 * 기본 auto — 강제 any/tool 은 이 세대에서 400). effort 는 정책 값을 항상 명시한다.
 */
function buildAnthropicMessagesRequest(
  opts: CallClaudeMessagesOptions,
  apiKey: string
): AnthropicMessagesRequest {
  const policy = resolveLlmPolicy(opts.feature)
  const model = policy.model
  const requested =
    typeof opts.maxTokens === 'number' && Number.isFinite(opts.maxTokens) && opts.maxTokens > 0
      ? Math.floor(opts.maxTokens)
      : policy.maxOutputTokens
  const capped = Math.min(requested, policy.maxOutputTokens)
  const maxTokens = modelAlwaysThinks(model)
    ? Math.max(MIN_MAX_TOKENS_ALWAYS_THINKING, capped)
    : capped
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0
      ? opts.timeoutMs
      : typeof policy.timeoutMs === 'number' && policy.timeoutMs > 0
        ? policy.timeoutMs
        : 60000
  const serverFallback = modelUsesServerFallback(model)

  const body = {
    model,
    max_tokens: maxTokens,
    output_config: { effort: policy.effort ?? ('medium' as ClaudeEffort) },
    system: opts.system,
    tools: opts.tools,
    messages: opts.messages,
    ...(serverFallback ? { fallbacks: 'default' } : {}),
  }

  return {
    model,
    timeoutMs,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'anthropic-beta': serverFallback
        ? `${PROMPT_CACHE_BETA_HEADER},${SERVER_FALLBACK_BETA_HEADER}`
        : PROMPT_CACHE_BETA_HEADER,
    },
    body: JSON.stringify(body),
  }
}

/** non-2xx 본문에서 API 에러 type 만 뽑는다 (요청·메시지 본문은 절대 되돌려 싣지 않는다). */
function apiErrorType(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: { type?: unknown } } | null
    const t = parsed?.error?.type
    return typeof t === 'string' && /^[a-z_]{1,64}$/.test(t) ? t : 'unknown_error'
  } catch {
    return 'unknown_error'
  }
}

/**
 * 도구 정의 + 콘텐츠 블록 히스토리를 보내는 비스트리밍 Messages 호출.
 *
 * - 응답 content 는 받은 그대로 돌려준다 (thinking 서명·fallback·모르는 블록 포함) —
 *   호출자가 히스토리에 그대로 붙여야 다음 요청의 생각 블록 prefix 검사가 통과한다.
 * - stop_reason 'refusal' 도 throw 하지 않고 반환한다 (호출자가 처리, usd 는 계산됨).
 * - non-2xx → ClaudeApiError(status, 'Claude API error: <status> <error type>').
 * - 2xx 인데 본문 파싱 실패 → Error('claude_bad_response') (과금됐을 수 있음 — 호출자가 추정치 유지).
 * - 전송 재시도 없음 (timeout/네트워크 뒤 재시도는 과금된 첫 시도를 숨길 수 있다). 429/5xx 만 1회.
 * 로그에는 system·messages·도구 입력·응답 텍스트를 남기지 않는다.
 */
export async function callClaudeMessages(
  opts: CallClaudeMessagesOptions
): Promise<CallClaudeMessagesResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set')
  }
  const label = opts.label || 'claude-messages'
  const request = buildAnthropicMessagesRequest(opts, apiKey)
  const { model } = request

  const response = await fetchWithRetry(
    ANTHROPIC_ENDPOINT,
    {
      method: 'POST',
      headers: request.headers,
      body: request.body,
      signal: opts.abortSignal,
    },
    {
      maxRetries: 1,
      initialDelayMs: 700,
      maxDelayMs: 4000,
      timeoutMs: request.timeoutMs,
      retryOnTransportError: false,
      retryStatusCodes: [408, 409, 425, 429, 500, 502, 503, 504, 529],
      onRetry: (attempt, error, delayMs) => {
        logger.warn(`[${label}] Claude retry scheduled`, {
          attempt,
          delayMs,
          reason: error.message,
        })
      },
    }
  )

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    throw new ClaudeApiError(
      response.status,
      `Claude API error: ${response.status} ${apiErrorType(errorText)}`
    )
  }

  const rawText = await response.text().catch(() => '')
  let data: {
    model?: unknown
    content?: unknown
    stop_reason?: unknown
    stop_details?: unknown
    usage?: AnthropicUsageWithIterations
  } | null = null
  try {
    data = JSON.parse(rawText)
  } catch {
    data = null
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.content)) {
    logger.warn(`[${label}] Claude messages response unreadable`, { model })
    throw new Error('claude_bad_response')
  }

  const content = data.content as ClaudeContentBlock[]
  const servedModel = typeof data.model === 'string' && data.model ? data.model : model
  const stopReason = typeof data.stop_reason === 'string' ? data.stop_reason : null
  const stopDetails =
    data.stop_details && typeof data.stop_details === 'object' && !Array.isArray(data.stop_details)
      ? (data.stop_details as Record<string, unknown>)
      : null
  const usage = data.usage && typeof data.usage === 'object' ? data.usage : undefined
  const hasUsage = Boolean(
    usage && (typeof usage.input_tokens === 'number' || typeof usage.output_tokens === 'number')
  )
  const usd = calculateCallUsd(usage, servedModel, model)
  const fallbackRan = Array.isArray(usage?.iterations)
    ? usage.iterations.some((it) => it?.type === 'fallback_message')
    : false
  const inputTokens = num(usage?.input_tokens)
  const outputTokens = num(usage?.output_tokens)
  const cacheReadTokens = num(usage?.cache_read_input_tokens)
  const cacheCreationTokens = num(usage?.cache_creation_input_tokens)

  logger.info('[claude] messages', {
    feature: opts.feature,
    label,
    model: servedModel,
    stopReason,
    usd: Number(usd.toFixed(6)),
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheCreationTokens,
    fallbackRan,
  })
  recordCounter('claude.cost.usd_micro', Math.round(usd * 1_000_000), { model, label })

  return {
    content,
    stopReason,
    stopDetails,
    model: servedModel,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheCreationTokens,
    usd,
    fallbackRan,
    hasUsage,
  }
}

/**
 * 텍스트에서 첫 번째 JSON 객체를 견고하게 추출해 파싱한다.
 *
 * 동작 순서:
 *   1) 빠른 경로 — 전체(트림된) 텍스트가 그 자체로 유효한 JSON 객체면 그대로 사용.
 *   2) 균형 중괄호 스캔 — 첫 `{` 부터 시작해 문자열 리터럴/이스케이프를 존중하며
 *      `{`/`}` 카운트가 0 이 되는 지점을 닫는 괄호로 본다. 각 후보를 `JSON.parse`
 *      로 검증하고, 성공하는 첫 객체를 반환한다. 실패하면 다음 `{` 로 이동.
 *
 * 탐욕적 `text.match(/\{[\s\S]*\}/)` 와 달리 산문 안의 `{...}`, 문자열 값 내부의
 * 중괄호(`{"a":"} {"}`), 뒤따르는 빈 `{}` 등에 오염되지 않는다.
 */
export function extractJsonObject<T = unknown>(input: string): T | null {
  const text = input.trim()

  // 1) 빠른 경로: 깔끔한 JSON 응답.
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      return JSON.parse(text) as T
    } catch {
      /* fall through to scan */
    }
  }

  // 2) 균형 중괄호 스캔.
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    let depth = 0
    let inString = false
    let escaped = false

    for (let i = start; i < text.length; i++) {
      const ch = text[i]

      if (inString) {
        if (escaped) {
          escaped = false
        } else if (ch === '\\') {
          escaped = true
        } else if (ch === '"') {
          inString = false
        }
        continue
      }

      if (ch === '"') {
        inString = true
      } else if (ch === '{') {
        depth++
      } else if (ch === '}') {
        depth--
        if (depth === 0) {
          const candidate = text.slice(start, i + 1)
          try {
            return JSON.parse(candidate) as T
          } catch {
            /* not valid JSON — try next opening brace */
          }
          break // 이 start 에서 균형은 맞았으나 파싱 실패 → 다음 `{` 로
        }
      }
    }
  }

  return null
}

/**
 * JSON 응답 보장형 호출. 응답에서 첫 번째 JSON 객체만 파싱해 반환.
 */
async function callClaudeJson<T = unknown>(
  opts: CallClaudeOptions
): Promise<{ data: T | null; raw: string; usage: Omit<CallClaudeResult, 'text'> }> {
  const jsonInstruction =
    '\n\n반드시 단일 JSON 객체만 출력하세요. 마크다운 코드 펜스, 주석, 설명 텍스트 절대 금지. 응답은 { 로 시작해 } 로 끝나야 합니다.'
  const result = await callClaude({
    ...opts,
    systemPrompt: opts.systemPrompt + jsonInstruction,
  })

  const parsed = extractJsonObject<T>(result.text)

  return {
    data: parsed,
    raw: result.text,
    usage: {
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      cacheReadTokens: result.cacheReadTokens,
      cacheCreateTokens: result.cacheCreateTokens,
      usd: result.usd,
      model: result.model,
      stopReason: result.stopReason,
    },
  }
}
