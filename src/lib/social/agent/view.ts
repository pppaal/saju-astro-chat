// src/lib/social/agent/view.ts
//
// 소셜 에이전트 — 서버가 만드는 UI 보기(view item)·한국어 요약·시간 표기.
// 클라이언트는 raw messages·thinking·도구 입력·댓글 원문을 절대 받지 않는다 — 여기서 만든
// 요약만 받는다. 요약은 결과 데이터에서 코드로 만든다(모델 텍스트를 쓰지 않는다).

import { randomUUID } from 'node:crypto'
import type { SocialBudget } from '@/lib/social/spend'
import type { SocialDraftStatus } from '@/lib/social/types'
import {
  AGENT_TOOL_LABEL_KO,
  type AgentBudgetView,
  type AgentErrorCode,
  type AgentNoticeCode,
  type AgentToolName,
  type AgentViewItem,
} from './contract'
import { REASON_KO } from './reasons'
import type { AgentToolInput } from './tools'

export const VIEW_ITEMS_MAX = 400
export const ET_TIME_ZONE = 'America/New_York'
const DEFAULT_ADMIN_TZ = 'Asia/Seoul'

// ---------------------------------------------------------------------------
// 시간대

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** 어드민 시간대 (SOCIAL_AGENT_ADMIN_TZ, 기본 Asia/Seoul). 잘못된 값이면 기본값. */
export function adminTimeZone(): string {
  const raw = (process.env.SOCIAL_AGENT_ADMIN_TZ || '').trim()
  return raw && validTimeZone(raw) ? raw : DEFAULT_ADMIN_TZ
}

export interface ZonedParts {
  ymd: string
  md: string
  hm: string
  weekday: string
  abbr: string
}

/** 한 시각을 시간대 기준 조각으로. abbr: ET 는 EST/EDT, 서울은 KST, 그 외는 Intl 약칭. */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'long',
    timeZoneName: 'short',
  })
  const parts: Record<string, string> = {}
  for (const p of fmt.formatToParts(date)) parts[p.type] = p.value
  const abbr =
    timeZone === 'Asia/Seoul' ? 'KST' : (parts.timeZoneName ?? timeZone).replace(/^GMT$/, 'UTC')
  return {
    ymd: `${parts.year}-${parts.month}-${parts.day}`,
    md: `${parts.month}/${parts.day}`,
    hm: `${parts.hour}:${parts.minute}`,
    weekday: parts.weekday ?? '',
    abbr,
  }
}

/** "12/10 09:00 ET(23:00 KST)" — 정지·방향 기한 표기. */
export function shortEtAdmin(iso: string | null | undefined): string {
  if (!iso) return ''
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms)
  const et = zonedParts(d, ET_TIME_ZONE)
  const ad = zonedParts(d, adminTimeZone())
  return `${et.md} ${et.hm} ET(${ad.hm} ${ad.abbr})`
}

/** "2026-12-10 09:00 EST" — 도구 결과(모델용, 영어). */
export function longZoned(iso: string | null | undefined, timeZone: string): string | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return null
  const p = zonedParts(new Date(ms), timeZone)
  return `${p.ymd} ${p.hm} ${p.abbr}`
}

// ---------------------------------------------------------------------------
// id

export function shortId(prefix: string, hexLen = 12): string {
  return `${prefix}${randomUUID().replace(/-/g, '').slice(0, hexLen)}`
}

export function newViewItemId(): string {
  return shortId('v_', 12)
}

// ---------------------------------------------------------------------------
// 한국어 문구

export const NOTICE_KO: Record<AgentNoticeCode, string> = {
  refusal:
    '방금 요청은 안전 필터에 걸려 처리하지 않았어요. 그 내용은 다시 보내지 않으니, 다르게 말씀해 주세요.',
  max_tokens:
    '답이 길이 제한에 걸려 중간에 멈췄어요. 잘린 작업은 실행하지 않았어요. 나눠서 다시 요청해 주세요.',
  max_steps: '한 번에 처리할 수 있는 단계(최대 8번)를 다 썼어요. 이어서 하려면 다시 말씀해 주세요.',
  stopped: '요청하신 대로 멈췄어요. 이미 끝난 작업은 그대로예요.',
  empty_reply: '답을 만들지 못했어요. 다시 말씀해 주세요.',
  size_cap: '대화가 너무 길어졌어요. 새 대화를 시작해 주세요. (방향·초안·일시정지는 그대로예요)',
}

/** max_steps 문구는 실제 상한을 넣는다(env 로 바뀔 수 있음). */
export function noticeMessageKo(code: AgentNoticeCode, maxSteps?: number): string {
  if (code === 'max_steps' && typeof maxSteps === 'number') {
    return `한 번에 처리할 수 있는 단계(최대 ${maxSteps}번)를 다 썼어요. 이어서 하려면 다시 말씀해 주세요.`
  }
  return NOTICE_KO[code]
}

export const DEADLINE_KO = '서버 시간 제한 때문에 잠시 멈췄어요. [이어서 진행]을 누르면 계속해요.'

