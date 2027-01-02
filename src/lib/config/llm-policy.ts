/**
 * LLM 비용 정책 — 단일 진실 공급원 (SSOT).
 *
 * 왜 이게 있나: 모델 선택·출력 cap·이어쓰기 횟수처럼 "돈이 나가는 결정"이
 * 라우트마다 흩어져 있으면, 새 기능이 생길 때마다 누군가 라우트에서 비싼
 * 모델(Sonnet)을 직접 박고 → 비용이 새고 → 하나씩 땜질("두더지 잡기")하는
 * 악순환이 된다. 그래서 그 결정을 전부 이 표 하나로 모은다.
 *
 * 규칙:
 *  - 라우트는 `model`/`maxTokens`/`maxContinuations` 를 직접 정하지 말고
 *    `feature` 라벨만 넘긴다 (예: feature: 'tarot.interpret').
 *  - `src/lib/llm/claude.ts` (와 continuation wrapper) 가 이 표를 읽어
 *    모델·출력 cap·이어쓰기 횟수를 강제한다.
 *  - 기본값은 **Haiku**. Sonnet 은 이 표에 명시적으로 등록해야만 쓸 수 있다
 *    → "실수로 비싼 모델" 이 구조적으로 불가능.
 *  - 비용을 조이고 싶으면 라우트가 아니라 *이 파일* 한 줄만 고친다.
 *
 * pricing.ts(크레딧 팩 SSOT)와 같은 패턴 — 비용 결정은 config 한 곳에 모은다.
 */

import type { ClaudeEffort, ClaudeModel } from '@/lib/llm/claude'

const HAIKU: ClaudeModel = 'claude-haiku-4-5-20251001'
// 이전 premium 모델 세대는 2026-11-30 Anthropic API 에서 은퇴했다 (은퇴한 ID 는 다시 넣지 말 것).
// 같은 단가($3/$15)의 현행 premium 모델로 교체. 이 모델은 마지막 assistant prefill 을
// 거부하므로 이어쓰기는 claude.ts 가 user 턴 방식으로 보낸다(modelSupportsPrefill).
const SONNET: ClaudeModel = 'claude-sonnet-4-6'
// 소셜 마케팅 전용 고품질 모델 (월 예산 가드 src/lib/social/spend.ts 뒤에서만 호출).
// 항상 생각(thinking)하는 세대: temperature/top_p/top_k 를 보내면 400, effort 로만
// 깊이를 조절, prefill 불가, 서버측 fallback 지원.
const SOCIAL_MODEL: ClaudeModel = 'claude-opus-5-5'
// 신년 리포트 모델. 샘플링 파라미터 거부 · prefill 거부 · 생각 끄기는 `disabled` 대신
// `between_tools` (claude.ts 의 thinkingConfig).
const SONNET_55: ClaudeModel = 'claude-sonnet-5-5'
// 상담 채널(운명·궁합) 모델 — 블라인드 비교에서 한 단계 아래보다 뚜렷이 높았다. SOCIAL_MODEL 과
// 같은 세대 규칙: 생각을 끌 수 없고(effort 로만 깊이 조절), 샘플링·prefill 거부, 서버측 fallback.
// 되돌리기 = 아래 두 상담 정책 행과 두 라우트의 maxTokens 를 이전 값으로.
const COUNSELOR_MODEL: ClaudeModel = 'claude-opus-5-6'

/**
 * 마지막 assistant 턴 prefill 을 거부(400)하는 모델. 이 모델들은 이어쓰기를
 * "잘린 답(assistant) + 이어 쓰라는 user 턴" 으로 보낸다 — messages 가 항상
 * user 로 끝나게 (claude.ts). 기본(싼) 모델은 prefill 을 받으므로 기존 방식 그대로.
 * 모델을 바꿀 때 새 모델이 prefill 을 거부하면(최근 세대 전부) 여기에 추가한다.
 */
const MODELS_WITHOUT_PREFILL: ReadonlySet<string> = new Set<ClaudeModel>([
  SONNET,
  SONNET_55,
  SOCIAL_MODEL,
  COUNSELOR_MODEL,
])

/**
 * 샘플링 파라미터(temperature/top_p/top_k)를 거부(400)하는 모델. claude.ts 는 이
 * 모델들에 temperature 를 보내지 않는다 (옵션으로 넘어와도 무시). 어조·다양성은
 * 시스템 프롬프트로만 조절한다.
 */
