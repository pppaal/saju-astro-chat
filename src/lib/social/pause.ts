// src/lib/social/pause.ts
//
// 소셜 자동화 일시정지 스위치 — LLM 없이 언제든 동작한다 (어드민 버튼·에이전트 pause 도구가
// 쓰고, 크론이 읽는다). 상태는 Redis 키 5개(전체·쓰레드·인스타·댓글 답글·초안 생성).
//
//   social:pause:{scope}                  PauseFlag JSON   TTL = until − now + 60초 (null 이면 365일)
//   social:pause:forfeit:{platform}:{day} {units:[k,…]}    TTL 3일 — 정지 중에 지나간 몫 번호(그날 k번째
//                                                          게시 몫, 1부터)의 합집합. 재개 후 몰아치기 방지.
//                                                          옛 정수 값 n 은 1..n 으로 읽는다.
//
// 읽기는 다섯 키를 mget 한 번(cacheGetManyResult — 인스턴스 L1 우회)으로 한다. 낡은 L1 값이면
// "멈춰" 가 다른 인스턴스에 늦게 닿는다.
//
// 읽지 못할 때 (fail mode):
//   - 게시(threads·instagram)·댓글 답글 → 멈춘 것으로 본다. 공개·되돌릴 수 없는 일이라 "멈춰" 를
//     Redis 장애 중에도 믿을 수 있어야 한다. 놓친 슬롯은 비용이 작다.
//   - 초안 생성 → 멈추지 않은 것으로 본다. 내부·되돌릴 수 있는 일이고, Redis 가 완전히 죽으면
//     어차피 저장도 예산 장부도 안 된다.
// 깨진 값(플래그로 파싱 불가)은 기한 없는 활성 플래그로 본다 (fail closed).
//
// 어드민의 손 게시(수동 발행 버튼·확인 카드)는 막지 않는다 — 응답에 경고만 싣는다.
//
// 에이전트 규칙(오너의 정지가 Claude 와 무관하게 버티도록):
//   - 에이전트 pause 는 단조(keepLonger) — 이미 더 길거나 기한 없는 정지가 있으면 그대로 둔다.
//     줄이거나 풀 수 있는 건 버튼 라우트와 에이전트의 resume 뿐.
//   - origin = 이 정지를 처음 건 쪽. 에이전트가 버튼 정지를 늘려도 origin 은 'button' 으로 남고,
//     에이전트 resume 은 origin 'button' 플래그를 지우지 않는다(handlers.ts).
// 서버 전용.

import { cacheDel, cacheGetManyResult, cacheSetResult } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import type { PauseStateView } from './agent/contract'

export const PAUSE_SCOPES = ['all', 'threads', 'instagram', 'replies', 'drafts'] as const
export type PauseScope = (typeof PAUSE_SCOPES)[number]
export type PauseTarget = Exclude<PauseScope, 'all'>
export const PAUSE_TARGETS: readonly PauseTarget[] = ['threads', 'instagram', 'replies', 'drafts']

export interface PauseFlag {
  scope: PauseScope
  /** ISO; null = 재개할 때까지 */
  until: string | null
  /** ≤ 200자, 어드민용, 언어 무관 */
  reason: string
  /** 어드민 이메일 */
  setBy: string
  via: 'button' | 'agent'
  setAt: string
  /** 이 정지를 처음 건 쪽 — 에이전트가 버튼 정지를 늘려도 'button'. 없으면 via 로 본다. */
  origin?: 'button' | 'agent'
}

/** 플래그를 처음 건 쪽 (origin 없는 옛 값은 via). */
export function pauseOrigin(flag: PauseFlag): 'button' | 'agent' {
  return flag.origin ?? flag.via
}

export const pauseKey = (s: PauseScope) => `social:pause:${s}`
export const forfeitKey = (p: 'threads' | 'instagram', day: string) =>
  `social:pause:forfeit:${p}:${day}`

export type PauseState =
  | { readable: true; flags: Partial<Record<PauseScope, PauseFlag>> }
  | { readable: false }

export interface EffectivePause {
  paused: boolean
  by: PauseScope | 'unknown' | null
  until: string | null
  /** 활성 플래그(자기·'all') 중 가장 이른 setAt — 정지가 시작된 시각. 모르면 null. */
  since?: string | null
}

