/**
 * 소셜 마케팅 Claude 월 예산 장부 + 모드 가드 (full / lean / off). 서버 전용.
 *
 * 왜: 소셜 자동화(초안·심사·비주얼·답글·학습)는 Claude API 크레딧만으로 돌고, 월 예산은
 * **최대 $200** 이다. "넘지 않는다" 를 호출처의 선의가 아니라 구조로 보장하려고, 모든
 * 소셜 Claude 호출은 src/lib/social/llm.ts 한 곳을 지나고 그 문이 여기서 예약→정산한다.
 *
 * 장부 (Redis, micro-USD 정수 — cacheIncrBy 로 원자 가감):
 *   social:spend:{YYYY-MM}:total          월 합계 (열린 예약 포함)   TTL 40일
 *   social:spend:{YYYY-MM}:{kind}         월 kind 별 (agent = 에이전트 월 합계)  TTL 40일
 *   social:spend:day:{YYYY-MM-DD}         UTC 일 합계                TTL 3일
 *   social:spend:day:{YYYY-MM-DD}:agent   UTC 일 에이전트 합계       TTL 3일
 *   social:spend:settled:{reservationId}  정산 1회 보장 마커          TTL 2일
 *
 * 예약: 호출 *전* 에 추정치를 월 합계에 원자적으로 더하고(INCRBY), 그 결과가 예산을 넘으면
 * 즉시 되돌리고 거절한다 → 동시 호출이 여럿이어도 기록된 합계가 예산을 넘을 수 없다.
 * 정산: 호출 *후* (실제 − 추정) 을 더한다(음수 가능). 예약 id 당 한 번만.
 *
 * 모드 (아래 순서대로 판정):
 *   off  ← SOCIAL_LLM=off · 예산 0 · API 키 없음 · Redis 장부 불가 · 월 100% 도달 · 오늘 ≥ 3×pace
 *   lean ← 월 ≥ 85% · 오늘 ≥ 2×pace
 *   full ← 그 외
 * pace = 예산 / 그 달 일수 ($200, 31일 ⇒ $6.45/일). lean 은 draft·safety·look·reply·agent 만 허용
 * (심사·비주얼·학습 없음 — safety 는 심사 없이 뽑힌 초안의 짧은 안전 검사, draftJudge).
 * 남는 예산은 오너 결정(2026-12)으로 Threads·IG 성장에 더 쓴다 — 다만 아래 부스트 조절기가
 * 월 지출을 ~$155 (≤ $160) 근처에 묶어 lean 선 아래에 둔다.
 *
 * 어드민 에이전트(kind agent)는 같은 월 예산 안에서 자체 상한이 더 있다:
 *   일 상한 (UTC 일) — full SOCIAL_AGENT_DAILY_USD (기본 $5) · lean SOCIAL_AGENT_LEAN_DAILY_USD
 *   (기본 $2) · off 0. 월 상한 SOCIAL_AGENT_MONTHLY_USD (기본 $50). 상한 0 = 에이전트 꺼짐.
 * lean 에서도 에이전트를 허용하는 이유: 예산이 빠듯할 때가 바로 오너가 "무슨 일이야"를 물어볼
 * 때다. lean 일 상한 $2 가 남은 15% 를 에이전트가 먹지 못하게 묶는다.
 * 에이전트 예약 순서: 월 합계 → 일 agent(일 상한 검사) → 월 agent(월 상한 검사) → 일 합계.
 * 상한을 넘으면 더한 것을 전부 되돌리고 거절한다. INCRBY 실패(null) = 장부 불가(fail closed).
 *
 * kind 별 월 상한 (agent 외): draft $115 · judge $45 · safety $15 · visual $12 · look $15 · reply $30 ·
 * learn $5. look = AI 가 만화 그림을 보는 일과, 퇴짜 맞은 만화를 한 번 더 쓰는 일 (toon/pipeline/look.ts).
 * 봐야 만화가 나가므로 lean 에서도 허용한다.
 * SOCIAL_KIND_CAP_{DRAFT,JUDGE,SAFETY,VISUAL,LOOK,REPLY,LEARN}_USD 로 **낮출 수만** 있다. 예약 순서는
 * 월 합계(예산 검사) → 월 kind(상한 검사) → 일 합계. kind 상한을 넘으면 더한 것을 되돌리고
 * 'kind_cap' 으로 거절한다. 한 종류(예: 댓글 폭주)가 월 예산을 혼자 먹지 못하게 한다.
 *
 * 부스트 조절기 (getSocialBoost) — 남는 예산을 성장 쪽에 쓰되 lean 선($170)에 닿지 않게:
 *   stage 0 (boost)  full 모드 && 오늘 전까지 월 지출 ≤ T×(d−1)/D + $3
 *                    && 오늘 에이전트 지출 ≤ 0.5×pace && 오늘 합계 + $6 ≤ 2×pace
 *                    → 4번째 'deep' 후보(high), 심사 high, 답글 medium, 목요일 학습.
 *                    ($6 = 부스트 초안 실행 하나가 동시에 잡는 최악 예약(슬롯 4 × (후보 3 + deep))
 *                    — 예약도 일 합계에 먼저 더해지므로, 오늘 합계가 2×pace lean 선에서 $6 이상
 *                    떨어져 있을 때만 부스트한다. $200·31일 ⇒ 오늘 ≤ $6.90: 보통 부스트 하루는
 *                    초안 실행 5번 내내 이 선 아래라 크론 자신의 지출로는 꺼지지 않고, 에이전트를
 *                    많이 쓴 날·2x 생각 날의 늦은 실행만 보통으로 내려간다.)
 *   stage 1 (보통)   그 외 → 후보 3, 심사 medium, 답글 low, 학습 주 1회.
 *   stage 2 (절약)   오늘 전까지 월 지출 > 0.825×예산×(d−1)/D ($200 ⇒ $165 선) → 정규 슬롯 후보 2.
 * T = SOCIAL_BOOST_TARGET_USD (기본 155, ≤ 160, ≤ 0.8×예산). SOCIAL_BOOST = auto(기본)|off|on.
 * on 은 선·아침 조건을 무시하지만 모드·상한·stage 2 는 그대로 따른다. lean/off 모드는 부스트 없음.
 *
 * kind 상한 여유 (socialKindHeadroom — draft·judge·reply, 조절기가 월 합계와 함께 본다):
 *   ok     그 kind 지출 ≤ 상한 × d/D (상한까지 직선 페이스 아래)
 *   tight  그 위 → 부스트 없음 ('kind_pace') + 정규 슬롯 후보 2 (stage 2 와 같은 절약; 답글은
 *          그 kind 만 low effort 로)
 *   low    남은 상한 < 바닥분 (draft = 남은 날 × $1.8 = 하루 후보 1개짜리 초안 + 에이전트 추가
 *          초안 분량, judge = $2 = 하루치 심사) → 초안은 후보 1 · 심사 없음. 무거운 달에도 kind
 *          상한이 월 합계 $200 전에 게시를 멈추지 않고, 심사 상한에 막힌 슬롯이 후보 3~4개를
 *          헛쓰지 않게.
 *
 * Redis 장부를 읽거나 쓸 수 없으면 **fail closed (off)**. 인스턴스 메모리 장부로 강등하면
 * 콜드 스타트마다 $0 에서 다시 시작해 월 상한이 사라지고, 장애 동안의 지출이 월 합계에
 * 영원히 빠진다 → "절대 $200 을 넘지 않는다" 가 깨진다. Upstash 미설정도 같은 이유로 off.
 * (Claude 라우트의 RATE_LIMIT_FAIL_CLOSED 와 같은 방향.) 템플릿 폴백(SOCIAL_TEMPLATE_FALLBACK)
 * 은 Claude 를 쓰지 않으므로 그대로 동작한다.
 */