const MODELS_REJECTING_SAMPLING: ReadonlySet<string> = new Set<ClaudeModel>([
  SONNET_55,
  SOCIAL_MODEL,
  COUNSELOR_MODEL,
])

/**
 * 생각을 끌 수 없는(항상 생각하는) 모델 — 소셜 모델과 상담 모델. claude.ts 는 이 모델들에
 * `output_config.effort` 를 항상 명시하고(미지정 ⇒ 'medium'), `thinking` 필드는 생략하며,
 * max_tokens 를 최소 MIN_MAX_TOKENS_ALWAYS_THINKING 으로 올린다. SONNET_55 는 여기에
 * 넣지 않는다: 리포트 정책은 `thinking: 'off'`(between_tools)로 생각을 끈다.
 */
const MODELS_ALWAYS_THINKING: ReadonlySet<string> = new Set<ClaudeModel>([
  SOCIAL_MODEL,
  COUNSELOR_MODEL,
])

/**
 * 서버측 refusal fallback(`fallbacks: "default"` + 베타 헤더)을 켜는 모델.
 * 거절 시 같은 호출 안에서 API 가 fallback 모델로 재실행한다 (과금은 usage.iterations).
 */
const MODELS_WITH_SERVER_FALLBACK: ReadonlySet<string> = new Set<ClaudeModel>([
  SOCIAL_MODEL,
  COUNSELOR_MODEL,
])

export function modelSupportsPrefill(model: string): boolean {
  return !MODELS_WITHOUT_PREFILL.has(model)
}

/** true 면 temperature/top_p/top_k 를 절대 보내지 않는다 (보내면 400). */
export function modelRejectsSampling(model: string): boolean {
  return MODELS_REJECTING_SAMPLING.has(model)
}

/** true 면 생각을 끌 수 없는 세대 — effort 항상 명시, thinking 생략, max_tokens 최소 4000. */
export function modelAlwaysThinks(model: string): boolean {
  return MODELS_ALWAYS_THINKING.has(model)
}

/** true 면 요청에 서버측 fallback(`fallbacks: "default"` + 베타 헤더)을 싣는다. */
export function modelUsesServerFallback(model: string): boolean {
  return MODELS_WITH_SERVER_FALLBACK.has(model)
}

/** 항상 생각하는 세대(modelAlwaysThinks)의 최소 max_tokens — 생각 토큰도 여기서 나간다. */
export const MIN_MAX_TOKENS_ALWAYS_THINKING = 4000

// Claude 단가 (USD / 1M tokens). cacheWrite1h = 1시간 TTL 캐시 쓰기 단가(입력의 2배) —
// 이 클라이언트의 cache_control 은 전부 ttl '1h' 다. 5분 TTL 쓰기는 입력의 1.25배.
// 이전 premium 모델 세대는 2026-11-30 Anthropic API 에서 은퇴 — 같은 단가의 현행 premium
// 모델로 교체했다. 은퇴한 모델 ID 는 다시 넣지 말 것.
// 표에 없는 모델은 *가장 비싼* 단가로 계산한다 (예산 가드가 과소계상하지 않게 — fail high).
// 아래 두 줄의 $5/$25 모델은 서버측 refusal fallback 이 대신 응답했을 때의 과금용.
export type ModelPricing = {
  input: number
  output: number
  cacheRead: number
  cacheWrite1h: number
}
const CLAUDE_PRICING: Record<string, ModelPricing> = {
  'claude-haiku-4-5-20251001': { input: 1, output: 5, cacheRead: 0.1, cacheWrite1h: 2 },
  'claude-haiku-4-5': { input: 1, output: 5, cacheRead: 0.1, cacheWrite1h: 2 },
  'claude-sonnet-4-6': { input: 3, output: 15, cacheRead: 0.3, cacheWrite1h: 6 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite1h: 4 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite1h: 8 },
  'claude-opus-5-6': { input: 4, output: 20, cacheRead: 0.2, cacheWrite1h: 8 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5, cacheWrite1h: 10 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5, cacheWrite1h: 10 },
}

