/**
 * 소셜 마케팅 Claude 월 예산 장부 + 모드 가드 (full / lean / off). 서버 전용.
 *
 * 왜: 소셜 자동화(초안·심사·비주얼·답글·학습)는 Claude API 크레딧만으로 돌고, 월 예산은
 * **최대 $200** 이다. "넘지 않는다" 를 호출처의 선의가 아니라 구조로 보장하려고, 모든
 * 소셜 Claude 호출은 src/lib/social/llm.ts 한 곳을 지나고 그 문이 여기서 예약→정산한다.
 *
 * 장부 (Redis, micro-USD 정수 — cacheIncrBy 로 원자 가감):
 *   social:spend:{YYYY-MM}:total          월 합계 (열린 예약 포함)   TTL 40일
 *   social:spend:{YYYY-MM}:{kind}         월 kind 별                 TTL 40일
 *   social:spend:day:{YYYY-MM-DD}         UTC 일 합계                TTL 3일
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
 * pace = 예산 / 그 달 일수 ($200, 31일 ⇒ $6.45/일). lean 은 draft·reply 만 허용
 * (심사·비주얼·학습 없음). 남는 예산은 여유분이지 목표가 아니다 — 소진하려고 호출을
 * 늘리지 않는다.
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

export type SocialSpendKind = 'draft' | 'judge' | 'reply' | 'learn' | 'visual'
export type SocialBudgetMode = 'full' | 'lean' | 'off'

export const SOCIAL_SPEND_KINDS: readonly SocialSpendKind[] = [
  'draft',
  'judge',
  'reply',
  'learn',
  'visual',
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
}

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

/** full → 전부, lean → draft·reply 만, off → 없음. */
export function kindAllowedInMode(mode: SocialBudgetMode, kind: SocialSpendKind): boolean {
  if (mode === 'full') return true
  if (mode === 'lean') return kind === 'draft' || kind === 'reply'
  return false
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
  return { draft: 0, judge: 0, reply: 0, learn: 0, visual: 0 }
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
}

async function readLedger(month: string, day: string): Promise<LedgerSnapshot> {
  if (Date.now() < redisDownUntilMs) return unavailableSnapshot()
  let vals: number[] | null = null
  try {
    vals = await cacheMGetNumbersStrict([
      totalKey(month),
      dayKey(day),
      ...SOCIAL_SPEND_KINDS.map((k) => kindKey(month, k)),
    ])
  } catch {
    vals = null
  }
  if (!Array.isArray(vals) || vals.length !== 2 + SOCIAL_SPEND_KINDS.length) {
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
  }
}

function unavailableSnapshot(): LedgerSnapshot {
  return { ledger: 'unavailable', monthMicro: 0, dayMicro: 0, byKindMicro: emptyByKind() }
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
  }
}

// ── reserve / settle ───────────────────────────────────────────────────────

/**
 * 추정치를 장부에 원자적으로 더한다. 모드가 kind 를 막거나 spent + estimate > budget 이면
 * null (거절 — 호출하지 말 것). 정산(settleSocialSpend)은 호출 결과와 무관하게 반드시 한다.
 */
export async function reserveSocialSpend(
  estimateUsd: number,
  kind: SocialSpendKind,
  now: Date = new Date()
): Promise<SpendReservation | null> {
  if (!SOCIAL_SPEND_KINDS.includes(kind)) return null
  if (!Number.isFinite(estimateUsd) || estimateUsd < 0) {
    logger.warn('[social/spend] reservation denied: invalid estimate', { kind })
    return null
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
    return null
  }
  const { budgetMicro } = budgetNumbers(now)
  const est = reservedMicro(estimateUsd)

  // 모드가 off 가 아니면 장부는 redis 다 (evaluateMode 가 보장).
  const newTotal = await cacheIncrBy(totalKey(month), est, MONTH_TTL_SECONDS)
  if (newTotal === null) {
    // 쓰기 실패 — INCRBY 가 반영됐는지 모른다. 지출하지 않는다 (fail closed).
    markRedisDown('reserve')
    return null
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
    return null
  }
  const [k, d] = await Promise.all([
    cacheIncrBy(kindKey(month, kind), est, MONTH_TTL_SECONDS),
    cacheIncrBy(dayKey(day), est, DAY_TTL_SECONDS),
  ])
  if (k === null || d === null) {
    logger.warn('[social/spend] partial ledger write (kind/day counters)', { kind })
  }
  return { id: randomUUID(), kind, estimateUsd, month, day, ledger: 'redis' }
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
  const [t, k, d] = await Promise.all([
    cacheIncrBy(totalKey(res.month), delta, MONTH_TTL_SECONDS),
    cacheIncrBy(kindKey(res.month, res.kind), delta, MONTH_TTL_SECONDS),
    cacheIncrBy(dayKey(res.day), delta, DAY_TTL_SECONDS),
  ])
  if (t === null || k === null || d === null) {
    // 정산 실패 = 추정치가 그대로 남는다 (과대계상 — 예산 쪽으로 안전).
    logger.warn('[social/spend] settle could not update the Redis ledger', { kind: res.kind })
    markRedisDown('settle')
  }
}