export const ERROR_KO: Record<AgentErrorCode, string> = {
  agent_off: 'AI 비서가 꺼져 있어요 (관리자 설정). 일시정지·방향 버튼은 그대로 써요.',
  budget_off:
    '이번 달 AI 예산을 거의 다 써서 AI 비서는 쉬는 중이에요. 일시정지·방향 버튼은 그대로 써요.',
  agent_daily_cap: '오늘 AI 비서 한도를 다 썼어요. 한국 시간 오전 9시에 다시 풀려요.',
  agent_monthly_cap: '이번 달 AI 비서 한도를 다 썼어요. 다음 달에 다시 풀려요.',
  budget: '이번 달 AI 예산이 모자라서 AI에게 묻지 않았어요.',
  claude_unavailable: 'AI에 연결할 수 없어요 (관리자 설정 확인).',
  claude_error: 'AI가 답하지 않았어요. 잠시 뒤 다시 말씀해 주세요.',
  redis_unavailable: '저장하는 곳이 잠깐 답하지 않았어요. 잠시 뒤 다시 시도해 주세요.',
  busy: '다른 창에서 진행 중이에요. 끝나면 자동으로 새로고침해요.',
  conversation_closed: '이 대화는 읽기 전용이에요. 새 대화를 시작해 주세요.',
  duplicate: '같은 메시지를 이미 받았어요.',
  not_found: '대화를 찾지 못했어요.',
  nothing_to_continue: '이어서 할 작업이 없어요.',
  conversation_too_large:
    '대화가 길어져서 한 번 묻는 데 드는 돈이 오늘 남은 AI 비서 예산보다 커요. 새 대화를 시작해 주세요.',
  internal: '서버 오류로 멈췄어요. 다시 말씀해 주세요.',
}

/** 모르는 이름은 화면에 내지 않는다 — AI가 없는 도구를 부르면 그 영어 이름이 그대로 보였다. */
export function toolLabelKo(name: string): string {
  return (AGENT_TOOL_LABEL_KO as Record<string, string>)[name] ?? '알 수 없는 일'
}

const CATEGORY_KO: Record<string, string> = {
  tarot: '타로',
  saju: '사주',
  astrology: '점성',
  compatibility: '궁합',
  calendar: '캘린더',
  zodiac: '띠운세',
}
const SCOPE_KO: Record<string, string> = {
  all: '전체',
  threads: '쓰레드',
  instagram: '인스타그램',
  replies: '댓글 답글',
  drafts: '초안 생성',
}
export function categoryKo(c: string): string {
  return CATEGORY_KO[c] ?? c
}
export function scopeKo(s: string): string {
  return SCOPE_KO[s] ?? s
}
export function platformKo(p: string): string {
  return p === 'threads' ? '쓰레드' : p === 'instagram' ? '인스타그램' : p
}

const BUDGET_MODE_KO: Record<SocialBudget['mode'], string> = {
  full: '정상',
  lean: '절약 중',
  off: '쉬는 중',
}
export function budgetModeKo(mode: SocialBudget['mode']): string {
  return BUDGET_MODE_KO[mode]
}

const DRAFT_STATUS_KO: Record<SocialDraftStatus, string> = {
  pending: '검토 대기',
  approved: '승인됨',
  rejected: '건너뜀',
  published: '올라감',
}
export function draftStatusKo(status: SocialDraftStatus): string {
  return DRAFT_STATUS_KO[status]
}

/** 초안 수정에서 바뀐 칸(editDraft 의 DraftEditField) → 화면 이름. */
const DRAFT_FIELD_KO: Record<string, string> = {
  hook: '첫 문장',
  threads_caption: '쓰레드 글',
  threads_hashtags: '쓰레드 태그',
  instagram_caption: '인스타그램 글',
  instagram_hashtags: '인스타그램 태그',
}
export function draftFieldsKo(fields: readonly string[]): string {
  return fields.map((f) => DRAFT_FIELD_KO[f] ?? '글').join('·')
}

/** 성과를 줄 세운 기준(INSIGHT_METRIC_ENUM) → '조회 1,200' 처럼 붙일 말. */
type InsightMetric = AgentToolInput<'get_insights'>['metric']
const METRIC_KO: Record<InsightMetric, string> = {
  views: '조회',
  reach: '본 사람',
  likes: '좋아요',
  replies: '답글',
  reposts: '리포스트',
  saves: '저장',
  likes_per_1k: '1천 명당 좋아요',
  shares_per_1k: '1천 명당 공유',
}
export function metricKo(metric: InsightMetric): string {
  return METRIC_KO[metric]
}

/** 글을 만들지 못한 까닭들 → 한 줄. 같은 까닭은 한 번만. */
export function reasonsKo(codes: readonly string[]): string {
  return [...new Set(codes.map((c) => REASON_KO[c] ?? 'AI가 쓸 만한 글을 내지 못했어요'))].join(
    ', '
  )
}

// ---------------------------------------------------------------------------
// tool_call 의 inputSummary — 화이트리스트 필드만, 자유 텍스트는 절대 싣지 않는다.

type SummaryValue = string | number | boolean | null | string[]

