// src/lib/social/replies/runReplies.ts
//
// 댓글 자동 답글 파이프라인 (크론 social-replies, 하루 8회 ≈ 2시간마다). 서버 전용.
// 새 댓글이 없으면 Claude 를 부르지 않는다 — 호출은 처리 전 댓글 1건당 최대 1회뿐.
//
// 0) 게이트: SOCIAL_AUTO_REPLY=on · 일시정지(pause.ts — 'replies' 또는 'all', 읽지 못해도 멈춤) ·
//    플랫폼 키 · 예산 모드(off ⇒ 건너뜀) · 일 상한 > 0 · 실행 락. 게시 직전에도 정지를 다시 보고,
//    멈췄으면 클레임을 풀고(재개 후 재시도) 이번 실행을 끝낸다.
//    락을 확인할 수 없으면(Redis 없음) 실행하지 않는다 — 답글은 원자 클레임이
//    확인될 때만 게시하므로(fail closed) Redis 없이 돌면 Claude 비용만 쓰고 아무것도 못 단다.
// 1) 우리 글: 최근 4 개 ET 하루의 초안 중 threads/instagram 변형에 externalId 가 있고
//    발행 72시간 이내(publishedAt 없으면 초안 날짜)인 것. 최신 글부터.
// 2) 댓글 조회(최상위만). 플랫폼별 첫 권한/토큰/레이트리밋 에러 ⇒ 그 플랫폼만 이번 실행
//    중단, 로그는 하루 1회.
// 3) 위기 키워드(정규식)가 가장 먼저 — 작성자·중복·숨김 판단보다 앞(⇒ 어드민 플래그, 절대
//    답글 없음). 위기 플래그(정규식이든 모델 판단이든)는 관리자 기기로 즉시 푸시 1건
//    (crisisAlert.ts — 원문 없이, 댓글당 1번; 보내지 못하면 다음 실행이 72시간 안에서 다시 보냄).
//    그다음 결정론 스킵(LLM 없음): 우리 댓글 · 이미 처리 · 숨김 · 같은 글 같은 작성자 · 링크 ·
//    스팸 · 이모지만/짧음.
// 3a) 사기·사칭 댓글 자동 숨김(autoHide.ts — 결정론 규칙, LLM 없음): 아직 처리하지 않은
//    댓글이 "연락 경로 + 권유 + 사기 표지" 규칙에 걸리면 플랫폼 숨김 API(삭제 아님)를 부르고
//    어드민 "봇이 숨긴 댓글" 목록에 남긴다(hiddenStore.ts). 기본은 그림자 모드(SOCIAL_AUTO_HIDE
//    미설정): Meta 를 부르지 않고 "숨겼을 댓글" 로만 기록 — 오탐을 본 뒤 on 으로.
//    위기·고통 신호가 있는 댓글·우리 댓글은 절대 숨기지 않는다.
//    댓글당 락 1번, ET 하루 상한(SOCIAL_AUTO_HIDE_DAILY_LIMIT, 기본 50), Meta 호출 직전 정지
//    재확인, 권한·토큰·레이트리밋 에러는 그 플랫폼을 이번 실행에서 멈춘다(답글과 같은 처리).
//    어드민이 해제한 댓글은 다시 숨기지 않는다. 킬 스위치 SOCIAL_AUTO_HIDE=off.
// 3b) 고통·학대 신호(classify.hasDistressSignal, 넓게) + 스팸·사기·링크 표지가 섞인 댓글은
//    숨기지도 스팸으로 버리지도 않는다 — 모델이 분류해 위기면 플래그 + 푸시, 민감 카테고리면
//    플래그, 아니면 스킵(답글은 절대 없음). 모델을 부를 수 없으면 어드민 검토('review') 플래그.
// 3c) 위기 전용 스캔: SOCIAL_AUTO_REPLY 꺼짐 · 일시정지 · 예산 off · 상한 0 이면 공개 행동
//    (답글·숨김)과 Claude 호출 없이 댓글을 읽어 정규식 위기 댓글만 플래그 + 관리자 푸시한다 —
//    관리자 알림은 공개 행동이 아니므로 정지가 막지 않는다. 킬 스위치 SOCIAL_CRISIS_ALERT=off
//    (그러면 이 스캔도 없음). 실행 락·72시간 창·푸시 하루 상한은 같다.
// 4) 댓글당 Claude 1회(kind 'reply' — 예산 가드 통과 시에만). 댓글은 마스킹 + 구분 블록.
// 5) 결과 검증 — 민감 카테고리 ⇒ 플래그, 본문 검증 실패 ⇒ 스킵.
// 6) 게시 전 클레임(SET NX) → 작성자 키 → 게시 → done / 일시 실패면 두 키 해제(검증된
//    문구는 2일 보관 — 재시도 때 Claude 재호출 없음) / 영구 실패면 failed.
//    같은 댓글에 두 번 답글하지 않는다.
// 7) 상한: 일 답글 replyDailyLimit(mode), 일 LLM 호출 1.5×상한, 실행당 ceil(상한/2).
//    지출 조절기가 부스트면 분류를 social.reply.boost(medium effort)로 — 행동 규칙은 같다.
// 8) 반복 방지(Meta 스팸 규칙): CTA("link in bio") 답글은 플랫폼당 하루 ceil(상한/8)
//    (두 플랫폼 합 ≈ 답글 4개 중 1개), 같은 문구(정규화 해시)는 플랫폼당 하루 1번.
//    넘으면 그 댓글은 답글 없이 스킵 — 문구를 잘라 고치지 않는다.
// 9) 모델이 분류하지 못한 댓글(refusal · invalid_json · truncated)은 스킵이 아니라 어드민
//    플래그('review') — 위기 표현이 정규식을 빠져나갔을 수 있다.
//
// 로그에는 id·플랫폼·카테고리·행동만 — 댓글 원문·작성자 이름은 남기지 않는다.