import { randomUUID } from 'crypto'
import { cacheIncrBy, cacheMGetNumbersStrict, cacheSetNx } from '@/lib/cache/redis-cache'
import { isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'

export type SocialSpendKind =
  | 'draft'
  | 'judge'
  | 'safety'
  | 'reply'
  | 'learn'
  | 'visual'
  | 'look'
  | 'agent'
export type SocialBudgetMode = 'full' | 'lean' | 'off'

export const SOCIAL_SPEND_KINDS: readonly SocialSpendKind[] = [
  'draft',
  'judge',
  'safety',
  'reply',
  'learn',
  'visual',
  'look',
  'agent',
]

/** 소유자 결정: 소셜 Claude 지출 상한. env 로 낮출 수는 있어도 이보다 높일 수는 없다. */
export const SOCIAL_BUDGET_CAP_USD = 200

export interface SocialBudget {
  /** 'YYYY-MM' (UTC) */
  month: string
  /** 월 합계 (열린 예약 포함) */
  spentUsd: number
  budgetUsd: number
  mode: SocialBudgetMode
  /** UTC 일 합계 */
  todaySpentUsd: number
  /** budget / 그 달 일수 */
  paceUsd: number
  byKind: Record<SocialSpendKind, number>
  /** 'unavailable' = Redis 장부를 읽지 못함 → 금액은 모름(0 으로 표시), 모드는 off. */
  ledger: 'redis' | 'unavailable'
  /** 왜 이 모드인지 (사람이 읽는 코드): 'ok' | 'kill_switch' | 'budget_zero' | 'no_api_key' |
   *  'redis_unavailable' | 'month_100pct' | 'day_3x_pace' | 'month_85pct' | 'day_2x_pace' */
  reason: string
  /** 어드민 에이전트의 자체 상한 (같은 월 예산 안). */
  agent: SocialAgentBudget
  /** kind 별 월 상한 (USD). agent = SOCIAL_AGENT_MONTHLY_USD. (getSocialBudget 은 항상 채운다.) */
  kindCaps?: Record<SocialSpendKind, number>
}

export type SocialAgentBlockReason = 'ok' | 'mode_off' | 'daily_cap' | 'monthly_cap' | 'cap_zero'

export interface SocialAgentBudget {
  /** UTC 일 에이전트 합계 */
  todayUsd: number
  dailyCapUsd: number
  /** 이번 달 에이전트 합계 (= byKind.agent) */
  monthUsd: number
  monthlyCapUsd: number
  /** 모드가 agent 를 허용 && 오늘 < 일 상한 && 이번 달 < 월 상한 */
  allowed: boolean
  reason: SocialAgentBlockReason
}

/** reserveSocialSpendDetailed 의 거절 사유. */
export type SocialReserveDenial =
  | 'invalid'
  | 'mode'
  | 'budget'
  | 'kind_cap'
  | 'agent_day_cap'
  | 'agent_month_cap'
  | 'ledger'

export type SocialReserveResult =
  | { ok: true; reservation: SpendReservation }
  | { ok: false; reason: SocialReserveDenial }

export interface SpendReservation {
  id: string
  kind: SocialSpendKind
  estimateUsd: number
  month: string
  day: string
  ledger: 'redis'
}

const MICRO = 1_000_000
const MONTH_TTL_SECONDS = 40 * 86400
const DAY_TTL_SECONDS = 3 * 86400
const SETTLED_TTL_SECONDS = 2 * 86400
const LEAN_MONTH_RATIO = 0.85
const LEAN_DAY_PACE_MULTIPLE = 2
const OFF_DAY_PACE_MULTIPLE = 3
/** Redis 장부 실패 후 이 시간 동안은 Redis 를 다시 두드리지 않고 off 로 본다. */
const REDIS_DOWN_HOLD_MS = 60_000
const SETTLED_LOCAL_MAX = 5000

// ── env ────────────────────────────────────────────────────────────────────

/** SOCIAL_LLM 이 off|false|0 이면 false — 소셜 Claude 지출 전체의 마스터 킬 스위치. */
export function socialLlmEnabled(): boolean {
  const v = (process.env.SOCIAL_LLM ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

/** SOCIAL_LLM_MONTHLY_BUDGET_USD — 기본 200, [0, 200] 로 clamp. 숫자가 아니면 기본값. */
export function socialBudgetUsd(): number {
  const raw = (process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD ?? '').trim()
  if (!raw) return SOCIAL_BUDGET_CAP_USD
  const n = Number(raw)
  if (!Number.isFinite(n)) return SOCIAL_BUDGET_CAP_USD
  return Math.min(SOCIAL_BUDGET_CAP_USD, Math.max(0, n))
}

/**
 * full → 전부, lean → draft·safety·reply·agent 만, off → 없음. safety(심사가 돌지 않은 초안의
 * 안전 검사 1회)는 lean 에서도 허용한다 — lean 은 후보 1개·심사 없음이라 모든 초안이 이 검사를
 * 지나야 게시되고, 막으면 lean 인 날엔 아무것도 나가지 않는다.
 */
export function kindAllowedInMode(mode: SocialBudgetMode, kind: SocialSpendKind): boolean {
  if (mode === 'full') return true
  if (mode === 'lean') {
    return kind !== 'judge' && kind !== 'visual' && kind !== 'learn'
  }
  return false
}

/** USD env 하나 — 비었거나 숫자가 아니면 기본값, [min, max] 로 clamp. */
function usdEnv(name: string, fallback: number, max: number): number {
  const raw = (process.env[name] ?? '').trim()
  if (!raw) return fallback
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(0, n))
}

/**
 * 에이전트 일 상한 (UTC 일). full → SOCIAL_AGENT_DAILY_USD (기본 5, [0, 20]),
 * lean → SOCIAL_AGENT_LEAN_DAILY_USD (기본 2, [0, 5]), off → 0. 0 = 에이전트 꺼짐.
 */
export function socialAgentDailyCapUsd(mode: SocialBudgetMode): number {
  if (mode === 'full') return usdEnv('SOCIAL_AGENT_DAILY_USD', 5, 20)
  if (mode === 'lean') return usdEnv('SOCIAL_AGENT_LEAN_DAILY_USD', 2, 5)
  return 0
}

/** 에이전트 월 상한 — SOCIAL_AGENT_MONTHLY_USD (기본 50, [0, 200]). 0 = 에이전트 꺼짐. */
export function socialAgentMonthlyCapUsd(): number {
  return usdEnv('SOCIAL_AGENT_MONTHLY_USD', 50, SOCIAL_BUDGET_CAP_USD)
}

/**
 * kind 별 월 상한 기본값 (USD). env 는 이 값보다 낮게만 설정된다. agent 는 별도 env.
 * safety $15 — 짧은 검사 1회(low effort, 실제 ≈ $0.01~0.02): 심사 없이 뽑힌 초안마다, 캐러셀·
 * 키네틱 릴스 한 세트마다, 에이전트 edit_draft 마다. 보통 달은 비주얼·수정만이라 ≈ $2.5. 한 달
 * 내내 lean(하루 13 슬롯 + 에이전트 추가 6 = 19회)에 에이전트 수정이 많으면 옛 상한 $10 에 닿아
 * 월말 며칠이 비었다 → 2026-12-17 $15 로 올렸다 (시뮬레이션: GROWTH_MONTH "Veto rate". 월 $200
 * 합계 상한은 그대로 — 합계 장부가 따로 지킨다). 상한에 닿으면 검사가 거절되고 초안은 게시되지 않는다
 * (fail closed — 그 실행은 후보 구매를 멈추고, 템플릿 폴백이 켜져 있으면 각도 A 슬롯은 템플릿,
 * generateDrafts). 비주얼은 건너뛰고(이미지 발행), 에이전트 수정은 safety_unavailable 로 거절된다.
 */
export const SOCIAL_KIND_CAP_DEFAULTS_USD: Readonly<
  Record<Exclude<SocialSpendKind, 'agent'>, number>
> = { draft: 115, judge: 45, safety: 15, visual: 12, look: 15, reply: 30, learn: 5 }

const KIND_CAP_ENV: Readonly<Record<Exclude<SocialSpendKind, 'agent'>, string>> = {
  draft: 'SOCIAL_KIND_CAP_DRAFT_USD',
  judge: 'SOCIAL_KIND_CAP_JUDGE_USD',
  safety: 'SOCIAL_KIND_CAP_SAFETY_USD',
  visual: 'SOCIAL_KIND_CAP_VISUAL_USD',
  look: 'SOCIAL_KIND_CAP_LOOK_USD',
  reply: 'SOCIAL_KIND_CAP_REPLY_USD',
  learn: 'SOCIAL_KIND_CAP_LEARN_USD',
}

/** kind 의 월 상한 (USD). SOCIAL_KIND_CAP_*_USD 는 [0, 기본값] 으로 clamp — 낮출 수만 있다. */
export function socialKindCapUsd(kind: SocialSpendKind): number {
  if (kind === 'agent') return socialAgentMonthlyCapUsd()
  const fallback = SOCIAL_KIND_CAP_DEFAULTS_USD[kind]
  return usdEnv(KIND_CAP_ENV[kind], fallback, fallback)
}

function kindCapsUsd(): Record<SocialSpendKind, number> {
  const caps = emptyByKind()
  for (const k of SOCIAL_SPEND_KINDS) caps[k] = socialKindCapUsd(k)
  return caps
}

// ── kind headroom ──────────────────────────────────────────────────────────

/** kind 월 상한까지의 여유 — 'ok' · 'tight'(직선 페이스 위: 부스트 없음) · 'low'(바닥분만 남음). */
export type SocialKindHeadroom = 'ok' | 'tight' | 'low'
/** 조절기가 여유를 보는 kind. */
export type SocialHeadroomKind = 'draft' | 'judge' | 'reply'

/**
 * 'low' 바닥분 (USD) = flat + perDay × 남은 날(오늘 포함).
 *   draft — 하루 13 슬롯 + 에이전트 추가 초안 6 × 후보 1개 (≈ $0.077 2x 생각 실제비용) ≈ $1.5
 *           + 예약 여유 ⇒ $1.8/일: low 가 되면 후보 1·심사 없음으로 내려 남은 날에도 매일 초안이
 *           나온다 (시뮬레이션: 예산 $300·무거운 달에도 매일 13 슬롯).
 *   judge — 하루치 심사 (13 × high ≈ $1.8) 를 덮는 $2: low 면 심사를 멈춘다(후보도 1).
 *   reply — $1: low 면 low effort 그대로 (상한에 닿으면 답글이 멈춘다 — 게시는 계속).
 */
export const SOCIAL_KIND_LOW_FLOOR: Readonly<
  Record<SocialHeadroomKind, { flatUsd: number; perDayUsd: number }>
> = {
  draft: { flatUsd: 0, perDayUsd: 1.8 },
  judge: { flatUsd: 2, perDayUsd: 0 },
  reply: { flatUsd: 1, perDayUsd: 0 },
}

/**
 * kind 하나의 상한 여유 (순수). spentUsd = 이번 달 그 kind 지출(열린 예약 포함), capUsd = 상한.
 * low 를 먼저 본다 — 바닥분 아래면 페이스와 무관하게 low.
 */
export function socialKindHeadroom(
  kind: SocialHeadroomKind,
  spentUsd: number,
  capUsd: number,
  now: Date = new Date()
): SocialKindHeadroom {
  const D = daysInUtcMonth(now)
  const d = now.getUTCDate()
  const floor = SOCIAL_KIND_LOW_FLOOR[kind]
  const remaining = capUsd - Math.max(0, spentUsd)
  if (remaining < floor.flatUsd + floor.perDayUsd * (D - d + 1)) return 'low'
  if (Math.max(0, spentUsd) > (capUsd * d) / D) return 'tight'
  return 'ok'
}

/** 예산 스냅샷의 draft·judge·reply 여유. */
export function socialKindHeadrooms(
  budget: Pick<SocialBudget, 'byKind' | 'kindCaps'>,
  now: Date = new Date()
): Record<SocialHeadroomKind, SocialKindHeadroom> {
  const caps = budget.kindCaps ?? kindCapsUsd()
  const kinds: SocialHeadroomKind[] = ['draft', 'judge', 'reply']
  const out = {} as Record<SocialHeadroomKind, SocialKindHeadroom>
  for (const k of kinds) out[k] = socialKindHeadroom(k, budget.byKind?.[k] ?? 0, caps[k], now)
  return out
}

// ── boost governor ─────────────────────────────────────────────────────────

export type SocialBoostSetting = 'auto' | 'on' | 'off'
/** 0 = boost · 1 = 보통 (오늘의 기존 설정) · 2 = 절약 (정규 슬롯 후보 2) */
export type SocialBoostStage = 0 | 1 | 2

export interface SocialBoost {
  boost: boolean
  stage: SocialBoostStage
  /** 'boost' | 'forced_on' | 'setting_off' | 'mode_lean' | 'mode_off' | 'over_line' |
   *  'busy_today' | 'over_stage2_line' | 'kind_pace' */
  reason: string
  /** draft·judge·reply 월 상한 여유 (socialKindHeadroom). */
  kindHeadroom: Record<SocialHeadroomKind, SocialKindHeadroom>
  setting: SocialBoostSetting
  /** 월 목표 T (USD) */
  targetUsd: number
  /** 오늘 부스트 가능한 '오늘 전까지 월 지출' 상한 = T×(d−1)/D + $3 */
  lineUsd: number
  /** stage 2 선 = 0.825×예산×(d−1)/D */
  stage2LineUsd: number
  /** 오늘 전까지 (UTC) 월 지출 */
  monthBeforeTodayUsd: number
  todayUsd: number
}

const BOOST_TARGET_DEFAULT_USD = 155
const BOOST_TARGET_MAX_USD = 160
/** 목표는 예산의 80% 를 넘지 못한다 — lean (85%) 아래에 머문다. */
const BOOST_TARGET_MAX_RATIO = 0.8
const BOOST_LINE_SLACK_USD = 3
/** 오늘 어드민 에이전트가 pace 의 이 비율을 넘게 썼으면 부스트 없음 (오너가 바쁜 날). */
const BOOST_AGENT_TODAY_PACE_RATIO = 0.5
/**
 * 부스트 초안 실행 하나가 동시에 잡는 최악 예약 (USD): 슬롯 4 × (보통 후보 3 × ~$0.32 + deep
 * ~$0.50). 오늘 합계 + 이 값이 일 lean 선(2×pace)을 넘으면 부스트 없음 — 예약 급증이 실행
 * 도중에 lean 을 일으키지 않게.
 */
export const BOOST_RUN_RESERVATION_USD = 6
/** $200 예산에서 $165 — 이 선을 넘으면 stage 2 (정규 슬롯 후보 3 → 2). */
const STAGE2_BUDGET_RATIO = 0.825

/** SOCIAL_BOOST — auto (기본) | on | off. 모르는 값 = auto. */
export function socialBoostSetting(): SocialBoostSetting {
  const v = (process.env.SOCIAL_BOOST ?? '').trim().toLowerCase()
  if (v === 'off' || v === 'false' || v === '0') return 'off'
  if (v === 'on' || v === 'true' || v === '1') return 'on'
  return 'auto'
}

/** SOCIAL_BOOST_TARGET_USD — 기본 155, [0, min(160, 0.8×예산)] 으로 clamp. */
export function socialBoostTargetUsd(budgetUsd: number = socialBudgetUsd()): number {
  const max = Math.min(BOOST_TARGET_MAX_USD, BOOST_TARGET_MAX_RATIO * Math.max(0, budgetUsd))
  return usdEnv('SOCIAL_BOOST_TARGET_USD', Math.min(BOOST_TARGET_DEFAULT_USD, max), max)
}

/**
 * 부스트 판정 (순수 — 예산 스냅샷과 now 만 본다). 지출을 만들지 않는다.
 * stage 2 는 SOCIAL_BOOST 설정과 무관하게 먼저 본다 (비용 안전 규칙).
 */
export function evaluateSocialBoost(budget: SocialBudget, now: Date = new Date()): SocialBoost {
  const setting = socialBoostSetting()
  const targetUsd = socialBoostTargetUsd(budget.budgetUsd)
  const d = now.getUTCDate()
  const D = daysInUtcMonth(now)
  const elapsed = (d - 1) / D
  const lineUsd = targetUsd * elapsed + BOOST_LINE_SLACK_USD
  const stage2LineUsd = STAGE2_BUDGET_RATIO * budget.budgetUsd * elapsed
  const todayUsd = Math.max(0, budget.todaySpentUsd)
  const monthBeforeTodayUsd = Math.max(0, budget.spentUsd - todayUsd)
  const kindHeadroom = socialKindHeadrooms(budget, now)
  const base = {
    setting,
    targetUsd,
    lineUsd,
    stage2LineUsd,
    monthBeforeTodayUsd,
    todayUsd,
    kindHeadroom,
  }
  const standard = (reason: string, stage: SocialBoostStage = 1): SocialBoost => ({
    ...base,
    boost: false,
    stage,
    reason,
  })
  if (budget.mode === 'off') return standard('mode_off')
  if (budget.mode === 'lean') return standard('mode_lean')
  if (monthBeforeTodayUsd > stage2LineUsd) return standard('over_stage2_line', 2)
  if (setting === 'off') return standard('setting_off')
  // kind 상한 페이스 — 초안·심사가 상한까지의 직선 페이스 위면 부스트(더 많이·더 깊이)를 켜지
  // 않는다. on 도 상한은 따른다.
  if (kindHeadroom.draft !== 'ok' || kindHeadroom.judge !== 'ok') return standard('kind_pace')
  if (setting === 'on') return { ...base, boost: true, stage: 0, reason: 'forced_on' }
  if (monthBeforeTodayUsd > lineUsd) return standard('over_line')
  const agentTodayUsd = Math.max(0, budget.agent?.todayUsd ?? 0)
  if (
    agentTodayUsd > BOOST_AGENT_TODAY_PACE_RATIO * budget.paceUsd ||
    todayUsd + BOOST_RUN_RESERVATION_USD > LEAN_DAY_PACE_MULTIPLE * budget.paceUsd
  ) {
    return standard('busy_today')
  }
  return { ...base, boost: true, stage: 0, reason: 'boost' }
}

/** 지금의 부스트 상태. budget 을 이미 읽었으면 넘겨서 Redis 읽기를 아낀다. */
export async function getSocialBoost(
  now: Date = new Date(),
  budget?: SocialBudget
): Promise<SocialBoost> {
  return evaluateSocialBoost(budget ?? (await getSocialBudget(now)), now)
}

// ── keys (UTC) ─────────────────────────────────────────────────────────────

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** 'YYYY-MM' (UTC) — 예산 월. */
export function socialMonthKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}`
}

function utcDayKey(now: Date): string {
  return `${socialMonthKey(now)}-${pad2(now.getUTCDate())}`
}

function daysInUtcMonth(now: Date): number {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
}

const totalKey = (month: string) => `social:spend:${month}:total`
const kindKey = (month: string, kind: SocialSpendKind) => `social:spend:${month}:${kind}`
const dayKey = (day: string) => `social:spend:day:${day}`
const agentDayKey = (day: string) => `social:spend:day:${day}:agent`
const settledKey = (id: string) => `social:spend:settled:${id}`

/** USD → micro-USD 정수 (올림; 부동소수 잡음은 먼저 걷어낸다 — 0.1 이 100001 이 되지 않게). */
function toMicro(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0
  return Math.ceil(Math.round(usd * MICRO * 1000) / 1000)
}

/** 예약에 실제로 더해지는 양 — 예약·정산이 같은 함수를 써야 정산 delta 가 맞는다. */
function reservedMicro(estimateUsd: number): number {
  return Math.max(1, toMicro(estimateUsd))
}

// ── per-instance state ─────────────────────────────────────────────────────

function emptyByKind(): Record<SocialSpendKind, number> {
  return { draft: 0, judge: 0, safety: 0, reply: 0, learn: 0, visual: 0, look: 0, agent: 0 }
}

let redisDownUntilMs = 0
const settledLocal = new Map<string, true>()

function markRedisDown(where: string): void {
  const wasUp = Date.now() >= redisDownUntilMs
  redisDownUntilMs = Date.now() + REDIS_DOWN_HOLD_MS
  if (wasUp) {
    // error: 알림이 가야 한다 — 이 동안 소셜 Claude 지출은 전부 멈춘다(fail closed).
    logger.error('[social/spend] Redis ledger unavailable — social Claude spend is off', {
      where,
    })
  }
}

function rememberSettled(id: string): void {
  settledLocal.set(id, true)
  if (settledLocal.size > SETTLED_LOCAL_MAX) {
    const oldest = settledLocal.keys().next().value
    if (oldest !== undefined) settledLocal.delete(oldest)
  }
}

/** 테스트 전용: Redis 다운 표시·정산 기록을 비운다. */
export function resetSocialSpendStateForTests(): void {
  redisDownUntilMs = 0
  settledLocal.clear()
}

// ── ledger read + mode ─────────────────────────────────────────────────────

interface LedgerSnapshot {
  ledger: 'redis' | 'unavailable'
  monthMicro: number
  dayMicro: number
  byKindMicro: Record<SocialSpendKind, number>
  /** UTC 일 에이전트 합계 */
  agentDayMicro: number
}

async function readLedger(month: string, day: string): Promise<LedgerSnapshot> {
  if (Date.now() < redisDownUntilMs) return unavailableSnapshot()
  let vals: number[] | null = null
  try {
    vals = await cacheMGetNumbersStrict([
      totalKey(month),
      dayKey(day),
      ...SOCIAL_SPEND_KINDS.map((k) => kindKey(month, k)),
      agentDayKey(day),
    ])
  } catch {
    vals = null
  }
  if (!Array.isArray(vals) || vals.length !== 3 + SOCIAL_SPEND_KINDS.length) {
    markRedisDown('read')
    return unavailableSnapshot()
  }
  const byKindMicro = emptyByKind()
  SOCIAL_SPEND_KINDS.forEach((k, i) => {
    byKindMicro[k] = Math.max(0, vals[2 + i] || 0)
  })
  return {
    ledger: 'redis',
    monthMicro: Math.max(0, vals[0] || 0),
    dayMicro: Math.max(0, vals[1] || 0),
    byKindMicro,
    agentDayMicro: Math.max(0, vals[2 + SOCIAL_SPEND_KINDS.length] || 0),
  }
}

function unavailableSnapshot(): LedgerSnapshot {
  return {
    ledger: 'unavailable',
    monthMicro: 0,
    dayMicro: 0,
    byKindMicro: emptyByKind(),
    agentDayMicro: 0,
  }
}

/** 에이전트 상한 판정 (읽기 스냅샷 기준 — 실제 관문은 예약의 INCRBY 검사). */
function evaluateAgent(mode: SocialBudgetMode, snap: LedgerSnapshot): SocialAgentBudget {
  const dailyCapUsd = socialAgentDailyCapUsd(mode)
  const monthlyCapUsd = socialAgentMonthlyCapUsd()
  const todayMicro = snap.agentDayMicro
  const monthMicro = snap.byKindMicro.agent
  let reason: SocialAgentBlockReason = 'ok'
  if (!kindAllowedInMode(mode, 'agent')) reason = 'mode_off'
  else if (dailyCapUsd <= 0 || monthlyCapUsd <= 0) reason = 'cap_zero'
  else if (todayMicro >= Math.round(dailyCapUsd * MICRO)) reason = 'daily_cap'
  else if (monthMicro >= Math.round(monthlyCapUsd * MICRO)) reason = 'monthly_cap'
  return {
    todayUsd: todayMicro / MICRO,
    dailyCapUsd,
    monthUsd: monthMicro / MICRO,
    monthlyCapUsd,
    allowed: reason === 'ok',
    reason,
  }
}

function evaluateMode(
  snap: LedgerSnapshot,
  budgetMicro: number,
  paceMicro: number
): { mode: SocialBudgetMode; reason: string } {
  if (!socialLlmEnabled()) return { mode: 'off', reason: 'kill_switch' }
  if (budgetMicro <= 0) return { mode: 'off', reason: 'budget_zero' }
  if (!isClaudeAvailable()) return { mode: 'off', reason: 'no_api_key' }
  // 장부를 모르면 지출하지 않는다 (fail closed).
  if (snap.ledger !== 'redis') return { mode: 'off', reason: 'redis_unavailable' }
  if (snap.monthMicro >= budgetMicro) return { mode: 'off', reason: 'month_100pct' }
  if (snap.dayMicro >= OFF_DAY_PACE_MULTIPLE * paceMicro)
    return { mode: 'off', reason: 'day_3x_pace' }
  if (snap.monthMicro >= LEAN_MONTH_RATIO * budgetMicro)
    return { mode: 'lean', reason: 'month_85pct' }
  if (snap.dayMicro >= LEAN_DAY_PACE_MULTIPLE * paceMicro)
    return { mode: 'lean', reason: 'day_2x_pace' }
  return { mode: 'full', reason: 'ok' }
}

function budgetNumbers(now: Date): {
  budgetUsd: number
  budgetMicro: number
  paceUsd: number
  paceMicro: number
} {
  const budgetUsd = socialBudgetUsd()
  const budgetMicro = Math.round(budgetUsd * MICRO)
  const days = daysInUtcMonth(now)
  return { budgetUsd, budgetMicro, paceUsd: budgetUsd / days, paceMicro: budgetMicro / days }
}

/** 이번 달 소셜 Claude 예산 상태 (모드 포함). 읽기 전용 — 지출을 만들지 않는다. */
export async function getSocialBudget(now: Date = new Date()): Promise<SocialBudget> {
  const month = socialMonthKey(now)
  const day = utcDayKey(now)
  const { budgetUsd, budgetMicro, paceUsd, paceMicro } = budgetNumbers(now)
  const snap = await readLedger(month, day)
  const { mode, reason } = evaluateMode(snap, budgetMicro, paceMicro)
  const byKind = emptyByKind()
  for (const k of SOCIAL_SPEND_KINDS) byKind[k] = snap.byKindMicro[k] / MICRO
  return {
    month,
    spentUsd: snap.monthMicro / MICRO,
    budgetUsd,
    mode,
    todaySpentUsd: snap.dayMicro / MICRO,
    paceUsd,
    byKind,
    ledger: snap.ledger,
    reason,
    agent: evaluateAgent(mode, snap),
    kindCaps: kindCapsUsd(),
  }
}

// ── reserve / settle ───────────────────────────────────────────────────────

/**
 * 추정치를 장부에 원자적으로 더한다. 모드가 kind 를 막거나 spent + estimate > budget 이면
 * null (거절 — 호출하지 말 것). 정산(settleSocialSpend)은 호출 결과와 무관하게 반드시 한다.
 * (거절 사유가 필요하면 reserveSocialSpendDetailed.)
 */
export async function reserveSocialSpend(
  estimateUsd: number,
  kind: SocialSpendKind,
  now: Date = new Date()
): Promise<SpendReservation | null> {
  const r = await reserveSocialSpendDetailed(estimateUsd, kind, now)
  return r.ok ? r.reservation : null
}

/**
 * reserveSocialSpend + 거절 사유. agent 가 아닌 kind 는
 * 월 합계 INCRBY → 예산 검사 → 월 kind INCRBY → kind 상한 검사 → 일 합계. agent 는 월 합계 → 일 agent(일 상한) →
 * 월 agent(월 상한) → 일 합계 순서로, 상한을 넘으면 더한 것을 모두 되돌리고 거절한다.
 * INCRBY 가 null 이면 'ledger' (더한 것은 되돌리고, fail closed).
 */
export async function reserveSocialSpendDetailed(
  estimateUsd: number,
  kind: SocialSpendKind,
  now: Date = new Date()
): Promise<SocialReserveResult> {
  if (!SOCIAL_SPEND_KINDS.includes(kind)) return { ok: false, reason: 'invalid' }
  if (!Number.isFinite(estimateUsd) || estimateUsd < 0) {
    logger.warn('[social/spend] reservation denied: invalid estimate', { kind })
    return { ok: false, reason: 'invalid' }
  }
  const month = socialMonthKey(now)
  const day = utcDayKey(now)
  const budget = await getSocialBudget(now)
  if (!kindAllowedInMode(budget.mode, kind)) {
    logger.info('[social/spend] reservation denied by mode', {
      kind,
      mode: budget.mode,
      reason: budget.reason,
    })
    return { ok: false, reason: 'mode' }
  }
  const { budgetMicro } = budgetNumbers(now)
  const est = reservedMicro(estimateUsd)

  let agentCaps: { dayMicro: number; monthMicro: number } | null = null
  if (kind === 'agent') {
    const dayCap = socialAgentDailyCapUsd(budget.mode)
    const monthCap = socialAgentMonthlyCapUsd()
    if (dayCap <= 0) return { ok: false, reason: 'agent_day_cap' }
    if (monthCap <= 0) return { ok: false, reason: 'agent_month_cap' }
    agentCaps = { dayMicro: Math.round(dayCap * MICRO), monthMicro: Math.round(monthCap * MICRO) }
  }

  // 모드가 off 가 아니면 장부는 redis 다 (evaluateMode 가 보장).
  const newTotal = await cacheIncrBy(totalKey(month), est, MONTH_TTL_SECONDS)
  if (newTotal === null) {
    // 쓰기 실패 — INCRBY 가 반영됐는지 모른다. 지출하지 않는다 (fail closed).
    markRedisDown('reserve')
    return { ok: false, reason: 'ledger' }
  }
  if (newTotal > budgetMicro) {
    // 예산을 넘는 예약 — 즉시 되돌리고 거절. (되돌리기 실패 시 장부가 과대계상될 뿐,
    // 과소계상은 없다 — fail high.)
    await cacheIncrBy(totalKey(month), -est, MONTH_TTL_SECONDS)
    logger.info('[social/spend] reservation denied: would exceed monthly budget', {
      kind,
      estimateUsd,
      budgetUsd: budget.budgetUsd,
    })
    return { ok: false, reason: 'budget' }
  }

  if (agentCaps) {
    return reserveAgentRest(est, estimateUsd, month, day, agentCaps)
  }

  // kind 월 상한: 더해 보고 넘으면 kind·합계를 되돌린다 (에이전트 월 상한과 같은 방식).
  const kindCapMicro = Math.round(socialKindCapUsd(kind) * MICRO)
  const k = await cacheIncrBy(kindKey(month, kind), est, MONTH_TTL_SECONDS)
  if (k === null) {
    // kind 장부를 모르면 상한을 지킬 수 없다 — 합계를 되돌리고 거절 (fail closed).
    await cacheIncrBy(totalKey(month), -est, MONTH_TTL_SECONDS)
    markRedisDown('reserve-kind')
    return { ok: false, reason: 'ledger' }
  }
  if (k > kindCapMicro) {
    await Promise.all([
      cacheIncrBy(kindKey(month, kind), -est, MONTH_TTL_SECONDS),
      cacheIncrBy(totalKey(month), -est, MONTH_TTL_SECONDS),
    ])
    logger.info('[social/spend] reservation denied: kind monthly cap', {
      kind,
      estimateUsd,
      capUsd: kindCapMicro / MICRO,
    })
    return { ok: false, reason: 'kind_cap' }
  }
  const d = await cacheIncrBy(dayKey(day), est, DAY_TTL_SECONDS)
  if (d === null) {
    logger.warn('[social/spend] partial ledger write (day counter)', { kind })
  }
  return {
    ok: true,
    reservation: { id: randomUUID(), kind, estimateUsd, month, day, ledger: 'redis' },
  }
}

/** 에이전트 예약의 나머지 (월 합계는 이미 더해졌다). 거절이면 더한 것을 모두 되돌린다. */
async function reserveAgentRest(
  est: number,
  estimateUsd: number,
  month: string,
  day: string,
  caps: { dayMicro: number; monthMicro: number }
): Promise<SocialReserveResult> {
  const added: Array<{ key: string; ttl: number }> = [
    { key: totalKey(month), ttl: MONTH_TTL_SECONDS },
  ]
  const rollback = async () => {
    await Promise.all(added.map((a) => cacheIncrBy(a.key, -est, a.ttl)))
  }
  const ledgerFail = async (where: string) => {
    await rollback()
    markRedisDown(where)
    return { ok: false as const, reason: 'ledger' as const }
  }

  const agentDay = await cacheIncrBy(agentDayKey(day), est, DAY_TTL_SECONDS)
  if (agentDay === null) return ledgerFail('reserve-agent-day')
  added.push({ key: agentDayKey(day), ttl: DAY_TTL_SECONDS })
  if (agentDay > caps.dayMicro) {
    await rollback()
    logger.info('[social/spend] reservation denied: agent daily cap', { estimateUsd })
    return { ok: false, reason: 'agent_day_cap' }
  }

  const agentMonth = await cacheIncrBy(kindKey(month, 'agent'), est, MONTH_TTL_SECONDS)
  if (agentMonth === null) return ledgerFail('reserve-agent-month')
  added.push({ key: kindKey(month, 'agent'), ttl: MONTH_TTL_SECONDS })
  if (agentMonth > caps.monthMicro) {
    await rollback()
    logger.info('[social/spend] reservation denied: agent monthly cap', { estimateUsd })
    return { ok: false, reason: 'agent_month_cap' }
  }

  const dayTotal = await cacheIncrBy(dayKey(day), est, DAY_TTL_SECONDS)
  if (dayTotal === null) return ledgerFail('reserve-agent-total-day')

  return {
    ok: true,
    reservation: { id: randomUUID(), kind: 'agent', estimateUsd, month, day, ledger: 'redis' },
  }
}

/**
 * (actual − estimate) 을 장부에 더한다 (음수 가능). 예약 id 당 한 번만 반영된다.
 * 호출이 과금됐는지 모르는 실패(timeout/네트워크)는 actual = estimate 로 정산한다(fail closed).
 */
export async function settleSocialSpend(res: SpendReservation, actualUsd: number): Promise<void> {
  if (!res || typeof res.id !== 'string' || !res.id) return
  if (settledLocal.has(res.id)) return
  const delta = toMicro(actualUsd) - reservedMicro(res.estimateUsd)

  const first = await cacheSetNx(settledKey(res.id), '1', SETTLED_TTL_SECONDS)
  rememberSettled(res.id)
  if (first === false) return // 다른 인스턴스가 이미 정산
  if (delta === 0) return
  const [t, k, d, a] = await Promise.all([
    cacheIncrBy(totalKey(res.month), delta, MONTH_TTL_SECONDS),
    cacheIncrBy(kindKey(res.month, res.kind), delta, MONTH_TTL_SECONDS),
    cacheIncrBy(dayKey(res.day), delta, DAY_TTL_SECONDS),
    res.kind === 'agent'
      ? cacheIncrBy(agentDayKey(res.day), delta, DAY_TTL_SECONDS)
      : Promise.resolve(0),
  ])
  if (t === null || k === null || d === null || a === null) {
    // 정산 실패 = 추정치가 그대로 남는다 (과대계상 — 예산 쪽으로 안전).
    logger.warn('[social/spend] settle could not update the Redis ledger', { kind: res.kind })
    markRedisDown('settle')
  }
}