const MIN_UNTIL_AHEAD_MS = 60_000
const MAX_UNTIL_AHEAD_MS = 14 * 86400_000
const INDEFINITE_TTL_SECONDS = 365 * 86400
const TTL_SLACK_SECONDS = 60
const FORFEIT_TTL_SECONDS = 3 * 86400
const REASON_MAX = 200

export function isPauseScope(v: unknown): v is PauseScope {
  return typeof v === 'string' && (PAUSE_SCOPES as readonly string[]).includes(v)
}

function isoOrNull(v: unknown): string | null | undefined {
  if (v === null) return null
  if (typeof v === 'string' && Number.isFinite(Date.parse(v))) return v
  return undefined
}

/** 저장된 값 → 플래그. 파싱 불가면 기한 없는 활성 플래그(fail closed). */
function parseFlag(scope: PauseScope, raw: unknown): PauseFlag {
  let v: unknown = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      v = null
    }
  }
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>
    const until = isoOrNull(o.until)
    if (o.scope === scope && until !== undefined) {
      return {
        scope,
        until,
        reason: typeof o.reason === 'string' ? o.reason.slice(0, REASON_MAX) : '',
        setBy: typeof o.setBy === 'string' ? o.setBy : 'unknown',
        via: o.via === 'agent' ? 'agent' : 'button',
        setAt: typeof o.setAt === 'string' ? o.setAt : '',
        ...(o.origin === 'agent' || o.origin === 'button' ? { origin: o.origin } : {}),
      }
    }
  }
  return {
    scope,
    until: null,
    reason: 'unreadable flag value (treated as paused)',
    setBy: 'unknown',
    via: 'button',
    setAt: '',
  }
}

/** 다섯 플래그를 한 번에 읽는다 (mget — L1 우회). 기한 지난 플래그는 없는 것으로 본다. */
export async function readPauseState(now: Date = new Date()): Promise<PauseState> {
  let res: Awaited<ReturnType<typeof cacheGetManyResult<unknown>>>
  try {
    res = await cacheGetManyResult<unknown>(PAUSE_SCOPES.map(pauseKey))
  } catch {
    return { readable: false }
  }
  if (!res.hit || !Array.isArray(res.data) || res.data.length !== PAUSE_SCOPES.length) {
    return { readable: false }
  }
  const flags: Partial<Record<PauseScope, PauseFlag>> = {}
  PAUSE_SCOPES.forEach((scope, i) => {
    const raw = res.data?.[i]
    if (raw === null || raw === undefined) return
    const flag = parseFlag(scope, raw)
    if (flag.until !== null && Date.parse(flag.until) <= now.getTime()) return
    flags[scope] = flag
  })
  return { readable: true, flags }
}

function laterUntil(a: PauseFlag, b: PauseFlag): PauseFlag {
  if (a.until === null) return a
  if (b.until === null) return b
  return Date.parse(a.until) >= Date.parse(b.until) ? a : b
}

/**
 * 대상 하나의 실효 정지. 자기 플래그나 'all' 이 활성이면 정지 — 둘 다면 늦게 끝나는 쪽.
 * 'all'(전체 정지)은 밖으로 나가는 일(게시·답글)만 멈춘다 — 초안 생성은 자기 플래그로만 멈춘다.
 * 초안 크론은 하루 한 창(08:35~09:35 UTC)에만 돌아서, 전체 정지가 그 창에 걸리면 그날 초안이
 * 없어 재개 뒤에도 게시가 0건이 되기 때문이다(초안은 내부·되돌릴 수 있는 일).
 * 읽지 못하면: 게시·답글은 정지(by 'unknown'), 초안은 진행(by 'unknown').
 */
export function effectivePause(state: PauseState, target: PauseTarget): EffectivePause {
  if (!state.readable) {
    return { paused: target !== 'drafts', by: 'unknown', until: null }
  }
  const own = state.flags[target]
  const all = target === 'drafts' ? undefined : state.flags.all
  const active = own && all ? laterUntil(own, all) : (own ?? all)
  if (!active) return { paused: false, by: null, until: null }
  const starts = [own, all]
    .map((f) => (f ? Date.parse(f.setAt) : NaN))
    .filter((ms) => Number.isFinite(ms))
  const since = starts.length > 0 ? new Date(Math.min(...starts)).toISOString() : null
  return { paused: true, by: active.scope, until: active.until, ...(since ? { since } : {}) }
}