import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { recentSocialDayKeys, socialDayKey } from '../dayKey'
import { getDrafts } from '../draftStore'
import { getIgAccessToken } from '../igToken'
import { callSocialClaudeJson, type SocialClaudeTier } from '../llm'
import { isPaused } from '../pause'
import { getSocialBoost, getSocialBudget, type SocialBudget, type SocialBudgetMode } from '../spend'
import { getThreadsAccessToken } from '../threadsToken'
import type { SocialPostDraft } from '../types'
import {
  REPLY_SYSTEM_PROMPT,
  buildReplyUserPrompt,
  deterministicVerdict,
  finalizeDecision,
  flagExcerpt,
  hasDistressSignal,
  isSafeMetaId,
  parseReplyDecision,
  validateReplyText,
  type MetaFailure,
  type ReplyPlatform,
} from './classify'
import {
  autoHideDailyLimit,
  autoHideMode,
  autoHideVerdict,
  scamRule,
  type AutoHideMode,
  type AutoHideRule,
} from './autoHide'
import { crisisAlertEnabled, sendCrisisAlert } from './crisisAlert'
import {
  addHiddenComment,
  bumpHideCounter,
  claimHide,
  releaseHide,
  setHideLockValue,
  type HiddenComment,
} from './hiddenStore'
import { getIgIdentity, listIgComments, postIgReply, setIgCommentHidden } from './igComments'
import {
  REPLY_CLAIM_TTL_SECONDS,
  REPLY_RUN_LOCK_KEY,
  REPLY_RUN_LOCK_TTL_SECONDS,
  REPLY_TEXT_TTL_SECONDS,
  addFlaggedComment,
  bumpCtaCounter,
  bumpReplyCounter,
  firstErrorToday,
  getReplyStats,
  listFlaggedComments,
  markOnce,
  readHandledState,
  releaseKeys,
  replyClaimKey,
  replyPostedTextKey,
  replyTextKey,
  replyUserKey,
  savePendingReplyText,
  setClaimValue,
} from './replyStore'
import {
  getThreadsIdentity,
  listThreadsChildReplies,
  listThreadsComments,
  postThreadsReply,
  setThreadsReplyHidden,
} from './threadsReplies'

// ── 설정 ────────────────────────────────────────────────────────────────────

const DEFAULT_REPLY_DAILY_LIMIT = 40
const MAX_REPLY_DAILY_LIMIT = 100
const LEAN_REPLY_DAILY_LIMIT = 10
/** 일 LLM 호출 상한 = 답글 상한 × 1.5 (스킵 판정도 호출이므로). */
const LLM_CALLS_PER_REPLY = 1.5
/** 최근 며칠의 초안을 볼지(ET 하루 단위) — 72시간 창을 덮는다. */
const RECENT_DAYS = 4
const POST_WINDOW_MS = 72 * 3600_000
/** 마감 전 여유 — 새 Claude 호출은 45초 전까지, 새 조회는 10초 전까지. */
const LLM_DEADLINE_MARGIN_MS = 45_000
const FETCH_DEADLINE_MARGIN_MS = 10_000
/** 한 플랫폼에서 일시 장애가 이만큼 쌓이면 이번 실행은 그 플랫폼을 접는다. */
const MAX_TRANSIENT_FAILURES = 3
const VISIBLE_HIDE_STATUSES = new Set(['NOT_HUSHED', 'UNHUSHED'])
/** 답글 중 CTA 비율 상한(두 플랫폼 합) — 플랫폼당 하루 ceil(상한 × 비율 / 2). */
const CTA_REPLY_SHARE = 0.25
const CTA_RE = /link in bio/i
/** 보내지 못한 위기 알림을 다시 보내는 기간 — 플래그된 지 이 시간 안의 위기 댓글만. */
const CRISIS_ALERT_RETRY_MS = 72 * 3600_000

/** 플랫폼당 하루 CTA 답글 상한. */
export function ctaDailyCap(limit: number): number {
  return Math.max(1, Math.ceil((Math.max(0, limit) * CTA_REPLY_SHARE) / 2))
}

/** SOCIAL_AUTO_REPLY === 'on' | 'true' | '1' — 기본 off(킬 스위치 = 비우기). */
export function autoReplyEnabled(): boolean {
  const v = (process.env.SOCIAL_AUTO_REPLY ?? '').trim().toLowerCase()
  return v === 'on' || v === 'true' || v === '1'
}

/**
 * 하루 답글 상한 — SOCIAL_REPLY_DAILY_LIMIT(기본 40, 0..100). lean ⇒ min(상한, 10), off ⇒ 0.
 */
export function replyDailyLimit(mode: SocialBudgetMode): number {
  if (mode === 'off') return 0
  let limit = DEFAULT_REPLY_DAILY_LIMIT
  const raw = (process.env.SOCIAL_REPLY_DAILY_LIMIT ?? '').trim()
  if (raw) {
    const n = Number(raw)
    if (Number.isFinite(n)) limit = Math.max(0, Math.min(MAX_REPLY_DAILY_LIMIT, Math.floor(n)))
  }
  return mode === 'lean' ? Math.min(limit, LEAN_REPLY_DAILY_LIMIT) : limit
}

function threadsConfigured(): boolean {
  return (
    (process.env.THREADS_USER_ID || '').trim() !== '' &&
    (process.env.THREADS_ACCESS_TOKEN || '').trim() !== ''
  )
}

function igConfigured(): boolean {
  return (
    (process.env.IG_USER_ID || '').trim() !== '' &&
    (process.env.IG_ACCESS_TOKEN || '').trim() !== ''
  )
}

// ── 리포트 ──────────────────────────────────────────────────────────────────

export type ReplyStopReason = 'permission' | 'rate_limit' | 'token' | 'error'

/** 실행 자체를 건너뛴 이유. */
export type ReplyRunSkip =
  | 'disabled'
  | 'paused'
  | 'not_configured'
  | 'budget_off'
  | 'limit_zero'
  | 'locked'
  | 'redis_unavailable'

export interface ReplyRunReport {
  dayKey: string
  mode: SocialBudgetMode
  scanned: number
  replied: number
  skipped: number
  flaggedSensitive: number
  /** 위기 댓글로 관리자에게 보낸 푸시 수(댓글당 1번, crisisAlert.ts). */
  crisisAlerts: number
  /** 사기·사칭 규칙으로 숨긴 댓글 수(autoHide.ts). */
  hidden: number
  /** 그림자 모드에서 규칙에 걸려 "숨겼을 댓글" 로만 기록한 수(Meta 호출 없음). */
  wouldHide: number
  llmCalls: number
  usd: number
  stoppedPlatforms: Array<{ platform: ReplyPlatform; reason: ReplyStopReason }>
  /** 게이트에서 실행을 건너뛰었으면 그 이유(없으면 실행됨). */
  skippedRun?: ReplyRunSkip
  /** 실행 도중 일시정지가 걸려 멈췄다(게시 직전 재확인). */
  pausedMidRun?: boolean
  /**
   * 답글 실행은 건너뛰었지만(skippedRun) 위기 전용 스캔은 돌았다 — 읽기 + 정규식 위기 플래그 +
   * 관리자 푸시만(답글·숨김·Claude 없음).
   */
  crisisOnly?: boolean
}

// ── 실행 상태 ───────────────────────────────────────────────────────────────

