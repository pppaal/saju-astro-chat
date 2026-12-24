// 소셜 에이전트 어드민 화면의 한국어 문구·표시 헬퍼.
//
// 서버는 SSE 이벤트·뷰 아이템에 이미 한국어 문구(messageKo·summaryKo·labelKo)를 담아 보낸다.
// 여기 문구는 스트림이 열리기 전의 JSON 오류(409 busy·503 budget_off 등), 카드·일시정지·방향
// 버튼의 응답, 그리고 화면 고정 문구용이다. 어드민 전용 내부 화면이라 한국어만 둔다.
// 시간은 소셜 하루 기준인 미국 동부(ET)와 운영자 기준인 한국(KST)을 같이 보여 준다.

import type {
  AgentBudgetView,
  AgentErrorCode,
  AgentNoticeCode,
  AgentToolName,
  AgentTurnStatus,
  PauseScope,
  PublishCardStatus,
} from '@/lib/social/agent/contract'
import { NO_ANSWER } from '../adminErrorMessages'

export const ET_TZ = 'America/New_York'
export const KST_TZ = 'Asia/Seoul'

/** 메시지 최대 길이 — 서버 zod 와 같은 값(§2.2). */
export const MAX_MESSAGE_CHARS = 4000

// ---------------------------------------------------------------------------
// 오류 코드 → 한국어
// ---------------------------------------------------------------------------

const AGENT_ERROR_KO: Record<AgentErrorCode, string> = {
  agent_off: 'AI 비서가 꺼져 있어요 (관리자 설정). 일시정지·방향 설정 버튼은 그대로 작동해요.',
  budget_off:
    '이번 달 AI 예산을 거의 다 써서 AI 비서는 쉬는 중이에요. 일시정지·방향 설정 버튼은 그대로 작동해요.',
  agent_daily_cap: '오늘 AI 비서 한도를 다 썼어요. 한국 시간 오전 9시에 다시 풀려요.',
  agent_monthly_cap: '이번 달 AI 비서 한도를 다 썼어요. 다음 달에 다시 풀려요.',
  budget: '이번 달 AI 예산이 모자라서 AI에게 묻지 않았어요.',
  claude_unavailable: 'AI 에 연결할 수 없어요 (관리자 설정 확인). 일시정지 버튼은 그대로 작동해요.',
  claude_error: 'AI가 답하지 않았어요. 잠시 후 다시 말씀해 주세요.',
  redis_unavailable: '저장하는 곳이 잠깐 답하지 않았어요. 잠시 후 다시 시도해 주세요.',
  busy: '다른 창에서 이 대화가 진행 중이에요. 끝나면 자동으로 새로고침해요.',
  conversation_closed: '이 대화는 읽기 전용이 됐어요. [새 대화]로 이어가 주세요.',
  duplicate: '같은 메시지가 이미 전송됐어요.',
  not_found: '대화를 찾을 수 없어요. 새 대화를 시작해 주세요.',
  nothing_to_continue: '이어서 진행할 작업이 없어요.',
  conversation_too_large:
    '대화가 길어져서 한 번 묻는 데 드는 돈이 오늘 남은 AI 비서 예산보다 커요. [새 대화]로 이어가 주세요.',
  internal: '서버 오류가 났어요. 잠시 후 다시 시도해 주세요.',
}