const SUMMARY_FIELDS: Record<AgentToolName, readonly string[]> = {
  boost_pick: ['days'],
  // 붙여 넣은 남의 글·크리에이터 메모·핸들은 자유 텍스트라 싣지 않는다.
  draft_creator_outreach: ['platform', 'free_credits'],
  draft_human_comments: ['platform'],
  edit_draft: ['date', 'draft_id'],
  generate_drafts: ['categories'],
  get_draft: ['date', 'draft_id'],
  get_insights: ['days', 'platform', 'metric', 'limit'],
  get_playbook: [],
  get_schedule: [],
  get_spend: [],
  get_status: [],
  list_drafts: ['date', 'status', 'category'],
  list_flagged_comments: ['limit'],
  pause: ['scope', 'until'],
  request_publish_now: ['date', 'draft_id', 'platforms'],
  restore_draft: ['date', 'draft_id'],
  resume: ['scope'],
  set_direction: ['action', 'focus_categories', 'until'],
  skip_draft: ['date', 'draft_id'],
}

const SAFE_TOKEN_RE = /^[A-Za-z0-9_:+.\-]{1,64}$/

function safeScalar(v: unknown): SummaryValue | undefined {
  if (v === null) return null
  if (typeof v === 'boolean') return v
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && SAFE_TOKEN_RE.test(v)) return v
  return undefined
}

export function toolInputSummary(name: string, input: unknown): Record<string, SummaryValue> {
  const out: Record<string, SummaryValue> = {}
  const fields = (SUMMARY_FIELDS as Record<string, readonly string[]>)[name]
  if (!fields || !input || typeof input !== 'object' || Array.isArray(input)) return out
  const o = input as Record<string, unknown>
  for (const f of fields) {
    const v = o[f]
    if (Array.isArray(v)) {
      const arr = v.filter((x): x is string => typeof x === 'string' && SAFE_TOKEN_RE.test(x))
      if (arr.length === v.length) out[f] = arr.slice(0, 6)
      continue
    }
    const s = safeScalar(v)
    if (s !== undefined) out[f] = s
  }
  return out
}

const PROBLEM_KO: Record<string, string> = {
  url: '링크',
  too_long: '너무 긴 글',
  empty: '빈칸',
  not_english: '영어가 아닌 글자',
  sky_claim: '별의 위치를 단정하는 말',
  markup: '< > 기호',
  personal_prediction: '앞날을 단정하는 말',
  off_platform_contact: '밖에서 연락하자는 말',
  meta_instruction: '올리기나 멈추기를 시키는 말',
  focus_invalid: '없는 주제',
  focus_too_many: '3개를 넘는 주제',
  invalid_until: '맞지 않는 끝나는 때',
  no_platform_text: '빈 글',
  hook_missing: '빈 첫 문장',
  hook_too_long: '너무 긴 첫 문장',
  hook_incomplete: '덜 끝난 첫 문장',
  ig_caption_missing: '빈 인스타그램 글',
  threads_caption_missing: '빈 쓰레드 글',
  threads_too_long: '너무 긴 쓰레드 글',
  url_in_body: '링크',
  ig_hashtag_count: '인스타그램 태그 수',
  ig_missing_brand_tag: '빠진 태그',
  ig_missing_tarot_tag: '빠진 태그',
  threads_hashtag_count: '쓰레드 태그 수',
}

function problemKo(p: string): string {
  if (/^(banned|unsafe):/.test(p)) return '쓰지 않기로 한 말'
  return PROBLEM_KO[p] ?? '규칙에 맞지 않는 말'
}

/** 실패한 도구의 한국어 요약(코드 없이). problems 가 있으면 쉬운 말로 나열. */
export function toolErrorSummaryKo(code: string, details?: Record<string, unknown>): string {
  const problems = Array.isArray(details?.problems)
    ? (details?.problems as unknown[]).filter((p): p is string => typeof p === 'string')
    : []
  if (problems.length > 0) {
    return `검사에 걸렸어요: ${[...new Set(problems.slice(0, 6).map(problemKo))].join(', ')}`
  }
  return REASON_KO[code] ?? '하지 못했어요'
}

// ---------------------------------------------------------------------------
// view 항목 — 최대 400개(오래된 것부터 버림). messages 에는 영향 없음.

export function pushViewItems(view: AgentViewItem[], ...items: AgentViewItem[]): AgentViewItem[] {
  const next = [...view, ...items]
  return next.length > VIEW_ITEMS_MAX ? next.slice(next.length - VIEW_ITEMS_MAX) : next
}

// ---------------------------------------------------------------------------
// 예산 보기

const r2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100

export function toAgentBudgetView(b: SocialBudget): AgentBudgetView {
  return {
    mode: b.mode,
    reason: b.reason,
    monthSpentUsd: r2(b.spentUsd),
    monthBudgetUsd: r2(b.budgetUsd),
    agentTodayUsd: r2(b.agent.todayUsd),
    agentDailyCapUsd: r2(b.agent.dailyCapUsd),
    agentMonthUsd: r2(b.agent.monthUsd),
    agentMonthlyCapUsd: r2(b.agent.monthlyCapUsd),
    agentAllowed: b.agent.allowed,
    agentBlockReason: b.agent.reason,
  }
}