interface OurPost {
  platform: ReplyPlatform
  externalId: string
  publishedMs: number
  caption: string
  permalink?: string
}

interface PlatformCtx {
  platform: ReplyPlatform
  ready: boolean
  stopped: boolean
  token: string
  userId: string
  username?: string
  /** IG: 우리 계정으로 볼 id 들(env IG_USER_ID + /me user_id). */
  ownIds: Set<string>
  transientFailures: number
}

/** 플랫폼 무관 댓글 형태. repliedByUs 'check' = 플랫폼에 물어봐야 앎(Threads). */
interface NormalizedComment {
  id: string
  text: string
  author?: string
  own: boolean
  hidden: boolean
  repliedByUs: boolean | 'check'
}

interface RunState {
  report: ReplyRunReport
  dayKey: string
  nowIso: string
  deadlineMs: number
  mode: SocialBudgetMode
  limit: number
  perRunCap: number
  repliedToday: number
  llmToday: number
  repliedThisRun: number
  /** 상한·예산·마감으로 이번 실행의 Claude 호출이 끝났는가(스캔·플래그는 계속). */
  llmStopped: boolean
  usersThisRun: Set<string>
  /** 게시 직전 재확인에서 일시정지가 보였다 — 이번 실행을 끝낸다. */
  paused: boolean
  /** 자동 숨김 — off · shadow(기록만) · on · 하루 상한 · 이번 실행에서 상한에 닿았는가. */
  hideMode: AutoHideMode
  hideLimit: number
  hideCapReached: boolean
  /** 숨겼지만 어드민 목록 쓰기가 실패한 항목 — 실행 끝에 한 번 더 쓴다(댓글당 기록은 이미 있음). */
  unlistedHidden: HiddenComment[]
  /** 위기 전용 스캔(3c) — 정규식 위기 플래그만, 공개 행동·Claude 없음. */
  crisisOnly: boolean
  /** 'boost' ⇒ social.reply.boost (medium effort) — 지출 조절기가 부스트일 때만. */
  tier: SocialClaudeTier
}

function sameUser(a: string | undefined, b: string | undefined): boolean {
  return Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase())
}

function emptyReport(dayKey: string): ReplyRunReport {
  return {
    dayKey,
    mode: 'off',
    scanned: 0,
    replied: 0,
    skipped: 0,
    flaggedSensitive: 0,
    crisisAlerts: 0,
    hidden: 0,
    wouldHide: 0,
    llmCalls: 0,
    usd: 0,
    stoppedPlatforms: [],
  }
}

// ── 1) 우리 글 ──────────────────────────────────────────────────────────────

function publishedTime(publishedAt: string | undefined, date: string): number | null {
  const t = publishedAt ? Date.parse(publishedAt) : NaN
  if (Number.isFinite(t)) return t
  const fallback = Date.parse(`${date}T12:00:00Z`)
  return Number.isFinite(fallback) ? fallback : null
}

async function collectRecentPosts(
  now: Date,
  platforms: ReadonlySet<ReplyPlatform>
): Promise<OurPost[]> {
  const nowMs = now.getTime()
  const seen = new Set<string>()
  const posts: OurPost[] = []
  for (const date of recentSocialDayKeys(RECENT_DAYS, now)) {
    let drafts: SocialPostDraft[] = []
    try {
      drafts = await getDrafts(date)
    } catch {
      logger.warn('[social/replies] drafts read failed', { date })
      continue
    }
    for (const d of drafts) {
      for (const v of d.variants ?? []) {
        if (v.platform !== 'threads' && v.platform !== 'instagram') continue
        if (!platforms.has(v.platform) || !isSafeMetaId(v.externalId)) continue
        const key = `${v.platform}:${v.externalId}`
        if (seen.has(key)) continue
        const publishedMs = publishedTime(v.publishedAt, d.date || date)
        if (publishedMs === null) continue
        if (nowMs - publishedMs > POST_WINDOW_MS || publishedMs - nowMs > 3600_000) continue
        seen.add(key)
        posts.push({
          platform: v.platform,
          externalId: v.externalId,
          publishedMs,
          caption: v.caption ?? '',
          ...(v.publishedUrl ? { permalink: v.publishedUrl } : {}),
        })
      }
    }
  }
  return posts.sort((a, b) => b.publishedMs - a.publishedMs)
}

// ── 2) 플랫폼 준비·실패 처리 ─────────────────────────────────────────────────

async function stopPlatform(
  s: RunState,
  ctx: PlatformCtx,
  reason: ReplyStopReason,
  detail: string
): Promise<void> {
  if (ctx.stopped) return
  ctx.stopped = true
  s.report.stoppedPlatforms.push({ platform: ctx.platform, reason })
  if (await firstErrorToday(ctx.platform, s.dayKey, reason)) {
    const fields = { platform: ctx.platform, reason, detail }
    // 위기 전용 스캔(답글이 꺼진 상태)에서는 재인증 전 권한 에러가 정상일 수 있다 — 경고로만.
    if ((reason === 'permission' || reason === 'token') && !s.crisisOnly) {
      logger.error('[social/replies] platform stopped — check app permissions / token', fields)
    } else {
      logger.warn('[social/replies] platform stopped for this run', fields)
    }
  }
}

/** Meta 실패 처리 — 권한/토큰/레이트리밋 ⇒ 플랫폼 중단, 일시 장애 누적 ⇒ 중단, 영구 ⇒ 항목만. */
async function onMetaFailure(s: RunState, ctx: PlatformCtx, f: MetaFailure): Promise<void> {
  if (f.kind === 'permission' || f.kind === 'token' || f.kind === 'rate_limit') {
    await stopPlatform(s, ctx, f.kind, f.detail)
    return
  }
  if (f.kind === 'transient') {
    ctx.transientFailures++
    if (ctx.transientFailures >= MAX_TRANSIENT_FAILURES)
      await stopPlatform(s, ctx, 'error', f.detail)
  }
}

/** 토큰 + 우리 계정 식별(실행당 1회). 실패하면 그 플랫폼은 이번 실행에서 답글하지 않는다. */
async function ensureReady(s: RunState, ctx: PlatformCtx): Promise<boolean> {
  if (ctx.stopped) return false
  if (ctx.ready) return true
  const token =
    ctx.platform === 'threads' ? await getThreadsAccessToken() : await getIgAccessToken()
  if (!token) {
    await stopPlatform(s, ctx, 'token', 'no_token')
    return false
  }
  ctx.token = token
  if (ctx.platform === 'threads') {
    const me = await getThreadsIdentity(token)
    if (!me.ok) {
      await onMetaFailure(s, ctx, me)
      await stopPlatform(s, ctx, 'error', `identity ${me.detail}`)
      return false
    }
    ctx.username = me.data.username
  } else {
    const me = await getIgIdentity(token)
    if (!me.ok) {
      await onMetaFailure(s, ctx, me)
      await stopPlatform(s, ctx, 'error', `identity ${me.detail}`)
      return false
    }
    ctx.username = me.data.username
    if (me.data.userId) ctx.ownIds.add(me.data.userId)
  }
  ctx.ready = true
  return true
}