// 카드·일시정지·방향 라우트와 공통 HTTP 오류.
const EXTRA_ERROR_KO: Record<string, string> = {
  already_handled: '이미 처리된 카드예요.',
  draft_changed: '그사이 초안이 바뀌었어요. AI 비서에게 다시 말해 주세요.',
  draft_skipped: '건너뛴 초안이라 올릴 수 없어요. AI 비서에게 다시 말해 주세요.',
  draft_not_found: '초안을 찾을 수 없어요.',
  expired: '카드의 시간이 지났어요. AI 비서에게 다시 말해 주세요.',
  card_expired: '카드의 시간이 지났어요. AI 비서에게 다시 말해 주세요.',
  not_pending: '이미 처리된 카드예요.',
  card_not_found: '카드를 찾을 수 없어요.',
  invalid_until: '끝나는 때가 맞지 않아요. 지금부터 14일 안으로 골라 주세요.',
  write_failed: '저장하지 못했어요. 저장하는 곳에 문제가 있어서 자동 글과 답글은 이미 멈춰 있어요.',
  write_failed_live:
    '멈춤이 저장되지 않았어요. 글은 아직 저절로 올라가고 있어요. 다시 눌러 주세요.',
  invalid_scope: '무엇을 멈출지 맞지 않아요. 다시 골라 주세요.',
  invalid_payload: '적은 내용이 맞지 않아요. 다시 확인해 주세요.',
  invalid_json: '적은 내용이 맞지 않아요. 다시 확인해 주세요.',
  validation_failed: '적은 내용이 규칙에 맞지 않아요. 다시 확인해 주세요.',
  rate_limited: '너무 자주 눌렀어요. 잠시 뒤 다시 눌러 주세요.',
  unauthorized: '로그인이 풀렸어요. 새 탭에서 로그인한 뒤 여기서 다시 눌러 주세요.',
  forbidden: '권한을 확인하지 못했어요. 새 탭에서 관리자로 로그인했는지 봐 주세요.',
  csrf_validation_failed: '보안 확인에 실패했어요. 페이지를 새로고침해 주세요.',
  missing: '요청한 항목을 찾을 수 없어요.',
  conflict: '다른 작업과 겹쳤어요. 잠시 후 다시 시도해 주세요.',
  unavailable: '서버가 지금 응답할 수 없어요. 잠시 후 다시 시도해 주세요.',
  network: NO_ANSWER,
  stream_lost: '연결이 끊겼어요 — 서버에서는 계속 진행될 수 있어요. 상태를 다시 확인할게요.',
}

/** 확인 카드의 플랫폼별 결과 코드(r.error / r.skipped) → 한국어. */
const CARD_RESULT_KO: Record<string, string> = {
  draft_changed: '초안이 그사이 바뀌어서 올리지 않았어요',
  draft_skipped: '그사이 건너뛴 초안이라 올리지 않았어요',
  draft_not_found: '초안을 찾지 못했어요',
  locked: '다른 게시가 진행 중이라 건너뛰었어요',
  already_published: '이미 게시돼 있었어요',
  maybe_posted: '이미 올라갔을 수 있어요. 앱에서 먼저 확인해 주세요',
  not_configured: '이 플랫폼은 연결돼 있지 않아요',
  publish_state_unreadable: '게시 기록을 읽지 못해 올리지 않았어요',
  publish_failed: '게시 중 오류가 났어요',
  'no caption': '캡션이 없어요',
  not_english: '영어가 아닌 글자가 있어서 올리지 않았어요',
  unsupported: '그림이 없어서 올릴 수 없어요',
}

/** 쓰레드·인스타그램이 우리 연결(토큰)을 거절한 답인지 — 다시 눌러도 같아서 새로 연결해야 한다. */
export function isConnectionLost(raw: string): boolean {
  return /access token|session has expired|"code"\s*:\s*190\b/i.test(raw)
}

/** 글을 올리지 못한 까닭(코드나 플랫폼이 보낸 영어 답) → 한국어. 모르면 null. */
export function publishReasonKo(code: string | undefined | null): string | null {
  if (!code) return null
  if (isConnectionLost(code)) return '연결이 풀렸어요. 새로 연결해야 올라가요'
  return CARD_RESULT_KO[code] ?? null
}

export function cardResultKo(code: string | undefined | null): string {
  if (!code) return '실패'
  return publishReasonKo(code) ?? '게시하지 못했어요'
}

/** 올라갔는지 모르는 글에 붙이는 말 — "다시 눌러 주세요"라고 하면 두 번 올라갈 수 있다. */
export const CHECK_FIRST = '앱에서 먼저 확인해 주세요. 확인하기 전에는 다시 누르지 마세요.'

/** 올리는 도중에 끊겨서, 실패라고 왔지만 올라갔을 수도 있는 결과. */
export function maybePosted(r: {
  ok: boolean
  skipped?: string
  error?: string
  uncertain?: boolean
}): boolean {
  if (r.ok || r.skipped) return false
  return (
    r.uncertain === true ||
    /^publish: 5\d\d|^publish_failed$|fetch failed|network|timeout|aborted/i.test(r.error ?? '')
  )
}