export const HIGHEST_PRICING: ModelPricing = Object.values(CLAUDE_PRICING).reduce(
  (acc, p) => ({
    input: Math.max(acc.input, p.input),
    output: Math.max(acc.output, p.output),
    cacheRead: Math.max(acc.cacheRead, p.cacheRead),
    cacheWrite1h: Math.max(acc.cacheWrite1h, p.cacheWrite1h),
  }),
  { input: 0, output: 0, cacheRead: 0, cacheWrite1h: 0 }
)

/** 모델 → 단가. 정확히 일치 → 날짜 접미사 붙은 스냅샷(가장 긴 prefix) → 최고 단가. */
export function pricingFor(model: string | undefined): ModelPricing {
  if (model) {
    const exact = CLAUDE_PRICING[model]
    if (exact) return exact
    let best: string | null = null
    for (const key of Object.keys(CLAUDE_PRICING)) {
      if (model.startsWith(`${key}-`) && (!best || key.length > best.length)) best = key
    }
    if (best) return CLAUDE_PRICING[best]
  }
  return HIGHEST_PRICING
}

/**
 * 호출 1건의 *최악* 비용 (USD) — 예산 예약용 상한. claude.ts 의 정산(calculateUsdCost)과
 * 같은 단가표를 쓴다. 가정:
 *  - 입력 토큰 전부를 1시간 캐시 쓰기 단가로 (입력 단가보다 비싸다 — 이 클라이언트는
 *    system 블록을 항상 1h cache_control 로 보낸다);
 *  - 출력은 실제로 보낼 max_tokens 전부 (생각 포함; 항상 생각하는 세대는 최소 4000);
 *  - 서버측 refusal fallback 모델이면 같은 요청이 한 번 더, *가장 비싼* 단가로 돈다고 본다.
 * 그래서 정산은 항상 돈을 돌려주기만 한다 (실제 ≤ 예약).
 */
export function worstCaseCallUsd(input: {
  model: string
  inputTokens: number
  maxOutputTokens: number
}): number {
  const outTokens = modelAlwaysThinks(input.model)
    ? Math.max(MIN_MAX_TOKENS_ALWAYS_THINKING, input.maxOutputTokens)
    : input.maxOutputTokens
  const inTokens = Math.max(0, input.inputTokens)
  const attempt = (p: ModelPricing) =>
    inTokens * Math.max(p.input, p.cacheWrite1h) + outTokens * p.output
  const primary = attempt(pricingFor(input.model))
  const fallback = modelUsesServerFallback(input.model) ? attempt(HIGHEST_PRICING) : 0
  return (primary + fallback) / 1_000_000
}

/** 비용 정책을 적용할 기능 식별자. 새 LLM 라우트는 여기에 라벨을 추가한다. */
export type LlmFeature =
  | 'tarot.interpret'
  | 'tarot.followup'
  | 'tarot.table'
  | 'tarot.table.followup'
  | 'tarot.daily'
  | 'compatibility.counselor'
  | 'counselor.realtime'
  | 'year.report'
  // 소셜 마케팅 (src/lib/social/llm.ts 만 사용 — 월 예산 가드 경유)
  | 'social.draft'
  | 'social.judge'
  | 'social.safety'
  | 'social.reply'
  | 'social.learn'
  | 'social.visual'
  | 'social.look'
  | 'social.agent' // src/lib/social/llm.ts 만 사용
  // 부스트 tier (spend.ts getSocialBoost 가 허용할 때만 — 장부 kind 는 그대로 draft/judge/reply)
  | 'social.draft.deep'
  | 'social.judge.boost'
  | 'social.reply.boost'
  | 'sales.plan' // src/lib/sales/think.ts 만 사용 (자기 장부 src/lib/sales/spend.ts 경유)
  | 'default'