async function fetchComments(
  ctx: PlatformCtx,
  post: OurPost
): Promise<{ ok: true; data: NormalizedComment[] } | MetaFailure> {
  if (ctx.platform === 'threads') {
    const r = await listThreadsComments(post.externalId, ctx.token)
    if (!r.ok) return r
    return {
      ok: true,
      data: r.data.map((c) => ({
        id: c.id,
        text: c.text,
        author: c.username,
        own: c.ownedByMe === true || sameUser(c.username, ctx.username),
        hidden: Boolean(c.hideStatus && !VISIBLE_HIDE_STATUSES.has(c.hideStatus.toUpperCase())),
        // has_replies 가 확실히 false 일 때만 플랫폼 확인을 생략한다(필드가 없으면 확인).
        repliedByUs: c.hasReplies === false ? false : 'check',
      })),
    }
  }
  const r = await listIgComments(post.externalId, ctx.token)
  if (!r.ok) return r
  const isOurs = (fromId?: string, username?: string) =>
    Boolean(fromId && ctx.ownIds.has(fromId)) || sameUser(username, ctx.username)
  return {
    ok: true,
    data: r.data.map((c) => ({
      id: c.id,
      text: c.text,
      author: c.username ?? (c.fromId ? `id:${c.fromId}` : undefined),
      own: isOurs(c.fromId, c.username),
      hidden: c.hidden,
      repliedByUs: c.replies.some((x) => isOurs(x.fromId, x.username)),
    })),
  }
}

/** 우리가 플랫폼에 이미 답글을 달았는가(클레임이 사라졌어도 중복 답글 방지). null = 알 수 없음. */
async function repliedOnPlatform(
  s: RunState,
  ctx: PlatformCtx,
  c: NormalizedComment
): Promise<boolean | null> {
  if (c.repliedByUs !== 'check') return c.repliedByUs
  const r = await listThreadsChildReplies(c.id, ctx.token)
  if (!r.ok) {
    await onMetaFailure(s, ctx, r)
    return null
  }
  return r.data.some((x) => x.ownedByMe === true || sameUser(x.username, ctx.username))
}

// ── 3~6) 댓글 처리 ──────────────────────────────────────────────────────────

async function markSkipped(s: RunState, claimKey: string, reason: string): Promise<void> {
  const marked = await markOnce(claimKey, `skipped:${reason}`, REPLY_CLAIM_TTL_SECONDS)
  if (marked === false) return
  s.report.skipped++
  if (marked) await bumpReplyCounter('skipped', s.dayKey)
}

async function markFlagged(
  s: RunState,
  ctx: PlatformCtx,
  post: OurPost,
  c: NormalizedComment,
  claimKey: string,
  category: string
): Promise<void> {
  const marked = await markOnce(claimKey, `flagged:${category}`, REPLY_CLAIM_TTL_SECONDS)
  if (marked === false) return
  s.report.flaggedSensitive++
  if (marked) await bumpReplyCounter('flagged', s.dayKey)
  await addFlaggedComment({
    platform: ctx.platform,
    commentId: c.id,
    postExternalId: post.externalId,
    ...(post.permalink ? { permalink: post.permalink } : {}),
    category,
    excerpt: flagExcerpt(c.text),
    at: s.nowIso,
  })
  logger.warn('[social/replies] comment flagged for review', {
    platform: ctx.platform,
    commentId: c.id,
    category,
  })
  // 위기(자해·자살 신호) — 관리자 기기로 즉시 푸시(원문 없이, 댓글당 1번). 답글은 여전히 없음.
  if (category === 'crisis') {
    const alert = await sendCrisisAlert({
      platform: ctx.platform,
      commentId: c.id,
      dayKey: s.dayKey,
    })
    if (alert === 'sent') s.report.crisisAlerts++
  }
}

/** 상한 확인 — 넘으면 이번 실행의 Claude 호출을 끝낸다. */
function llmAllowed(s: RunState): boolean {
  if (s.llmStopped) return false
  if (
    s.repliedToday >= s.limit ||
    s.repliedThisRun >= s.perRunCap ||
    s.llmToday >= s.limit * LLM_CALLS_PER_REPLY ||
    Date.now() >= s.deadlineMs - LLM_DEADLINE_MARGIN_MS
  ) {
    s.llmStopped = true
    return false
  }
  return true
}

const MODE_STRICTNESS: Record<SocialBudgetMode, number> = { full: 0, lean: 1, off: 2 }

/** 호출 결과의 예산 모드 반영 — 더 엄격한 쪽으로만 움직이고, 상한은 조이기만 한다. */
function applyMode(s: RunState, mode: SocialBudgetMode): void {
  if (MODE_STRICTNESS[mode] === undefined || MODE_STRICTNESS[mode] <= MODE_STRICTNESS[s.mode]) {
    return
  }
  s.mode = mode
  s.report.mode = mode
  s.limit = Math.min(s.limit, replyDailyLimit(mode))
  s.perRunCap = Math.min(s.perRunCap, Math.ceil(s.limit / 2))
  if (s.limit <= 0) s.llmStopped = true
}