/** 금지 목록(publicTextRules 의 BANNED 이름) → 어떤 말이 걸렸는지. */
const BANNED_WORD_KO: Record<string, string> = {
  literally: "'literally'",
  plot_twist: "'plot twist'",
  heres_the_secret: '"here\'s the secret"',
  ready_to_find_out: "'ready to find out'",
  doom: '저주·재앙처럼 무서운 말',
  tag_ask: '친구를 태그하라는 말',
  quietly_like: "'quietly like'",
  comment_ask: '댓글을 달라는 말',
  send_this_to: '누구에게 보내라는 말',
  save_this: '저장하라는 말',
  we_see_you: "'we see you'",
  we_all_seen_it: '"we\'ve all seen it"',
  social_proof: '몇 %, 몇 명처럼 지어낼 수 있는 숫자',
  birth_data_ask: '생일을 물어보는 말',
  zodiac_animal_compat: '띠끼리의 궁합',
}

/** 방향 텍스트 검사 문제 코드(§12.1) → 한국어. 'banned:*' 는 접두어로 처리. */
const DIRECTION_PROBLEM_KO: Record<string, string> = {
  not_english: '영어로만 써 주세요 (한글·한자·가나는 안 돼요).',
  url: '링크·도메인은 넣을 수 없어요.',
  sky_claim: '행성 위치·하우스·역행 같은 천문 주장은 넣을 수 없어요.',
  markup: '< > 기호는 쓸 수 없어요.',
  too_long: '300자 이내로 써 주세요.',
  empty: '내용을 입력해 주세요.',
  too_many_categories: '집중 카테고리는 최대 3개예요.',
  focus_too_many: '집중 카테고리는 최대 3개예요.',
  focus_invalid: '알 수 없는 카테고리가 있어요.',
  write_failed: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  invalid_until: '종료일이 올바르지 않아요 (최대 14일).',
  off_platform_contact: '@아이디·메신저·DM 요청처럼 밖으로 연락을 유도하는 말은 넣을 수 없어요.',
  meta_instruction: '정지·재개·게시 같은 운영 지시는 방향에 넣을 수 없어요.',
}

export function directionProblemKo(code: string): string {
  if (code.startsWith('banned:')) {
    const word = BANNED_WORD_KO[code.slice(7)]
    return word ? `쓸 수 없는 표현이 있어요 (${word}).` : '쓸 수 없는 표현이 있어요.'
  }
  return DIRECTION_PROBLEM_KO[code] ?? '방향으로 쓸 수 없는 내용이 있어요. 다르게 써 주세요.'
}

const KNOWN_ERROR_CODES = new Set<string>([
  ...Object.keys(AGENT_ERROR_KO),
  ...Object.keys(EXTRA_ERROR_KO),
])

export function isAgentErrorCode(code: string): code is AgentErrorCode {
  return Object.prototype.hasOwnProperty.call(AGENT_ERROR_KO, code)
}

/** 코드(없으면 HTTP 상태)로 한국어 오류 문구를 고른다. */
export function errorMessageKo(code: string | null | undefined, status?: number): string {
  if (code) {
    if (isAgentErrorCode(code)) return AGENT_ERROR_KO[code]
    const extra = EXTRA_ERROR_KO[code]
    if (extra) return extra
  }
  const byStatus = statusFallbackCode(status)
  return byStatus ? EXTRA_ERROR_KO[byStatus] : AGENT_ERROR_KO.internal
}

function statusFallbackCode(status: number | undefined): string | null {
  switch (status) {
    case 401:
      return 'unauthorized'
    case 403:
      return 'forbidden'
    case 404:
      return 'missing'
    case 409:
      return 'conflict'
    case 410:
      return 'expired'
    case 422:
    case 400:
      return 'invalid_payload'
    case 429:
      return 'rate_limited'
    case 502:
    case 503:
    case 504:
      return 'unavailable'
    default:
      return null
  }
}

const SNAKE_RE = /^[a-z][a-z0-9_:]*$/
const HANGUL_RE = /[가-힣]/