export interface LlmPolicy {
  /** 사용할 Claude 모델. 기본은 Haiku, premium 은 명시적으로만. */
  model: ClaudeModel
  /** 단일 요청의 출력 토큰 상한 (요청값은 이 값으로 clamp 된다). */
  maxOutputTokens: number
  /** max_tokens 도달 시 자동 이어쓰기 최대 횟수. 0 = 이어쓰기 없음. */
  maxContinuations: number
  /** 이어쓰기 누적 출력 절대 cap (chars) — 비용 폭주 방지선. */
  maxTotalOutputChars: number
  /**
   * `output_config.effort`. effort 를 받는 모델(SONNET, SONNET_55, SOCIAL_MODEL, COUNSELOR_MODEL)에만
   * 전송되고, 그 외 모델(HAIKU)에선 claude.ts 가 무시한다. 미지정이면 모델 기본값 — 단,
   * 항상 생각하는 세대(modelAlwaysThinks)는 claude.ts 가 항상 명시적으로 보낸다(미지정 ⇒ 'medium').
   */
  effort?: ClaudeEffort
  /**
   * 생각(thinking) 모드. 'off' = 생각 없이 바로 답한다: `disabled` 를 400 으로 거부하는
   * 모델(SONNET_55)엔 claude.ts 가 `thinking: {type:'between_tools'}` 를 보내고(effort
   * high 이하에서만 유효), 생각 필드를 생략하면 이미 생각하지 않는 모델(HAIKU,
   * SONNET)엔 아무것도 보내지 않는다. 'adaptive' 또는 미지정 = 필드 생략 (SONNET_55 는
   * 생략 시 adaptive). 'adaptive' 로 바꾸기 전에 첫 토큰 지연(p50/p95)을 먼저 잰다.
   * 항상 생각하는 모델(SOCIAL_MODEL, COUNSELOR_MODEL)은 끌 수 없으므로 이 값을 무시한다.
   */
  thinking?: 'adaptive' | 'off'
  /**
   * 이 기능의 fetch timeout (ms). 호출자의 timeoutMs 는 이 값 *이상* 으로 올려진다
   * (긴 생각을 하는 모델이 기본 40초에 잘리지 않게). 선택값 — 기존 기능은 생략.
   */
  timeoutMs?: number
}

/**
 * 미등록 feature(혹은 feature 미지정) 의 기본 정책.
 * 싼 모델 + 넉넉하지만 유한한 cap → 새 호출처가 실수로 폭주하지 않는다.
 */
const DEFAULT_POLICY: LlmPolicy = {
  model: HAIKU,
  maxOutputTokens: 8000,
  maxContinuations: 2,
  maxTotalOutputChars: 24000,
}

/**
 * 기능별 비용 정책 표. 현재 동작을 그대로 인코딩(behavior-preserving)했으며,
 * 앞으로 모델/캡 조정은 *여기서* 한 줄로 한다.
 */