export async function isPaused(
  target: PauseTarget,
  now: Date = new Date()
): Promise<EffectivePause> {
  return effectivePause(await readPauseState(now), target)
}

/** UI·도구 결과용 보기. */
export function toPauseStateView(state: PauseState): PauseStateView {
  const effective = Object.fromEntries(
    PAUSE_TARGETS.map((t) => [t, effectivePause(state, t)])
  ) as PauseStateView['effective']
  return {
    readable: state.readable,
    flags: state.readable ? { ...state.flags } : {},
    effective,
  }
}

export async function readPauseStateView(now: Date = new Date()): Promise<PauseStateView> {
  return toPauseStateView(await readPauseState(now))
}

export interface SetPauseResult {
  ok: boolean
  flag?: PauseFlag
  /** 쓰기 전 이 범위의 활성 플래그(없으면 null, 읽지 못했으면 undefined) — 감사용 */
  previous?: PauseFlag | null
  /** keepLonger 로 기존(더 긴) 정지를 그대로 둔 경우 — flag 는 기존 플래그 */
  keptExisting?: boolean
  error?: 'invalid_until' | 'invalid_scope' | 'write_failed' | 'state_unreadable'
}

/** a 가 b 보다 늦게(또는 같이) 끝나는가 — null = 해제할 때까지. */
function endsNoEarlier(a: string | null, b: string | null): boolean {
  if (a === null) return true
  if (b === null) return false
  return Date.parse(a) >= Date.parse(b)
}

/**
 * 정지 설정. until 은 (now + 60초, now + 14일] 또는 null. 저장 실패면 write_failed.
 * keepLonger(에이전트): 같은 범위에 이미 같거나 더 길게 끝나는 정지가 있으면 쓰지 않고 그 플래그를
 * 돌려준다(keptExisting). 상태를 읽지 못하면 기한 없는 정지만 쓴다(줄일 위험이 없으니) — 기한
 * 있는 요청은 state_unreadable. 버튼 라우트는 keepLonger 없이 부른다(오너는 줄이거나 바꿀 수 있다).
 */
export async function setPause(
  input: Omit<PauseFlag, 'setAt' | 'origin'>,
  now: Date = new Date(),
  opts: { keepLonger?: boolean } = {}
): Promise<SetPauseResult> {
  if (!isPauseScope(input.scope)) return { ok: false, error: 'invalid_scope' }
  let ttl = INDEFINITE_TTL_SECONDS
  let until: string | null = null
  if (input.until !== null) {
    const ms = typeof input.until === 'string' ? Date.parse(input.until) : NaN
    const ahead = ms - now.getTime()
    if (!Number.isFinite(ms) || ahead <= MIN_UNTIL_AHEAD_MS || ahead > MAX_UNTIL_AHEAD_MS) {
      return { ok: false, error: 'invalid_until' }
    }
    until = new Date(ms).toISOString()
    ttl = Math.ceil(ahead / 1000) + TTL_SLACK_SECONDS
  }
  const via: PauseFlag['via'] = input.via === 'agent' ? 'agent' : 'button'

  // 지금 이 범위의 플래그 (감사·단조 규칙용). 버튼은 읽기 실패여도 쓴다.
  let state: PauseState
  try {
    state = await readPauseState(now)
  } catch {
    state = { readable: false }
  }
  const previous = state.readable ? (state.flags[input.scope] ?? null) : undefined
  if (opts.keepLonger) {
    if (previous === undefined && until !== null) return { ok: false, error: 'state_unreadable' }
    if (previous && endsNoEarlier(previous.until, until)) {
      logger.info('[social/pause] kept existing longer pause', {
        scope: input.scope,
        existingUntil: previous.until,
        requestedUntil: until,
      })
      return { ok: true, flag: previous, previous, keptExisting: true }
    }
  }

  const flag: PauseFlag = {
    scope: input.scope,
    until,
    reason: (input.reason ?? '').trim().slice(0, REASON_MAX),
    setBy: (input.setBy ?? '').slice(0, 200) || 'unknown',
    via,
    setAt: now.toISOString(),
    // 에이전트가 기존 정지를 늘리면 처음 건 쪽을 물려받는다(버튼 정지를 에이전트가 풀 수 없게).
    origin: via === 'agent' && previous ? pauseOrigin(previous) : via,
  }
  const res = await cacheSetResult(pauseKey(flag.scope), flag, ttl)
  if (!res.ok) {
    logger.error('[social/pause] pause flag could not be written', { scope: flag.scope })
    return { ok: false, error: 'write_failed', ...(previous !== undefined ? { previous } : {}) }
  }
  logger.info('[social/pause] paused', { scope: flag.scope, until, via: flag.via })
  return { ok: true, flag, ...(previous !== undefined ? { previous } : {}) }
}