export interface ParsedApiError {
  /** 알려진 코드가 있으면 그것, 없으면 snake_case 문자열, 그것도 없으면 HTTP 상태로 고른 코드 */
  code: string
  /** 화면에 보여 줄 한국어 문구 */
  messageKo: string
  status: number
  /** 서버가 함께 보낸 문제 목록(방향 검사 등) — 있을 때만 */
  problems: string[]
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

/**
 * 라우트 오류 JSON 을 해석한다. 저장소의 오류 모양이 여러 가지라 너그럽게 읽는다:
 * `{ success:false, error:{ code:'SERVICE_UNAVAILABLE', message:'agent_off' } }`(apiError),
 * `{ error:{ code:'busy', messageKo } }`, `{ error:'csrf_validation_failed' }`, `{ code }`.
 */
export function parseApiError(json: unknown, status: number): ParsedApiError {
  const root = asRecord(json)
  const err = asRecord(root?.error)
  const candidates: unknown[] = [
    err?.code,
    err?.message,
    typeof root?.error === 'string' ? root.error : undefined,
    root?.code,
    asRecord(root?.data)?.code,
    asRecord(root?.data)?.error,
  ]
  const strings = candidates.filter((c): c is string => typeof c === 'string' && c.length > 0)
  const known = strings.find((s) => KNOWN_ERROR_CODES.has(s))
  const snake = strings.find((s) => SNAKE_RE.test(s) && s.length <= 48)
  const code = known ?? snake ?? statusFallbackCode(status) ?? 'internal'

  const serverKo = [err?.messageKo, root?.messageKo, err?.message].find(
    (m): m is string => typeof m === 'string' && HANGUL_RE.test(m)
  )
  const details = asRecord(err?.details)
  const problems = [
    ...stringList(details?.problems),
    ...stringList(err?.problems),
    ...stringList(root?.problems),
    ...stringList(asRecord(root?.data)?.problems),
  ]
  return {
    code,
    messageKo: serverKo ?? errorMessageKo(known ?? snake ?? null, status),
    status,
    problems,
  }
}

/** 응답 본문을 JSON 으로 읽는다(실패하면 null). */
export async function readJson(res: { json: () => Promise<unknown> }): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

/** `{ success:true, data }` 의 data. 없으면 본문 그대로. */
export function unwrapData(json: unknown): unknown {
  const root = asRecord(json)
  if (root && 'data' in root) return root.data
  return json
}

// ---------------------------------------------------------------------------
// 알림·턴 상태·도구
// ---------------------------------------------------------------------------

/** §2.4 — 서버가 messageKo 를 보내므로 비었을 때만 쓴다. */
export const NOTICE_KO: Record<AgentNoticeCode, string> = {
  refusal:
    '방금 요청은 안전 필터에 걸려 처리하지 않았어요. 그 내용은 다시 보내지 않으니, 다르게 말씀해 주세요.',
  max_tokens:
    '답이 길이 제한에 걸려 중간에 멈췄어요. 잘린 작업은 실행하지 않았어요. 나눠서 다시 요청해 주세요.',
  max_steps: '한 번에 처리할 수 있는 단계를 다 썼어요. 이어서 하려면 다시 말씀해 주세요.',
  stopped: '요청하신 대로 멈췄어요. 이미 끝난 작업은 그대로예요.',
  empty_reply: '답을 만들지 못했어요. 다시 말씀해 주세요.',
  size_cap: '대화가 너무 길어졌어요. 새 대화를 시작해 주세요. (방향·초안·일시정지는 그대로예요)',
}

export const DEADLINE_KO = '서버 시간 제한 때문에 잠시 멈췄어요. [이어서 진행]을 누르면 계속해요.'

export const TURN_STATUS_KO: Record<AgentTurnStatus, string> = {
  complete: '완료',
  deadline: '시간 제한으로 멈춤',
  stopped: '중지됨',
  refusal: '안전 정책으로 멈춤',
  max_tokens: '길이 제한으로 멈춤',
  max_steps: '한 번에 할 수 있는 만큼만 하고 멈춤',
  error: '오류로 멈춤',
}

/** 진행 줄에 쓰는 "~ 중" 문구. 서버 labelKo 보다 자연스러운 동사형. */
const TOOL_PROGRESS_KO: Record<AgentToolName, string> = {
  boost_pick: '광고 후보 고르는 중',
  draft_creator_outreach: '크리에이터 DM 초안 쓰는 중 (1~2분)',
  draft_human_comments: '댓글 초안 쓰는 중 (1~2분)',
  edit_draft: '초안 고치는 중',
  generate_drafts: '초안 새로 쓰는 중 (1~2분)',
  get_draft: '초안 살펴보는 중',
  get_insights: '성과 분석 중',
  get_playbook: '지난 글에서 배운 점 보는 중',
  get_schedule: '게시 일정 확인 중',
  get_spend: '예산 확인 중',
  get_status: '현황 확인 중',
  list_drafts: '초안 목록 확인 중',
  list_flagged_comments: '확인 필요 댓글 보는 중',
  pause: '일시정지 거는 중',
  request_publish_now: '게시 확인 카드 만드는 중',
  restore_draft: '초안 되살리는 중',
  resume: '재개하는 중',
  set_direction: '이번 주 방향 정하는 중',
  skip_draft: '초안 건너뛰는 중',
}

/** 모르는 도구 이름은 영어라서 화면에 내지 않는다. */
export function toolProgressKo(name: string): string {
  return (TOOL_PROGRESS_KO as Record<string, string | undefined>)[name] ?? '일하는 중'
}

export const THINKING_KO = '생각 중'

export const CARD_STATUS_KO: Record<PublishCardStatus, string> = {
  pending: '확인 대기',
  published: '게시됨',
  partial: '일부만 게시됨',
  failed: '게시 실패',
  cancelled: '취소됨',
  expired: '만료됨',
}

export const PLATFORM_KO: Record<'threads' | 'instagram', string> = {
  threads: 'Threads',
  instagram: 'Instagram',
}

export const SCOPE_KO: Record<PauseScope, string> = {
  all: '전체',
  threads: '쓰레드',
  instagram: '인스타그램',
  replies: '댓글 답글',
  drafts: '초안 생성',
}

export const BUDGET_MODE_KO: Record<AgentBudgetView['mode'], string> = {
  full: '정상',
  lean: '절약 중',
  off: '쉬는 중',
}

/** 예산 모드 사유 코드 → 한국어 (BudgetMini). */
export function budgetReasonKo(reason: string): string {
  switch (reason) {
    case 'month_85pct':
      return '이번 달 예산의 85%를 써서 절약 모드예요 (초안·답글·AI 비서만).'
    case 'day_2x_pace':
      return '오늘 평소의 2배를 써서 오늘은 절약 모드예요.'
    case 'day_3x_pace':
      return '오늘 평소의 3배를 써서 오늘은 AI를 쉬어요.'
    case 'month_100pct':
      return '이번 달 예산을 다 써서 다음 달까지 AI를 쉬어요.'
    case 'kill_switch':
      return '관리자 설정으로 AI가 꺼져 있어요.'
    case 'budget_zero':
      return '이번 달 AI 예산이 0으로 설정돼 있어요 (관리자 설정).'
    case 'no_api_key':
      return 'AI 연결 키가 없어요 (관리자 설정).'
    case 'redis_unavailable':
      return '얼마를 썼는지 읽지 못해서 AI를 멈췄어요.'
    default:
      return '예산 모드가 바뀌었어요.'
  }
}

export const BUDGET_MODE_STYLE: Record<AgentBudgetView['mode'], string> = {
  full: 'bg-emerald-100 text-emerald-800',
  lean: 'bg-amber-100 text-amber-800',
  off: 'bg-stone-200 text-stone-600',
}

/** 에이전트를 쓸 수 없는 이유(부트스트랩 agent.reason) → 입력창 아래 안내. */
export function agentBlockReasonKo(reason: string): string {
  switch (reason) {
    case 'agent_off':
      return AGENT_ERROR_KO.agent_off
    case 'claude_unavailable':
      return AGENT_ERROR_KO.claude_unavailable
    case 'mode_off':
      return AGENT_ERROR_KO.budget_off
    case 'daily_cap':
      return AGENT_ERROR_KO.agent_daily_cap
    case 'monthly_cap':
      return AGENT_ERROR_KO.agent_monthly_cap
    case 'cap_zero':
      return 'AI 비서 한도가 0으로 설정돼 있어요 (관리자 설정).'
    default:
      return '지금은 AI 비서를 쓸 수 없어요.'
  }
}

// ---------------------------------------------------------------------------
// 금액·시간 표시
// ---------------------------------------------------------------------------

/** $41.20 */
export function usd(n: number): string {
  return `$${(Number.isFinite(n) ? n : 0).toFixed(2)}`
}

/** 상한 표시: 정수면 $200, 아니면 $2.50 */
export function capUsd(n: number): string {
  const v = Number.isFinite(n) ? n : 0
  return Number.isInteger(v) ? `$${v}` : `$${v.toFixed(2)}`
}

/** 한 턴 비용처럼 작은 금액: $0.042 */
export function smallUsd(n: number): string {
  const v = Number.isFinite(n) ? n : 0
  return v > 0 && v < 0.1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`
}

interface WallParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

function wallParts(instant: Date, timeZone: string): WallParts | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(instant)
    const get = (t: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((p) => p.type === t)?.value ?? NaN)
    const out = {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: get('hour') % 24,
      minute: get('minute'),
    }
    return Object.values(out).every(Number.isFinite) ? out : null
  } catch {
    return null
  }
}

const pad2 = (n: number) => String(n).padStart(2, '0')

function toDate(iso: string | Date): Date | null {
  const d = iso instanceof Date ? iso : new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "12/10 09:00" (해당 시간대 벽시계) */
export function formatMdHm(iso: string | Date, timeZone: string): string {
  const d = toDate(iso)
  const p = d ? wallParts(d, timeZone) : null
  if (!p) return '—'
  return `${pad2(p.month)}/${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}`
}

/** "미국 동부 12/10 09:00" */
export function formatEt(iso: string | Date): string {
  return `미국 동부 ${formatMdHm(iso, ET_TZ)}`
}

/** "한국 12/10 23:00" */
export function formatKst(iso: string | Date): string {
  return `한국 ${formatMdHm(iso, KST_TZ)}`
}

/** 소셜 하루(ET) 날짜 "YYYY-MM-DD" */
export function etDateKey(now: Date = new Date()): string {
  const p = wallParts(now, ET_TZ)
  if (!p) return now.toISOString().slice(0, 10)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`
}

/** 시간대 오프셋(ms): 그 순간의 벽시계를 UTC 로 읽은 값 − 실제 순간 */
function tzOffsetMs(instant: Date, timeZone: string): number {
  const p = wallParts(instant, timeZone)
  if (!p) return 0
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  const floored = Math.floor(instant.getTime() / 60_000) * 60_000
  return asUtc - floored
}

/** 시간대의 벽시계 시각 → 실제 순간(서머타임 경계 한 번 보정). */
export function zonedWallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  const off1 = tzOffsetMs(new Date(guess), timeZone)
  let t = guess - off1
  const off2 = tzOffsetMs(new Date(t), timeZone)
  if (off2 !== off1) t = guess - off2
  return new Date(t)
}