async function postWithClaim(
  s: RunState,
  ctx: PlatformCtx,
  c: NormalizedComment,
  claimKey: string,
  userKey: string,
  text: string,
  category: string
): Promise<void> {
  // CTA 상한 — 클레임 전(넘으면 이 댓글은 스킵). 카운터는 시도 기준이라 과대계상만 한다.
  if (CTA_RE.test(text)) {
    const n = await bumpCtaCounter(ctx.platform, s.dayKey)
    if (n === null) return // 확인 불가 — 다음 실행
    if (n > ctaDailyCap(s.limit)) {
      await markSkipped(s, claimKey, 'cta_cap')
      return
    }
  }

  // 게시 전 클레임 — 확인되지 않으면(null) 게시하지 않는다(fail closed).
  const claim = await markOnce(claimKey, 'pending', REPLY_CLAIM_TTL_SECONDS)
  if (claim !== true) {
    if (claim === null)
      logger.warn('[social/replies] claim unconfirmed — not posting', {
        platform: ctx.platform,
        commentId: c.id,
      })
    return
  }
  const user = await markOnce(userKey, c.id, REPLY_CLAIM_TTL_SECONDS)
  if (user === false) {
    await setClaimValue(claimKey, 'skipped:user_dup')
    s.report.skipped++
    await bumpReplyCounter('skipped', s.dayKey)
    return
  }
  if (user === null) {
    await releaseKeys(claimKey)
    return
  }
  s.usersThisRun.add(userKey)

  // 같은 문구는 플랫폼당 하루 한 번.
  const postedKey = replyPostedTextKey(ctx.platform, s.dayKey, text)
  const fresh = await markOnce(postedKey, c.id, REPLY_TEXT_TTL_SECONDS)
  if (fresh !== true) {
    if (fresh === false) {
      await setClaimValue(claimKey, 'skipped:dup_text')
      await releaseKeys(userKey)
      s.report.skipped++
      await bumpReplyCounter('skipped', s.dayKey)
    } else {
      await releaseKeys(claimKey, userKey)
    }
    s.usersThisRun.delete(userKey)
    return
  }

  // 일시정지 재확인 — Meta 게시 직전. 멈췄으면(읽지 못해도) 클레임을 풀어 재개 후 다시 시도하게
  // 하고, 값을 치른 검증된 문구는 보관한다(재시도 때 Claude 재호출 없음). 이번 실행은 끝낸다.
  const pause = await isPaused('replies', new Date(s.nowIso))
  if (pause.paused) {
    await releaseKeys(claimKey, userKey, postedKey)
    s.usersThisRun.delete(userKey)
    await savePendingReplyText(replyTextKey(ctx.platform, c.id), { text, category })
    s.paused = true
    s.llmStopped = true
    s.report.pausedMidRun = true
    logger.info('[social/replies] paused mid-run — reply not posted', {
      platform: ctx.platform,
      commentId: c.id,
      by: pause.by,
    })
    return
  }

  const res =
    ctx.platform === 'threads'
      ? await postThreadsReply({ userId: ctx.userId, token: ctx.token, replyToId: c.id, text })
      : await postIgReply({ commentId: c.id, token: ctx.token, text })

  if (res.ok) {
    await setClaimValue(claimKey, `done:${res.data.id}`)
    s.repliedToday++
    s.repliedThisRun++
    s.report.replied++
    await bumpReplyCounter('count', s.dayKey)
    logger.info('[social/replies] replied', {
      platform: ctx.platform,
      commentId: c.id,
      replyId: res.data.id,
      category,
    })
    return
  }
  if (res.kind === 'permanent') {
    // 이 댓글에는 다시 시도하지 않는다. 작성자 키는 풀어 같은 사람의 다른 댓글은 기회를 남긴다.
    await setClaimValue(claimKey, 'failed')
    await releaseKeys(userKey, postedKey)
    s.usersThisRun.delete(userKey)
    s.report.skipped++
    await bumpReplyCounter('skipped', s.dayKey)
    logger.warn('[social/replies] reply failed', {
      platform: ctx.platform,
      commentId: c.id,
      detail: res.detail,
    })
    return
  }
  // 일시 장애·레이트리밋·권한·토큰 — 두 키를 풀어 다음 실행이 다시 시도한다. 이미 값을 치른
  // 검증된 문구는 잠시 보관해 재시도 때 Claude 를 다시 부르지 않는다.
  await releaseKeys(claimKey, userKey, postedKey)
  s.usersThisRun.delete(userKey)
  await savePendingReplyText(replyTextKey(ctx.platform, c.id), { text, category })
  await onMetaFailure(s, ctx, res)
}

type HideOutcome = 'hidden' | 'would_hide' | 'retry' | 'not_hidden'

/** 숨긴(그림자 모드면 숨겼을) 댓글을 어드민 목록에 남긴다. 목록 쓰기가 실패하면 실행 끝에 다시. */
async function recordHidden(s: RunState, entry: HiddenComment): Promise<void> {
  if (!(await addHiddenComment(entry))) s.unlistedHidden.push(entry)
}

/** 실행 끝 — 목록 쓰기가 실패했던 숨김 기록을 한 번 더 쓴다. 그래도 안 되면 에러 로그(id 만). */
async function flushUnlistedHidden(s: RunState): Promise<void> {
  for (const entry of s.unlistedHidden.splice(0)) {
    if (await addHiddenComment(entry)) continue
    logger.error(
      '[social/replies] hidden comment not listed for the admin — unhide by id still works',
      {
        platform: entry.platform,
        commentId: entry.commentId,
        shadow: entry.shadow === true,
      }
    )
  }
}

/**
 * 사기·사칭 댓글 숨김 1건. 'hidden' = 숨김(클레임 skipped:hidden), 'would_hide' = 그림자 모드 —
 * 숨기지 않고 기록만(클레임 skipped:would_hide), 'retry' = 이번엔 못 함 — 표시 없이 남겨 다음
 * 실행이 다시 본다(LLM 호출 없음), 'not_hidden' = 이 댓글은 숨기지 않기로 끝남(이미 시도했거나
 * 어드민이 해제, 영구 실패) — 답글 없이 스팸 스킵.
 */