export const LLM_POLICY: Record<Exclude<LlmFeature, 'default'>, LlmPolicy> = {
  // 유료 타로 해석. 카드 수에 따라 1200+cards*500 (최대 6000) 토큰 요청.
  // 비용 절감: Sonnet→Haiku 다운그레이드 (운명 실시간 상담만 Sonnet 유지).
  // 품질 별로면 model: SONNET, effort: 'low' 로 롤백 (Sonnet 4.6 은 effort 미지정 시
  // high → 지연·토큰 증가).
  'tarot.interpret': {
    model: HAIKU,
    maxOutputTokens: 6000,
    maxContinuations: 2,
    maxTotalOutputChars: 24000,
  },
  // 타로 후속 질문 — 단일 호출(이어쓰기 없음), 짧은 답. Haiku 로 다운그레이드.
  'tarot.followup': {
    model: HAIKU,
    maxOutputTokens: 700,
    maxContinuations: 0,
    maxTotalOutputChars: 8000,
  },
  // 새 타로 테이블(TAROT_TABLE 이 켜져 있고 테이블이 보낸 요청)의 리딩. 카드마다 그림을 짚고 앞의
  // 카드와 이어 말하는 글이라 COUNSELOR_MODEL 을 쓴다. 생각은 끌 수 없고, effort 'medium' 은 블라인드
  // 비교에서 'low' 보다 나았던 값이다. 라우트는 장수에 맞춰 5100 + 카드*600 을 요청한다(table/server.ts 의
  // tableMaxTokens): 글에 1600 + 카드*600, 생각에 3500. 여기 값은 그 위의 안전선이다. 이어쓰기는 1번.
  'tarot.table': {
    model: COUNSELOR_MODEL,
    maxOutputTokens: 10000,
    maxContinuations: 1,
    maxTotalOutputChars: 24000,
    effort: 'medium',
  },
  // 테이블에서 리더의 질문에 답하기 — 단일 호출. 짧은 문단 넷(한국어 800자)에 1500, 생각에 3500.
  'tarot.table.followup': {
    model: COUNSELOR_MODEL,
    maxOutputTokens: 5000,
    maxContinuations: 0,
    maxTotalOutputChars: 8000,
    effort: 'medium',
  },
  // 무료 데일리 타로 — 이미 유저·날짜별 Redis 캐시. 싸게 유지.
  'tarot.daily': {
    model: HAIKU,
    maxOutputTokens: 2000,
    maxContinuations: 0,
    maxTotalOutputChars: 8000,
  },
  // 궁합 상담사 — 두 사람의 계산 원본 표를 읽어 주는 채널이라 운명 상담사와 같은 COUNSELOR_MODEL.
  // 길이와 시간은 아래 운명 상담사와 같다.
  'compatibility.counselor': {
    model: COUNSELOR_MODEL,
    maxOutputTokens: 32000,
    maxContinuations: 1,
    maxTotalOutputChars: 60000,
    effort: 'medium',
  },
  // 운명 실시간 상담사 — 사주+점성 통합 추론이 핵심인 간판 채널. COUNSELOR_MODEL.
  // 생각은 끌 수 없다. effort 'medium' = 짧은 부탁이 이긴 비교에서 쓴 값 — 첫 글자가 나오는 때가 여기에 달려 있다.
  // cap 32000: 생각 토큰도 이 안에서 나간다. 가장 긴 인생 전체 풀이(KO 약 18,000자)에 생각 몫을 더해도 한
  // 요청에 끝난다. 두 라우트가 요청하는 값과 짧은 모양(COUNSELOR_FORM)의 값은 lib/counselor/streamLimits.ts.
  'counselor.realtime': {
    model: COUNSELOR_MODEL,
    maxOutputTokens: 32000,
    maxContinuations: 1,
    maxTotalOutputChars: 60000,
    effort: 'medium',
  },
  // 신년 리포트(2027 丁未, /api/year-report) — 1회 결제 장문(분량은 yearReport/config 의
  // YEAR_REPORT_LENGTH: v3 본문 길 약 400단어 · 1,100자, 엔진 ref 마다 JSON 필드로 쓴다). SONNET_55
  // · 생각 끔(between_tools). 한 번 쓰는 긴 글이라 effort 는 상담 채팅과 같은 'medium'.
  // cap 8000: 필드 상한(달마다 한 줄 · why 포함)을 다 채운 약 2,500단어 ≈ 3,300토큰에 새 토크나이저(~30%)·JSON 여유를 더해도 두 배 넘게 남아
  // 보통 한 번에 끝난다. 사실 검사에 걸리면 라우트가 같은 정책으로 한 번 다시 쓰게 한다. 잘리면 1회 이어쓰기,
  // 누적 40,000자에서 멈춘다(잘린 리포트는 라우트가 미완으로 보고 환불). 첫 토큰·청크 사이 대기
  // 90초 — 긴 출력 중 잠깐 멈춰도 끊지 않게.
  'year.report': {
    model: SONNET_55,
    maxOutputTokens: 8000,
    maxContinuations: 1,
    maxTotalOutputChars: 40000,
    effort: 'medium',
    thinking: 'off',
    timeoutMs: 90000,
  },
  // ── 소셜 마케팅 (월 $200 Claude 예산, src/lib/social/spend.ts 가 강제) ──────────
  // 품질 우선 모델. 출력 cap 은 생각 토큰 포함(생각은 output 으로 과금) — 최소 4000 은
  // claude.ts 가 보장한다. 이어쓰기 없음: 잘리면(max_tokens) 실패로 처리하고 재시도는
  // 다음 cron 이 한다. 비용을 조이고 싶으면 effort 를 한 단계 내리는 게 첫 레버.
  // 초안 후보(보통 3개/슬롯, 부스트 날은 + deep 1개) — JSON 카피 ~550 토큰 + 생각.
  'social.draft': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 6000,
    maxContinuations: 0,
    maxTotalOutputChars: 12000,
    effort: 'medium',
    timeoutMs: 120000,
  },
  // 후보 심사 (루브릭 채점) — 전체(full) 모드에서만.
  'social.judge': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 6000,
    maxContinuations: 0,
    maxTotalOutputChars: 12000,
    effort: 'medium',
    timeoutMs: 120000,
  },
  // 심사가 돌지 않은 초안(후보 1개 · 마감 직전 · 심사 실패)의 안전 검사 1회 — 플랫폼별 ok/사유만
  // 돌려주는 짧은 분류라 얕은 생각이면 충분 (low effort → 최소 호출 창 20초). lean 에서도 허용.
  'social.safety': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 4000,
    maxContinuations: 0,
    maxTotalOutputChars: 4000,
    effort: 'low',
    timeoutMs: 60000,
  },
  // 댓글 자동 답글 — 짧은 답(≤ 220자), 얕은 생각이면 충분.
  'social.reply': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 4000,
    maxContinuations: 0,
    maxTotalOutputChars: 4000,
    effort: 'low',
    timeoutMs: 60000,
  },
  // 주간 학습 (지난 14일 성과 → 플레이북) — 주 1회, 깊게.
  'social.learn': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 16000,
    maxContinuations: 0,
    maxTotalOutputChars: 24000,
    effort: 'high',
    // 300초 함수 안: 재시도 없음(llm.ts) + 라우트가 280초에 abort — 200초면 여유가 남는다.
    timeoutMs: 200000,
  },
  // 코드 렌더링 비주얼의 문구/구조 (캐러셀 슬라이드, 키네틱 릴 비트).
  'social.visual': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 6000,
    maxContinuations: 0,
    maxTotalOutputChars: 12000,
    effort: 'medium',
    timeoutMs: 120000,
  },
  // 다 그린 만화를 한 번 보고 정해진 질문에 예/아니오만 답한다 (toon/pipeline/look.ts) — 짧은 답, 얕은 생각.
  'social.look': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 4000,
    maxContinuations: 0,
    maxTotalOutputChars: 4000,
    effort: 'low',
    timeoutMs: 60000,
  },
  // ── 부스트 tier: 남는 예산을 성장에 쓰는 날(spend.ts getSocialBoost stage 0)에만 ──
  // 4번째 'deep' 초안 후보 — 처음 보는 사람용 쉬운 말. 생각이 길어서 cap 10000, 150초.
  // (llm.ts 가 high effort 호출은 최소 90초 창이 남을 때만 시작한다.)
  'social.draft.deep': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 10000,
    maxContinuations: 0,
    maxTotalOutputChars: 12000,
    effort: 'high',
    timeoutMs: 150000,
  },
  // 심사 v2 를 high 로 (후보별 기준 점수 + <recent> 중복 검사).
  'social.judge.boost': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 10000,
    maxContinuations: 0,
    maxTotalOutputChars: 16000,
    effort: 'high',
    timeoutMs: 150000,
  },
  // 우리 글에 달린 댓글 답글 — 안전 분류(위기·미성년·건강)와 말투에 생각을 조금 더.
  'social.reply.boost': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 4000,
    maxContinuations: 0,
    maxTotalOutputChars: 4000,
    effort: 'medium',
    timeoutMs: 60000,
  },
  // 어드민 에이전트 — 도구 호출 루프 한 단계. 생각 포함 8000 (짧은 답 + 도구 호출).
  'social.agent': {
    model: SOCIAL_MODEL,
    maxOutputTokens: 8000,
    maxContinuations: 0,
    maxTotalOutputChars: 16000,
    effort: 'medium',
    timeoutMs: 120000,
  },
  // 매출 AI — 주 1회(그리고 7일째 안 팔린 날) 숫자만 보고 짧은 JSON 하나. 드문 호출이라 깊게 생각한다.
  // cap 12000: 답은 약 1500 토큰, 나머지는 생각. 최악 예약 1건이 하루 $2 · 한 달 $5 안에 든다.
  // 시간은 주간 학습과 같다: 300초 함수 안, 280초에 abort.
  'sales.plan': {
    model: COUNSELOR_MODEL,
    maxOutputTokens: 12000,
    maxContinuations: 0,
    maxTotalOutputChars: 12000,
    effort: 'high',
    timeoutMs: 200000,
  },
}

/** feature 라벨 → 정책. 미등록/미지정이면 안전한 기본(Haiku) 정책. */
export function resolveLlmPolicy(feature?: LlmFeature): LlmPolicy {
  if (feature && feature !== 'default' && feature in LLM_POLICY) {
    return LLM_POLICY[feature as Exclude<LlmFeature, 'default'>]
  }
  return DEFAULT_POLICY
}