/** 다음 오전 9시(ET). 1분 안쪽이면 다음 날로 넘긴다(서버가 1분 이내 종료를 거절). */
export function nextEtNineAm(now: Date = new Date()): { at: Date; isTomorrow: boolean } {
  const p = wallParts(now, ET_TZ)
  if (!p) {
    const at = new Date(now.getTime() + 24 * 3600_000)
    return { at, isTomorrow: true }
  }
  let at = zonedWallTimeToDate(p.year, p.month, p.day, 9, 0, ET_TZ)
  let isTomorrow = false
  if (at.getTime() <= now.getTime() + 60_000) {
    const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1))
    at = zonedWallTimeToDate(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate(),
      9,
      0,
      ET_TZ
    )
    isTomorrow = true
  }
  return { at, isTomorrow }
}

/** "YYYY-MM-DD"(ET 날짜)의 23:59 ET → 실제 순간. 형식이 틀리면 null. */
export function etEndOfDay(dateKey: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!m) return null
  return zonedWallTimeToDate(Number(m[1]), Number(m[2]), Number(m[3]), 23, 59, ET_TZ)
}

/** ET 날짜 키에 n 일을 더한 키 */
export function addDaysToKey(dateKey: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!m) return dateKey
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n))
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/** 남은 시간 "12:05" (분:초). 지났으면 null. */
export function countdown(expiresAtIso: string, now: number): string | null {
  const end = toDate(expiresAtIso)
  if (!end) return null
  const left = Math.floor((end.getTime() - now) / 1000)
  if (left <= 0) return null
  return `${Math.floor(left / 60)}:${pad2(left % 60)}`
}

/** 외부 링크로 열어도 되는 URL 만 통과(https). */
export function safeHttpsUrl(url: string | undefined | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}

/** 이미지 src 로 쓸 수 있는 URL — 같은 출처 경로(/...) 또는 https. */
export function safeImageSrc(url: string | undefined | null): string | null {
  if (!url) return null
  if (url.startsWith('/') && !url.startsWith('//')) return url
  return safeHttpsUrl(url)
}