async function tryAutoHide(
  s: RunState,
  ctx: PlatformCtx,
  post: OurPost,
  c: NormalizedComment,
  rule: AutoHideRule
): Promise<HideOutcome> {
  if (s.hideCapReached) return 'retry'
  const entry: HiddenComment = {
    platform: ctx.platform,
    commentId: c.id,
    postExternalId: post.externalId,
    ...(post.permalink ? { permalink: post.permalink } : {}),
    rule,
    excerpt: flagExcerpt(c.text),
    at: s.nowIso,
  }
  if (s.hideMode === 'shadow') {
    // 그림자 모드 — Meta 호출 없음. 댓글당 한 번만 기록(락 'shadow'), 하루 상한도 같이 센다.
    const lock = await claimHide(ctx.platform, c.id)
    if (lock === null) return 'retry'
    if (lock === false) return 'not_hidden'
    const n = await bumpHideCounter(s.dayKey)
    if (n === null || n > s.hideLimit) {
      await releaseHide(ctx.platform, c.id)
      if (n !== null) s.hideCapReached = true
      return 'retry'
    }
    await setHideLockValue(ctx.platform, c.id, 'shadow')
    s.report.wouldHide++
    await recordHidden(s, { ...entry, shadow: true })
    logger.info('[social/replies] comment would be hidden (shadow mode)', {
      platform: ctx.platform,
      commentId: c.id,
      rule,
    })
    return 'would_hide'
  }
  // 일시정지 재확인 — Meta 호출 전. 멈췄으면 아무것도 잡지 않고 이번 실행을 끝낸다.
  const pause = await isPaused('replies', new Date(s.nowIso))
  if (pause.paused) {
    s.paused = true
    s.llmStopped = true
    s.report.pausedMidRun = true
    return 'retry'
  }
  const lock = await claimHide(ctx.platform, c.id)
  if (lock === null) return 'retry' // 락을 확인하지 못하면 숨기지 않는다
  if (lock === false) return 'not_hidden' // 이미 시도함 또는 어드민이 해제 — 다시 숨기지 않는다
  const n = await bumpHideCounter(s.dayKey)
  if (n === null || n > s.hideLimit) {
    await releaseHide(ctx.platform, c.id)
    if (n !== null) {
      s.hideCapReached = true
      logger.warn('[social/replies] auto-hide daily cap reached', {
        dayKey: s.dayKey,
        limit: s.hideLimit,
      })
    }
    return 'retry'
  }
  const res =
    ctx.platform === 'threads'
      ? await setThreadsReplyHidden({ replyId: c.id, token: ctx.token, hide: true })
      : await setIgCommentHidden({ commentId: c.id, token: ctx.token, hide: true })
  if (res.ok) {
    await setHideLockValue(ctx.platform, c.id, 'hidden')
    s.report.hidden++
    await recordHidden(s, entry)
    logger.info('[social/replies] comment auto-hidden', {
      platform: ctx.platform,
      commentId: c.id,
      rule,
    })
    return 'hidden'
  }
  if (res.kind === 'permanent') {
    await setHideLockValue(ctx.platform, c.id, 'failed')
    logger.warn('[social/replies] auto-hide failed', {
      platform: ctx.platform,
      commentId: c.id,
      detail: res.detail,
    })
    return 'not_hidden'
  }
  // 권한·토큰·레이트리밋·일시 장애 — 락을 풀어 다음 실행이 다시 시도. 권한류는 플랫폼 중단.
  await releaseHide(ctx.platform, c.id)
  await onMetaFailure(s, ctx, res)
  return 'retry'
}

type ClaudeOutcome =
  /** 호출하지 않았다(예산 가드·마감) — 이번 실행의 Claude 호출은 끝. */
  | { kind: 'not_called' }
  /** 일시 오류 — 같은 댓글로 다음 실행에서 다시. */
  | { kind: 'error' }
  /** 모델이 분류하지 못했다(refusal · invalid_json · truncated) — 다시 부르지 않고 검토로. */
  | { kind: 'unclassified' }
  | { kind: 'ok'; verdict: ReturnType<typeof finalizeDecision> }

/** 댓글 1건 Claude 분류(kind 'reply', 예산 가드 통과 시에만) + 상한·모드 반영. */
async function classifyWithClaude(
  s: RunState,
  ctx: PlatformCtx,
  post: OurPost,
  c: NormalizedComment
): Promise<ClaudeOutcome> {
  const r = await callSocialClaudeJson(
    {
      kind: 'reply',
      systemPrompt: REPLY_SYSTEM_PROMPT,
      userPrompt: buildReplyUserPrompt({
        platform: ctx.platform,
        postCaption: post.caption,
        commentText: c.text,
      }),
      label: 'social-reply',
      deadlineMs: s.deadlineMs,
      ...(s.tier === 'boost' ? { tier: 'boost' as const } : {}),
    },
    parseReplyDecision
  )
  s.report.usd += r.usd
  if (!r.ok && r.reason === 'error' && r.detail === 'deadline') {
    // 마감이 가까워 호출하지 않았다.
    s.llmStopped = true
    return { kind: 'not_called' }
  }
  if (!r.ok && (r.reason === 'disabled' || r.reason === 'budget' || r.reason === 'unavailable')) {
    // 예산 가드가 막았다 — Claude 요청 없음. 이번 실행의 호출을 끝낸다.
    s.llmStopped = true
    applyMode(s, r.mode)
    logger.info('[social/replies] LLM stopped by budget guard', { reason: r.reason, mode: r.mode })
    return { kind: 'not_called' }
  }
  s.llmToday++
  s.report.llmCalls++
  await bumpReplyCounter('llm', s.dayKey)
  applyMode(s, r.mode)
  if (!r.ok) return r.reason === 'error' ? { kind: 'error' } : { kind: 'unclassified' }
  return { kind: 'ok', verdict: finalizeDecision(r.data) }
}

/**
 * 고통·학대 신호 + 스팸·사기·링크 표지가 섞인 댓글(3b). 숨기지도 답하지도 않는다 — 모델이
 * 위기·민감으로 보면 플래그(위기면 관리자 푸시), 아니면 스킵. 모델을 부를 수 없거나 분류하지
 * 못하면 어드민 검토('review') — 정규식이 놓친 위기 글이 조용히 버려지지 않게.
 */
async function handleMixed(
  s: RunState,
  ctx: PlatformCtx,
  post: OurPost,
  c: NormalizedComment,
  claimKey: string,
  skipReason: string
): Promise<void> {
  if (!llmAllowed(s)) {
    await markFlagged(s, ctx, post, c, claimKey, 'review')
    return
  }
  const out = await classifyWithClaude(s, ctx, post, c)
  if (out.kind !== 'ok') {
    await markFlagged(s, ctx, post, c, claimKey, 'review')
    return
  }
  logger.info('[social/replies] decision', {
    platform: ctx.platform,
    commentId: c.id,
    action: out.verdict.action,
    category: out.verdict.category,
    mixed: true,
  })
  if (out.verdict.action === 'flag') {
    await markFlagged(s, ctx, post, c, claimKey, out.verdict.category)
    return
  }
  await markSkipped(s, claimKey, skipReason)
}