/** 정지 해제. 'all' 은 다섯 플래그를 전부 지운다("전체 재개"). */
export async function clearPause(
  scope: PauseScope
): Promise<{ ok: boolean; cleared: PauseScope[] }> {
  if (!isPauseScope(scope)) return { ok: false, cleared: [] }
  return clearPauseScopes(scope === 'all' ? [...PAUSE_SCOPES] : [scope])
}

/** 주어진 범위 플래그만 지운다 (에이전트 resume 은 자기가 건 플래그만). */
export async function clearPauseScopes(
  scopes: readonly PauseScope[]
): Promise<{ ok: boolean; cleared: PauseScope[] }> {
  const list = [...new Set(scopes.filter(isPauseScope))]
  if (list.length === 0) return { ok: true, cleared: [] }
  const results = await Promise.all(list.map((s) => cacheDel(pauseKey(s))))
  const ok = results.every(Boolean)
  if (!ok) logger.error('[social/pause] pause flag could not be cleared', { scopes: list })
  else logger.info('[social/pause] resumed', { scopes: list })
  return { ok, cleared: list.filter((_, i) => results[i]) }
}

const MAX_FORFEIT_UNIT = 50

/** 저장값 → 몫 번호 집합. 옛 정수 n → 1..n. 깨진 값은 빈 집합. */
function parseForfeitUnits(raw: unknown): Set<number> {
  let v: unknown = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      v = Number(v)
    }
  }
  const out = new Set<number>()
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
    for (let k = 1; k <= Math.min(MAX_FORFEIT_UNIT, Math.floor(v)); k++) out.add(k)
    return out
  }
  if (v && typeof v === 'object' && Array.isArray((v as { units?: unknown }).units)) {
    for (const k of (v as { units: unknown[] }).units) {
      if (typeof k === 'number' && Number.isInteger(k) && k >= 1 && k <= MAX_FORFEIT_UNIT) {
        out.add(k)
      }
    }
  }
  return out
}

/**
 * 정지 중에 지나간 몫 번호를 합집합으로 기록하고 그날 총 포기 수를 돌려준다(TTL 3일).
 * 같은 구간을 두 번 기록해도(겹친 정지·재실행) 한 번만 센다. 읽기·쓰기 실패면 기존 수(모르면 0).
 */
export async function recordForfeitUnits(
  platform: 'threads' | 'instagram',
  day: string,
  units: readonly number[]
): Promise<number> {
  const res = await cacheGetManyResult<unknown>([forfeitKey(platform, day)])
  if (!res.hit) return 0
  const current = parseForfeitUnits(res.data?.[0])
  const before = current.size
  for (const k of units) {
    if (Number.isInteger(k) && k >= 1 && k <= MAX_FORFEIT_UNIT) current.add(k)
  }
  if (current.size === before) return before
  const sorted = [...current].sort((a, b) => a - b)
  const w = await cacheSetResult(forfeitKey(platform, day), { units: sorted }, FORFEIT_TTL_SECONDS)
  return w.ok ? sorted.length : before
}

/** 정지로 포기한 그날 몫 수. 읽기 오류는 0 (따라잡기는 MAX_PUBLISH_PER_RUN 으로 묶인다). */
export async function readForfeit(platform: 'threads' | 'instagram', day: string): Promise<number> {
  try {
    const res = await cacheGetManyResult<unknown>([forfeitKey(platform, day)])
    if (!res.hit) return 0
    return parseForfeitUnits(res.data?.[0]).size
  } catch {
    return 0
  }
}