async function handleComment(
  s: RunState,
  ctx: PlatformCtx,
  post: OurPost,
  c: NormalizedComment
): Promise<void> {
  if (c.own || c.hidden) return
  const claimKey = replyClaimKey(ctx.platform, c.id)

  // 위기(정규식) — 가장 먼저: 작성자 없음·같은 작성자·숨김 판단보다 앞. 이미 처리한 댓글은
  // markOnce(SET NX) 가 거른다.
  const det = deterministicVerdict(c.text)
  if (det?.kind === 'flag') {
    await markFlagged(s, ctx, post, c, claimKey, det.category)
    return
  }
  if (!c.author) {
    await markSkipped(s, claimKey, 'no_author')
    return
  }
  const userKey = replyUserKey(ctx.platform, post.externalId, c.author)

  const handled = await readHandledState(claimKey, userKey, replyTextKey(ctx.platform, c.id))
  if (!handled) return // 상태를 알 수 없음 — 다음 실행에서
  if (handled.claimed) return

  const ownHandles = ctx.username ? [ctx.username] : []
  // 고통·학대 신호(넓게)가 있으면 절대 숨기지 않는다 — autoHideVerdict 도 같은 이유로 null.
  const distress = hasDistressSignal(c.text)
  // 사기·사칭 숨김(그림자 모드면 기록만) — 위기·고통 댓글·우리 계정 핸들은 autoHideVerdict 가 뺀다. LLM 전.
  const hideRule =
    s.hideMode !== 'off' && !distress ? autoHideVerdict(c.text, ownHandles)?.rule : undefined
  if (hideRule) {
    const outcome = await tryAutoHide(s, ctx, post, c, hideRule)
    if (outcome === 'hidden') await markSkipped(s, claimKey, 'hidden')
    else if (outcome === 'would_hide') await markSkipped(s, claimKey, 'would_hide')
    else if (outcome === 'not_hidden') await markSkipped(s, claimKey, 'spam')
    return
  }
  // 고통 신호 + 스팸·사기·링크 표지 — 스킵·숨김 대신 모델 분류 또는 검토 플래그(3b).
  const scam = scamRule(c.text, ownHandles)
  if (distress && (det?.kind === 'skip' || scam !== null)) {
    await handleMixed(s, ctx, post, c, claimKey, det?.kind === 'skip' ? det.reason : 'spam')
    return
  }
  if (handled.userReplied || s.usersThisRun.has(userKey)) {
    await markSkipped(s, claimKey, 'user_dup')
    return
  }
  if (det?.kind === 'skip') {
    await markSkipped(s, claimKey, det.reason)
    return
  }

  if (!llmAllowed(s)) return // 상한·마감 — 표시하지 않고 남겨 둔다(다음 실행/내일)
  const replied = await repliedOnPlatform(s, ctx, c)
  if (replied === null) return
  if (replied) {
    await markSkipped(s, claimKey, 'already_replied')
    return
  }

  // 지난 실행이 게시만 못 한 문구 — 다시 검증하고 Claude 호출 없이 재사용.
  if (handled.pendingText) {
    const again = validateReplyText(handled.pendingText.text)
    if (again.ok) {
      await postWithClaim(s, ctx, c, claimKey, userKey, again.text, handled.pendingText.category)
      return
    }
  }

  const out = await classifyWithClaude(s, ctx, post, c)
  // not_called(마감·예산) ⇒ 표시하지 않고 다음 실행에. error(일시) ⇒ 다음 실행 재시도.
  if (out.kind === 'not_called' || out.kind === 'error') return
  if (out.kind === 'unclassified') {
    // 같은 댓글로 다시 부르지 않고 사람이 보게 플래그 — 모델이 분류를 못 한 댓글엔 위기 글이
    // 섞일 수 있다.
    await markFlagged(s, ctx, post, c, claimKey, 'review')
    return
  }
  const verdict = out.verdict
  logger.info('[social/replies] decision', {
    platform: ctx.platform,
    commentId: c.id,
    action: verdict.action,
    category: verdict.category,
  })
  if (verdict.action === 'flag') {
    await markFlagged(s, ctx, post, c, claimKey, verdict.category)
    return
  }
  if (verdict.action === 'skip') {
    await markSkipped(s, claimKey, verdict.reason)
    return
  }
  await postWithClaim(s, ctx, c, claimKey, userKey, verdict.text, verdict.category)
}

/** 위기 전용 스캔(3c) — 정규식 위기 댓글만 플래그(+ 푸시). 다른 댓글은 손대지 않는다(클레임 없음). */
async function handleCrisisOnly(
  s: RunState,
  ctx: PlatformCtx,
  post: OurPost,
  c: NormalizedComment
): Promise<void> {
  if (c.own || c.hidden) return
  const det = deterministicVerdict(c.text)
  if (det?.kind !== 'flag') return
  await markFlagged(s, ctx, post, c, replyClaimKey(ctx.platform, c.id), det.category)
}

/**
 * 보내지 못한 위기 알림 재시도 — 최근 72시간 안에 플래그된 위기 댓글마다 sendCrisisAlert.
 * 이미 보낸 댓글은 알림 락(SET NX)이 'duplicate' 로 거르고, 보내지 못한 것(구독 없음·VAPID 없음·
 * 푸시 실패)은 락이 풀려 있어 다시 보낸다. 하루 상한·킬 스위치는 sendCrisisAlert 가 지킨다.
 */
async function retryCrisisAlerts(s: RunState, nowMs: number): Promise<void> {
  if (!crisisAlertEnabled()) return
  let flagged: Awaited<ReturnType<typeof listFlaggedComments>> = []
  try {
    flagged = await listFlaggedComments()
  } catch {
    return
  }
  for (const f of flagged) {
    if (f.category !== 'crisis') continue
    const at = Date.parse(f.at)
    if (!Number.isFinite(at) || nowMs - at > CRISIS_ALERT_RETRY_MS) continue
    const outcome = await sendCrisisAlert({
      platform: f.platform,
      commentId: f.commentId,
      dayKey: s.dayKey,
    })
    if (outcome === 'sent') s.report.crisisAlerts++
  }
}

// ── 실행 ────────────────────────────────────────────────────────────────────

async function execute(s: RunState, now: Date, contexts: PlatformCtx[]): Promise<void> {
  await retryCrisisAlerts(s, now.getTime())
  const stats = await getReplyStats(s.dayKey)
  s.repliedToday = stats.replied
  s.llmToday = stats.llmCalls
  const byPlatform = new Map(contexts.map((c) => [c.platform, c]))
  const posts = await collectRecentPosts(now, new Set(byPlatform.keys()))

  for (const post of posts) {
    if (s.paused) break
    if (Date.now() >= s.deadlineMs - FETCH_DEADLINE_MARGIN_MS) break
    if (contexts.every((c) => c.stopped)) break
    const ctx = byPlatform.get(post.platform)
    if (!ctx || !(await ensureReady(s, ctx))) continue
    const list = await fetchComments(ctx, post)
    if (!list.ok) {
      await onMetaFailure(s, ctx, list)
      continue
    }
    for (const c of list.data) {
      if (s.paused) break
      if (ctx.stopped || Date.now() >= s.deadlineMs - FETCH_DEADLINE_MARGIN_MS) break
      s.report.scanned++
      if (s.crisisOnly) await handleCrisisOnly(s, ctx, post, c)
      else await handleComment(s, ctx, post, c)
    }
  }
  await flushUnlistedHidden(s)
}

function configuredContexts(): PlatformCtx[] {
  const contexts: PlatformCtx[] = []
  const mk = (platform: ReplyPlatform, userId: string, ownIds: string[]): PlatformCtx => ({
    platform,
    ready: false,
    stopped: false,
    token: '',
    userId,
    ownIds: new Set(ownIds.filter(Boolean)),
    transientFailures: 0,
  })
  if (threadsConfigured())
    contexts.push(mk('threads', (process.env.THREADS_USER_ID || '').trim(), []))
  if (igConfigured()) {
    const igUserId = (process.env.IG_USER_ID || '').trim()
    contexts.push(mk('instagram', igUserId, [igUserId]))
  }
  return contexts
}

function newRunState(
  report: ReplyRunReport,
  now: Date,
  deadlineMs: number,
  mode: SocialBudgetMode,
  limit: number,
  crisisOnly: boolean
): RunState {
  const hideLimit = autoHideDailyLimit()
  return {
    report,
    dayKey: report.dayKey,
    nowIso: now.toISOString(),
    deadlineMs,
    mode,
    limit,
    perRunCap: Math.ceil(limit / 2),
    repliedToday: 0,
    llmToday: 0,
    repliedThisRun: 0,
    // 위기 전용 스캔은 Claude 를 부르지 않는다.
    llmStopped: crisisOnly,
    usersThisRun: new Set(),
    paused: false,
    hideMode: crisisOnly || hideLimit <= 0 ? 'off' : autoHideMode(),
    hideLimit,
    hideCapReached: false,
    unlistedHidden: [],
    crisisOnly,
    tier: 'standard',
  }
}

/**
 * 답글 분류 tier — full 모드에서 지출 조절기가 부스트이고 답글 kind 가 월 상한 페이스 안('ok')이면
 * 'boost'(medium effort: 위기·안전 분류와 목소리가 더 낫다), 아니면 'standard'(low). 조절기를
 * 읽지 못하면 standard.
 */
async function replyTier(now: Date, budget: SocialBudget): Promise<SocialClaudeTier> {
  if (budget.mode !== 'full') return 'standard'
  try {
    const g = await getSocialBoost(now, budget)
    return g.boost && g.kindHeadroom?.reply === 'ok' ? 'boost' : 'standard'
  } catch {
    return 'standard'
  }
}

/**
 * 위기 전용 스캔(3c) — 답글 실행이 게이트에서 막혔을 때. 읽기 + 정규식 위기 플래그 + 관리자
 * 푸시만(답글·숨김·Claude 없음). SOCIAL_CRISIS_ALERT=off · 플랫폼 미설정 · 실행 락을 잡지 못하면
 * (다른 실행 중 · Redis 불가) 건너뛴다. 반환 보고서의 skippedRun 은 원래 이유 그대로.
 */
async function runCrisisOnly(
  report: ReplyRunReport,
  now: Date,
  deadlineMs: number,
  contexts: PlatformCtx[],
  reason: ReplyRunSkip
): Promise<ReplyRunReport> {
  const skipped: ReplyRunReport = { ...report, skippedRun: reason }
  if (contexts.length === 0 || !crisisAlertEnabled()) return skipped
  const lock = await cacheSetNx(REPLY_RUN_LOCK_KEY, String(Date.now()), REPLY_RUN_LOCK_TTL_SECONDS)
  if (lock !== true) return skipped
  const s = newRunState(report, now, deadlineMs, report.mode, 0, true)
  try {
    await execute(s, now, contexts)
  } catch (error) {
    logger.error('[social/replies] crisis-only scan failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
  } finally {
    await cacheDel(REPLY_RUN_LOCK_KEY)
  }
  logger.info('[social/replies] crisis-only scan done', {
    reason,
    dayKey: report.dayKey,
    scanned: report.scanned,
    flagged: report.flaggedSensitive,
    crisisAlerts: report.crisisAlerts,
    stopped: report.stoppedPlatforms,
  })
  return { ...report, skippedRun: reason, crisisOnly: true }
}

/**
 * 댓글 자동 답글 1회 실행(크론). 게이트에서 막히면 skippedRun 과 함께 돌아온다 — 그때도 위기
 * 전용 스캔(3c)은 돈다(crisisOnly: true).
 */
export async function runReplies(opts: {
  deadlineMs: number
  now?: Date
}): Promise<ReplyRunReport> {
  const now = opts.now ?? new Date()
  const dayKey = socialDayKey(now)
  const report = emptyReport(dayKey)
  const contexts = configuredContexts()

  if (!autoReplyEnabled()) {
    return runCrisisOnly(report, now, opts.deadlineMs, contexts, 'disabled')
  }
  // 일시정지 — 예산·LLM 보다 먼저. 읽지 못하면 멈춘 것으로 본다(공개·되돌릴 수 없는 일).
  const pause = await isPaused('replies', now)
  if (pause.paused) {
    logger.info('[social/replies] paused — run skipped', { by: pause.by, until: pause.until })
    return runCrisisOnly(report, now, opts.deadlineMs, contexts, 'paused')
  }
  if (contexts.length === 0) return { ...report, skippedRun: 'not_configured' }

  const budget = await getSocialBudget(now)
  report.mode = budget.mode
  if (budget.mode === 'off') {
    return runCrisisOnly(report, now, opts.deadlineMs, contexts, 'budget_off')
  }
  const limit = replyDailyLimit(budget.mode)
  if (limit <= 0) return runCrisisOnly(report, now, opts.deadlineMs, contexts, 'limit_zero')

  const lock = await cacheSetNx(REPLY_RUN_LOCK_KEY, String(Date.now()), REPLY_RUN_LOCK_TTL_SECONDS)
  if (lock === false) return { ...report, skippedRun: 'locked' }
  if (lock === null) {
    logger.warn('[social/replies] Redis unavailable — replies need a confirmed claim, run skipped')
    return { ...report, skippedRun: 'redis_unavailable' }
  }

  const s = newRunState(report, now, opts.deadlineMs, budget.mode, limit, false)
  s.tier = await replyTier(now, budget)
  try {
    await execute(s, now, contexts)
  } catch (error) {
    logger.error('[social/replies] run failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
  } finally {
    await cacheDel(REPLY_RUN_LOCK_KEY)
  }
  report.usd = Number(report.usd.toFixed(6))
  logger.info('[social/replies] run done', {
    dayKey,
    mode: report.mode,
    ...(s.tier === 'boost' ? { tier: 'boost' } : {}),
    scanned: report.scanned,
    replied: report.replied,
    skipped: report.skipped,
    flagged: report.flaggedSensitive,
    crisisAlerts: report.crisisAlerts,
    hidden: report.hidden,
    wouldHide: report.wouldHide,
    llmCalls: report.llmCalls,
    usd: report.usd,
    stopped: report.stoppedPlatforms,
  })
  return report
}
