// src/lib/social/agent/loop.ts
//
// 소셜 에이전트 도구 루프 (서버). 한 어드민 턴 = 모델 호출 최대 N번(SOCIAL_AGENT_MAX_STEPS).
//
//   요청 = messages(append-only 히스토리) + {user: staged} + (턴 첫 호출이면 {system: <turn_facts>})
//   응답이 tool_use 면 블록을 순서대로 전부 실행(zod 재검증) → 결과를 전부 staged 한 user
//   메시지에 모아(is_error 포함, 하나도 버리지 않는다) → 다시 호출.
//
// 히스토리 규칙 (thinking 재생 검사 때문에 절대 어기지 않는다):
//   - messages 는 [U, (S), A, U, (S), A, …]. user 메시지는 그 답(assistant)과 *함께 한 번에* 저장한다.
//     답이 오기 전의 user 내용은 staged 에만 있다 → 실패한 호출은 messages 를 건드리지 않는다.
//   - assistant content 는 받은 그대로(thinking 서명·fallback 블록·모르는 블록 포함) 저장한다.
//   - 이전 메시지를 편집·재정렬·삭제하지 않는다. 캐시 breakpoint 는 요청용 복제본에만 찍는다.
//   - 턴마다 바뀌는 사실은 user 메시지 바로 뒤의 {role:'system'} 메시지로 — 최상위 system 은 상수.
//
// stop_reason: refusal → 받은 내용(부분 출력 포함)을 히스토리에 붙이지 않고, 거절된 입력도 다시
// 보내지 않는다(staged 의 텍스트는 버리고 tool_result 는 is_error 'withheld' 로 — tool_use 짝은
// 유지). 한국어 안내 후 종료. max_tokens → 잘린 응답의 도구는 실행하지 않는다, tool_use → 실행,
// end_turn → 완료.
// 실패한 호출이 장부에 남긴 금액(전송 실패·마감 abort 의 추정치)도 턴·대화 합계와 cost 이벤트에 넣는다.

import { randomUUID } from 'node:crypto'
import { logger } from '@/lib/logger'
import {
  AGENT_MIN_STEP_WINDOW_MS,
  MIN_CALL_WINDOW_MS,
  agentStepFit,
  callSocialAgentModel,
  estimateSocialAgentUsd,
  freshConversationEstimateUsd,
  socialClaudeConfigured,
  type ClaudeContentBlock,
  type ClaudeMessageParam,
} from '@/lib/social/llm'
import { getSocialBudget, type SocialBudget } from '@/lib/social/spend'
import type { AuditActor } from './audit'
import { cardViews, loadCards, type PublishCard } from './cards'
import type {
  AgentErrorCode,
  AgentNoticeCode,
  AgentToolName,
  AgentTurnStatus,
  AgentViewItem,
  ConversationDetail,
} from './contract'
import { buildTurnFacts } from './facts'
import { auditWriteTool, encodeToolResult, errorToolResultJson, runToolHandler } from './handlers'
import { agentJsonError, createAgentSseResponse, type EmitFn } from './sse'
import {
  acquireConversationLock,
  clearStopFlag,
  exceedsHardCap,
  isConversationId,
  loadConversation,
  releaseConversationLock,
  exceedsSoftCap,
  readStopFlag,
  saveConversation,
  toConversationSummary,
  upsertConversationIndex,
  type SaveResult,
  type StoredConversation,
  type TurnState,
} from './store'
import { SYSTEM_PROMPT } from './systemPrompt'
import {
  AGENT_TOOL_SCHEMAS,
  AUDITED_TOOLS,
  HELPER_LLM_TOOLS,
  TAINTING_TOOLS,
  AGENT_TOOLS,
  isAgentToolName,
  PROMPT_HASH,
  zodIssuePaths,
} from './tools'
import {
  DEADLINE_KO,
  ERROR_KO,
  newViewItemId,
  noticeMessageKo,
  pushViewItems,
  shortId,
  toolErrorSummaryKo,
  toolInputSummary,
  toolLabelKo,
} from './view'

/** 라우트 마감 — maxDuration 300 에서 20초는 저장·스트림 닫기용. */
export const ROUTE_BUDGET_MS = 280_000
/**
 * generate_drafts 는 이만큼 남아야 시작한다(아니면 continue 로 미룬다). 생성은 다음 모델 단계
 * 몫(AGENT_MIN_STEP_WINDOW_MS)을 남기고 끝나므로 생성에 쓰는 창은 최소 약 125초.
 */
export const GENERATE_MIN_WINDOW_MS = 200_000
/**
 * 초안 도우미(Claude 1회, 짧은 JSON)는 이만큼 남아야 시작한다 — 호출 창(약 60초) + 다음 모델 단계
 * 몫(AGENT_MIN_STEP_WINDOW_MS). 모자라면 continue 로 미룬다.
 */
export const HELPER_MIN_WINDOW_MS = 140_000
/**
 * edit_draft 는 바뀐 글마다 안전 검사(low effort Claude 1회)를 부른다. 핸들러는 다음 모델 단계
 * 몫(AGENT_MIN_STEP_WINDOW_MS)을 뺀 마감을 넘기고, llm.ts 는 그 마감까지 MIN_CALL_WINDOW_MS 가
 * 안 남으면 호출을 시작하지 않는다 → 이만큼 남아야 시작하고, 모자라면 continue 로 미룬다.
 * (+15초 = 초안·최근 줄 읽기 여유.)
 */
export const EDIT_MIN_WINDOW_MS = AGENT_MIN_STEP_WINDOW_MS + MIN_CALL_WINDOW_MS + 15_000
/**
 * 실행 도중 남은 시간이 모자라 'deadline' 으로 끝난 도구 — 결과를 남기지 않고 [이어서 진행] 때
 * 그 자리부터 다시 실행한다(앞서 끝난 도구 결과는 그대로 둔다). 아무것도 저장하지 않은 경우만.
 */
const REPLAY_ON_DEADLINE_TOOLS: ReadonlySet<string> = new Set(['edit_draft'])
/** facts 메시지 여유분 (토큰 추정용 텍스트) — 실제 facts 는 1~2K 자 */
const FACTS_ALLOWANCE_TEXT = 'x'.repeat(3000)
export const MAX_TOOLS_PER_STEP = 8
export const MESSAGE_MAX_CHARS = 4000
const CARD_IDS_MAX = 100
const CACHE_1H = { type: 'ephemeral', ttl: '1h' } as const

export function agentEnabled(): boolean {
  return (process.env.SOCIAL_AGENT ?? '').trim().toLowerCase() !== 'off'
}

/** 한 어드민 턴의 모델 호출 상한 (SOCIAL_AGENT_MAX_STEPS, 기본 8, 1..12). */
export function agentMaxSteps(): number {
  const raw = (process.env.SOCIAL_AGENT_MAX_STEPS ?? '').trim()
  const n = Number(raw)
  if (!raw || !Number.isFinite(n)) return 8
  return Math.min(12, Math.max(1, Math.floor(n)))
}

export function systemBlocks(): Array<{
  type: 'text'
  text: string
  cache_control: typeof CACHE_1H
}> {
  return [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { ...CACHE_1H } }]
}

// ---------------------------------------------------------------------------
// 블록 헬퍼 (응답 블록 union 에 catch-all 이 있어 타입 가드로 좁힌다)

interface ToolUseBlock {
  type: 'tool_use'
  id: string
  name: string
  input: unknown
}
interface ToolResultBlock {
  type: 'tool_result'
  tool_use_id: string
  content: string
  is_error?: true
}

function isToolUse(b: ClaudeContentBlock): b is ClaudeContentBlock & ToolUseBlock {
  return b.type === 'tool_use' && typeof (b as { id?: unknown }).id === 'string'
}
function isToolResult(b: ClaudeContentBlock): b is ClaudeContentBlock & ToolResultBlock {
  return (
    b.type === 'tool_result' && typeof (b as { tool_use_id?: unknown }).tool_use_id === 'string'
  )
}
function textOf(b: ClaudeContentBlock): string | null {
  return b.type === 'text' && typeof (b as { text?: unknown }).text === 'string'
    ? (b as { text: string }).text
    : null
}

function toolResult(toolUseId: string, content: string, isError: boolean): ClaudeContentBlock {
  return isError
    ? { type: 'tool_result', tool_use_id: toolUseId, content, is_error: true }
    : { type: 'tool_result', tool_use_id: toolUseId, content }
}

/** 요청용 복제본 — 마지막 user 역할 메시지의 마지막 블록에 1h breakpoint. 저장본은 그대로. */
export function withCacheBreakpoint(messages: ClaudeMessageParam[]): ClaudeMessageParam[] {
  const clone = JSON.parse(JSON.stringify(messages)) as ClaudeMessageParam[]
  for (let i = clone.length - 1; i >= 0; i--) {
    const m = clone[i]
    if (m.role !== 'user') continue
    if (typeof m.content === 'string') {
      m.content = [{ type: 'text', text: m.content, cache_control: { ...CACHE_1H } }]
    } else if (m.content.length > 0) {
      const last = m.content[m.content.length - 1]
      m.content[m.content.length - 1] = {
        ...last,
        cache_control: { ...CACHE_1H },
      } as ClaudeContentBlock
    }
    break
  }
  return clone
}

const NOT_EXECUTED_REASON: Record<string, string> = {
  not_started:
    'Not executed: the admin sent a new message before this ran. Re-issue the call if it is still wanted.',
  not_run:
    'Not executed: the admin sent a new message before this ran. Re-issue the call if it is still wanted.',
  max_tokens:
    'Not executed: the response hit the output length limit, so this call was not run. Re-issue it if it is still wanted.',
  refusal: 'Not executed: the response ended with a refusal, so this call was not run.',
  stopped:
    'Not executed: the admin stopped the turn before this ran. Re-issue the call if it is still wanted.',
  running:
    'Interrupted: the server stopped while this was running. Its effect is unknown; check the current state with a read tool before retrying.',
}

/**
 * toolRun 의 결과 없는 id 들에 is_error 결과를 채운다(staged, tool_use 순서). tool_result 는
 * user 메시지에서 다른 내용보다 앞에 와야 하므로 staged 를 [결과…, 그 밖…] 로 다시 맞춘다
 * (staged 는 아직 보내지 않은 내용이라 히스토리가 아니다).
 */
export function settleOpenToolRun(
  conv: StoredConversation,
  mode: 'new_message' | 'continue'
): void {
  const run = conv.toolRun
  if (!run) return
  const staged = conv.staged ?? []
  const results = new Map<string, ClaudeContentBlock>()
  for (const b of staged) if (isToolResult(b)) results.set(b.tool_use_id, b)
  const reasonKey =
    run.state === 'running'
      ? 'running'
      : run.state === 'not_run'
        ? (run.notRunReason ?? 'not_run')
        : 'not_started'
  // 새 메시지: 언제나 not_executed (사유는 상태에 맞게). continue: 실행 중에 죽은 것만 interrupted.
  const code = mode === 'continue' && run.state === 'running' ? 'interrupted' : 'not_executed'
  const ordered: ClaudeContentBlock[] = []
  for (const id of run.ids) {
    const existing = results.get(id)
    if (existing) {
      ordered.push(existing)
      results.delete(id)
    } else {
      ordered.push(
        toolResult(
          id,
          errorToolResultJson(code, NOT_EXECUTED_REASON[reasonKey] ?? NOT_EXECUTED_REASON.not_run),
          true
        )
      )
    }
  }
  const leftoverResults = staged.filter((b) => isToolResult(b) && results.has(b.tool_use_id))
  const others = staged.filter((b) => !isToolResult(b))
  conv.staged = [...ordered, ...leftoverResults, ...others]
  conv.toolRun = null
}

const WITHHELD_RESULT_JSON = errorToolResultJson(
  'withheld',
  'Withheld: the previous request was declined by a safety filter, so this result was not sent again.'
)

/**
 * 거절된 요청의 입력을 다시 보내지 않게 staged 를 정리한다 — 텍스트(어드민 말)는 버리고(보기에는
 * 남아 있다), tool_result 는 내용을 is_error 'withheld' 로 바꿔 직전 assistant 의 tool_use 와 짝을
 * 유지한다. 남는 게 없으면 null. staged 는 아직 히스토리가 아니다.
 */
export function withholdRefusedInput(conv: StoredConversation): void {
  const staged = conv.staged ?? []
  const results = staged
    .filter(isToolResult)
    .map((b) => toolResult(b.tool_use_id, WITHHELD_RESULT_JSON, true))
  conv.staged = results.length > 0 ? results : null
}

// ---------------------------------------------------------------------------
// 턴 시작 (라우트가 락을 쥔 뒤 부른다)

export type BeginResult =
  | { ok: true }
  | { ok: false; status: 404 | 409 | 500 | 503; code: AgentErrorCode; message: string }

function saveFailure(r: SaveResult): Extract<BeginResult, { ok: false }> {
  return r === 'rev_mismatch'
    ? { ok: false, status: 500, code: 'internal', message: ERROR_KO.internal }
    : { ok: false, status: 503, code: 'redis_unavailable', message: ERROR_KO.redis_unavailable }
}

async function closeConversation(
  conv: StoredConversation,
  reason: 'size_cap' | 'prompt_changed',
  now: Date
): Promise<BeginResult> {
  conv.closed = reason
  if (reason === 'size_cap') {
    conv.view = pushViewItems(conv.view, {
      kind: 'notice',
      id: newViewItemId(),
      code: 'size_cap',
      messageKo: noticeMessageKo('size_cap'),
      at: now.toISOString(),
    })
  }
  const r = await saveConversation(conv, now)
  if (r !== 'ok') return saveFailure(r)
  await upsertConversationIndex(conv).catch(() => false)
  return {
    ok: false,
    status: 409,
    code: 'conversation_closed',
    message: ERROR_KO.conversation_closed,
  }
}

/** 새 어드민 메시지로 턴을 연다 — staged 에 (미실행 도구 결과 →) 텍스트를 붙이고 저장. */
export async function beginMessageTurn(
  conv: StoredConversation,
  input: { text: string; clientMessageId: string; now?: Date }
): Promise<BeginResult> {
  const now = input.now ?? new Date()
  if (conv.closed) {
    return {
      ok: false,
      status: 409,
      code: 'conversation_closed',
      message: ERROR_KO.conversation_closed,
    }
  }
  if (conv.promptHash !== PROMPT_HASH) return closeConversation(conv, 'prompt_changed', now)
  if (conv.lastClientMessageId === input.clientMessageId) {
    return { ok: false, status: 409, code: 'duplicate', message: ERROR_KO.duplicate }
  }
  if (exceedsSoftCap(conv)) return closeConversation(conv, 'size_cap', now)

  settleOpenToolRun(conv, 'new_message')
  conv.staged = [...(conv.staged ?? []), { type: 'text', text: input.text }]
  if (!conv.title) conv.title = Array.from(input.text.trim()).slice(0, 40).join('')
  conv.turn = {
    id: shortId('t_', 12),
    startedAt: now.toISOString(),
    calls: 0,
    usd: 0,
    status: 'running',
    factsDue: true,
  }
  conv.totals = { ...conv.totals, turns: conv.totals.turns + 1 }
  conv.lastClientMessageId = input.clientMessageId
  conv.view = pushViewItems(conv.view, {
    kind: 'user',
    id: newViewItemId(),
    text: input.text,
    at: now.toISOString(),
  })
  await clearStopFlag(conv.id).catch(() => undefined)
  const r = await saveConversation(conv, now)
  if (r !== 'ok') return saveFailure(r)
  return { ok: true }
}

/** 마감으로 멈춘 턴을 이어간다 — 새 facts, 같은 단계 예산. */
export async function beginContinueTurn(
  conv: StoredConversation,
  now: Date = new Date()
): Promise<BeginResult> {
  if (conv.closed) {
    return {
      ok: false,
      status: 409,
      code: 'conversation_closed',
      message: ERROR_KO.conversation_closed,
    }
  }
  if (!conv.turn || conv.turn.status !== 'deadline') {
    return {
      ok: false,
      status: 409,
      code: 'nothing_to_continue',
      message: ERROR_KO.nothing_to_continue,
    }
  }
  if (conv.promptHash !== PROMPT_HASH) return closeConversation(conv, 'prompt_changed', now)
  if (conv.toolRun?.state === 'running') settleOpenToolRun(conv, 'continue')
  conv.turn = { ...conv.turn, status: 'running', factsDue: true }
  await clearStopFlag(conv.id).catch(() => undefined)
  const r = await saveConversation(conv, now)
  if (r !== 'ok') return saveFailure(r)
  return { ok: true }
}

// ---------------------------------------------------------------------------
// 루프

export interface AgentRunContext {
  actor: AuditActor
  /** 절대 ms — 이 뒤엔 모델 호출을 시작하지 않는다(라우트 시작 + 280초) */
  deadlineMs: number
  emit: EmitFn
  maxSteps?: number
  now?: () => Date
}

class RevMismatch extends Error {
  constructor() {
    super('conversation_rev_mismatch')
  }
}

interface RunState {
  conv: StoredConversation
  ctx: AgentRunContext
  maxSteps: number
  ended: boolean
}

const nowOf = (s: RunState) => (s.ctx.now ? s.ctx.now() : new Date())

function safeEmit(s: RunState, e: Parameters<EmitFn>[0]): void {
  try {
    s.ctx.emit(e)
  } catch {
    /* 스트림 쓰기 실패는 루프를 멈추지 않는다 */
  }
}

/** 저장 — rev 불일치면 턴을 즉시 중단(아무것도 더 쓰지 않는다). */
async function persist(s: RunState): Promise<SaveResult> {
  const r = await saveConversation(s.conv, nowOf(s))
  if (r === 'rev_mismatch') throw new RevMismatch()
  return r
}

function turnId(s: RunState): string {
  return s.conv.turn?.id ?? 't_unknown'
}

function pushNotice(s: RunState, code: AgentNoticeCode): void {
  const messageKo = noticeMessageKo(code, s.maxSteps)
  s.conv.view = pushViewItems(s.conv.view, {
    kind: 'notice',
    id: newViewItemId(),
    code,
    messageKo,
    at: nowOf(s).toISOString(),
  })
  safeEmit(s, { event: 'notice', data: { turnId: turnId(s), code, messageKo } })
}

function emitError(s: RunState, code: AgentErrorCode, retryable: boolean): void {
  safeEmit(s, {
    event: 'error',
    data: { turnId: s.conv.turn?.id ?? null, code, messageKo: ERROR_KO[code], retryable },
  })
}

async function endTurn(s: RunState, status: AgentTurnStatus): Promise<void> {
  if (s.ended) return
  s.ended = true
  const turn = s.conv.turn
  const at = nowOf(s).toISOString()
  if (turn) {
    s.conv.turn = { ...turn, status }
    s.conv.view = pushViewItems(s.conv.view, {
      kind: 'turn_end',
      id: newViewItemId(),
      turnId: turn.id,
      status,
      steps: turn.calls,
      usd: Math.round(turn.usd * 10000) / 10000,
      at,
    })
  }
  try {
    await persist(s)
  } catch (error) {
    logger.error('[social/agent] final write failed', {
      id: s.conv.id,
      error: error instanceof Error ? error.message : 'unknown',
    })
  }
  await upsertConversationIndex(s.conv).catch(() => false)
  safeEmit(s, {
    event: 'done',
    data: {
      turnId: turnId(s),
      status,
      steps: turn?.calls ?? 0,
      turnUsd: Math.round((turn?.usd ?? 0) * 10000) / 10000,
    },
  })
  logger.info('[social/agent] turn end', {
    id: s.conv.id,
    turnId: turnId(s),
    status,
    steps: turn?.calls ?? 0,
    usd: turn?.usd ?? 0,
  })
}

async function endWithDeadline(s: RunState): Promise<void> {
  // 아직 결과가 없는 도구만 — 실행 도중 미뤄졌으면 앞서 끝난 도구는 빼고 센다.
  const staged = s.conv.staged ?? []
  const pending =
    s.conv.toolRun && s.conv.toolRun.state === 'not_started'
      ? s.conv.toolRun.ids.filter(
          (id) => !staged.some((b) => isToolResult(b) && b.tool_use_id === id)
        ).length
      : 0
  safeEmit(s, {
    event: 'deadline',
    data: { turnId: turnId(s), canContinue: true, pendingTools: pending, messageKo: DEADLINE_KO },
  })
  await endTurn(s, 'deadline')
}

function modelFailureCode(
  reason: string,
  detail?: string
): { code: AgentErrorCode; retryable: boolean } {
  switch (reason) {
    case 'agent_daily_cap':
      return { code: 'agent_daily_cap', retryable: false }
    case 'agent_monthly_cap':
      return { code: 'agent_monthly_cap', retryable: false }
    case 'conversation_too_large':
      return { code: 'conversation_too_large', retryable: false }
    case 'budget':
      return { code: 'budget', retryable: true }
    case 'disabled':
      return detail === 'kill_switch'
        ? { code: 'claude_unavailable', retryable: false }
        : { code: 'budget_off', retryable: false }
    case 'unavailable':
      return { code: 'claude_unavailable', retryable: false }
    default:
      return { code: 'claude_error', retryable: true }
  }
}

/**
 * 이 대화가 신뢰 못 할 남의 텍스트를 읽었는가 — 히스토리(append-only)에 TAINTING_TOOLS
 * (list_flagged_comments · draft_human_comments) tool_use 가 한 번이라도 있으면 true.
 * 같은 응답 안의 병렬 호출도 포함한다(지금 실행 중인 assistant 메시지가 이미 messages 에
 * 있다). 한 번 오염되면 그 대화는 끝까지 오염 — 공개 글 도구는 새 대화에서.
 */
export function conversationSawUntrusted(messages: readonly ClaudeMessageParam[]): boolean {
  return messages.some(
    (m) =>
      m.role === 'assistant' &&
      Array.isArray(m.content) &&
      m.content.some((b) => isToolUse(b) && isAgentToolName(b.name) && TAINTING_TOOLS.has(b.name))
  )
}

function signatureFreeJson(v: unknown): string {
  return JSON.stringify(v, (k, val) => (k === 'signature' ? undefined : val))
}

/** 도구 블록들을 순서대로 실행 — 결과는 전부 staged 에(한 user 메시지), 하나도 버리지 않는다. */
async function runTools(s: RunState, step: number): Promise<'done' | 'deadline'> {
  const conv = s.conv
  const run = conv.toolRun
  if (!run) return 'done'
  const assistant = conv.messages[run.assistantIndex]
  const blocks =
    assistant && Array.isArray(assistant.content) ? assistant.content.filter(isToolUse) : []
  const byId = new Map(blocks.map((b) => [b.id, b]))
  conv.toolRun = { ...run, state: 'running' }
  conv.staged = conv.staged ?? []
  await persist(s)
  const untrustedSeen = conversationSawUntrusted(conv.messages)

  for (let i = 0; i < run.ids.length; i++) {
    const id = run.ids[i]
    if ((conv.staged ?? []).some((b) => isToolResult(b) && b.tool_use_id === id)) continue
    const block = byId.get(id)
    const name = block?.name ?? 'unknown'
    const at = nowOf(s).toISOString()
    let content: string
    let ok = false
    let summaryKo: string
    let errorCode: string | null = null
    let card: PublishCard | undefined
    let wrote = false

    if (!block) {
      errorCode = 'unknown_tool'
      content = errorToolResultJson('unknown_tool', 'Unknown tool call.')
      summaryKo = toolErrorSummaryKo(errorCode)
    } else if (i >= MAX_TOOLS_PER_STEP) {
      errorCode = 'too_many_calls'
      content = errorToolResultJson(
        'too_many_calls',
        `At most ${MAX_TOOLS_PER_STEP} tool calls run per step; repeat the rest in the next step.`
      )
      summaryKo = toolErrorSummaryKo(errorCode)
    } else if (!isAgentToolName(block.name)) {
      errorCode = 'unknown_tool'
      content = errorToolResultJson(
        'unknown_tool',
        `There is no tool named ${JSON.stringify(block.name).slice(0, 80)}.`
      )
      summaryKo = toolErrorSummaryKo(errorCode)
    } else {
      const toolName: AgentToolName = block.name
      const handlerCtx = {
        actor: s.ctx.actor,
        conversationId: conv.id,
        turnId: turnId(s),
        toolUseId: id,
        cardIds: conv.cardIds,
        deadlineMs: s.ctx.deadlineMs,
        untrustedSeen,
        ...(s.ctx.now ? { now: s.ctx.now } : {}),
      }
      const parsed = AGENT_TOOL_SCHEMAS[toolName].safeParse(block.input)
      if (!parsed.success) {
        errorCode = 'invalid_input'
        const issues = zodIssuePaths(parsed.error)
        content = errorToolResultJson(
          'invalid_input',
          'The input does not match the tool schema.',
          { issues }
        )
        summaryKo = toolErrorSummaryKo(errorCode)
        if (AUDITED_TOOLS.has(toolName)) {
          await auditWriteTool(toolName, block.input, null, handlerCtx, 'invalid_input')
        }
      } else {
        try {
          const r = await runToolHandler(toolName, parsed.data as never, handlerCtx)
          if (!r.ok && r.code === 'deadline' && REPLAY_ON_DEADLINE_TOOLS.has(toolName)) {
            // 남은 시간이 모자라 아무것도 하지 않았다 — 결과를 남기지 않고 이 도구부터 다시 대기.
            conv.toolRun = { ...run, state: 'not_started' }
            await persist(s)
            return 'deadline'
          }
          content = encodeToolResult(r)
          ok = r.ok
          summaryKo =
            r.summaryKo ?? (r.ok ? toolLabelKo(toolName) : toolErrorSummaryKo(r.code, r.details))
          errorCode = r.ok ? null : r.code
          if (r.ok && r.card) card = r.card
        } catch (error) {
          logger.error('[social/agent] tool threw', {
            name: toolName,
            error: error instanceof Error ? error.message : 'unknown',
          })
          errorCode = 'internal'
          content = errorToolResultJson('internal', 'The tool failed on the server.')
          summaryKo = toolErrorSummaryKo(errorCode)
        }
        wrote = AUDITED_TOOLS.has(toolName)
      }
    }

    conv.staged = [...(conv.staged ?? []), toolResult(id, content, !ok)]
    const item: AgentViewItem = {
      kind: 'tool',
      id: newViewItemId(),
      name,
      labelKo: toolLabelKo(name),
      ok,
      summaryKo,
      errorCode,
      at,
      turnId: turnId(s),
      step,
    }
    conv.view = pushViewItems(conv.view, item)
    if (card) {
      if (!conv.cardIds.includes(card.cardId)) {
        conv.cardIds = [...conv.cardIds, card.cardId].slice(-CARD_IDS_MAX)
      }
      conv.view = pushViewItems(conv.view, {
        kind: 'card',
        id: newViewItemId(),
        cardId: card.cardId,
        at,
      })
    }
    // 쓰기 도구는 끝날 때마다 저장 — 쓰기 뒤 서버가 죽어도 조용히 다시 실행되지 않게.
    if (wrote) await persist(s)
    safeEmit(s, {
      event: 'tool_result',
      data: { turnId: turnId(s), step, toolUseId: id, name, ok, summaryKo, errorCode },
    })
    if (card) {
      const [view] = await cardViews([card], nowOf(s))
      if (view) safeEmit(s, { event: 'confirm_card', data: { card: view } })
    }
  }

  conv.toolRun = null
  await persist(s)
  return 'done'
}

function emitToolCalls(s: RunState, blocks: ToolUseBlock[], step: number): void {
  for (const b of blocks) {
    safeEmit(s, {
      event: 'tool_call',
      data: {
        turnId: turnId(s),
        step,
        toolUseId: b.id,
        name: b.name,
        labelKo: toolLabelKo(b.name),
        inputSummary: toolInputSummary(b.name, b.input),
      },
    })
  }
}

/**
 * 대기 중(not_started)인 도구 — generate_drafts 는 GENERATE_MIN_WINDOW_MS, 초안 도우미는
 * HELPER_MIN_WINDOW_MS, edit_draft 는 EDIT_MIN_WINDOW_MS 가 남아야 실행한다(아니면 continue 로).
 * 실행 도중 edit_draft 가 'deadline' 으로 끝나도 같은 결말이다.
 */
async function maybeRunPendingTools(
  s: RunState,
  step: number
): Promise<'ran' | 'deadline' | 'stopped'> {
  const run = s.conv.toolRun
  if (!run || run.state !== 'not_started') return 'ran'
  const assistant = s.conv.messages[run.assistantIndex]
  const blocks =
    assistant && Array.isArray(assistant.content) ? assistant.content.filter(isToolUse) : []
  if (await readStopFlag(s.conv.id)) {
    s.conv.toolRun = { ...run, state: 'not_run', notRunReason: 'stopped' }
    await persist(s)
    return 'stopped'
  }
  const hasGenerate = blocks.some((b) => b.name === 'generate_drafts')
  if (hasGenerate && s.ctx.deadlineMs - Date.now() < GENERATE_MIN_WINDOW_MS) return 'deadline'
  const hasHelper = blocks.some((b) => isAgentToolName(b.name) && HELPER_LLM_TOOLS.has(b.name))
  if (hasHelper && s.ctx.deadlineMs - Date.now() < HELPER_MIN_WINDOW_MS) return 'deadline'
  const hasEdit = blocks.some((b) => b.name === 'edit_draft')
  if (hasEdit && s.ctx.deadlineMs - Date.now() < EDIT_MIN_WINDOW_MS) return 'deadline'
  return (await runTools(s, step)) === 'deadline' ? 'deadline' : 'ran'
}

/**
 * 턴 실행 — begin*Turn 이 저장한 뒤 SSE 스트림 안에서 부른다. 예외를 밖으로 던지지 않는다.
 */
export async function runAgentTurn(
  conv: StoredConversation,
  ctx: AgentRunContext,
  kind: 'message' | 'continue'
): Promise<AgentTurnStatus> {
  const s: RunState = { conv, ctx, maxSteps: ctx.maxSteps ?? agentMaxSteps(), ended: false }
  safeEmit(s, {
    event: 'turn_started',
    data: { conversationId: conv.id, turnId: turnId(s), kind, at: nowOf(s).toISOString() },
  })
  try {
    return await loop(s, kind)
  } catch (error) {
    if (error instanceof RevMismatch) {
      // 다른 쓰기가 끼어들었다 — 아무것도 더 쓰지 않는다.
      s.ended = true
      emitError(s, 'internal', false)
      safeEmit(s, {
        event: 'done',
        data: {
          turnId: turnId(s),
          status: 'error',
          steps: conv.turn?.calls ?? 0,
          turnUsd: conv.turn?.usd ?? 0,
        },
      })
      return 'error'
    }
    logger.error('[social/agent] turn failed', {
      id: conv.id,
      error: error instanceof Error ? error.message : 'unknown',
    })
    emitError(s, 'internal', true)
    await endTurn(s, 'error').catch(() => undefined)
    return 'error'
  }
}

async function loop(s: RunState, kind: 'message' | 'continue'): Promise<AgentTurnStatus> {
  const conv = s.conv
  if (!conv.turn) throw new Error('turn_missing')

  if (kind === 'continue' && conv.toolRun?.state === 'not_started') {
    const r = await maybeRunPendingTools(s, conv.turn.calls)
    if (r === 'stopped') {
      pushNotice(s, 'stopped')
      await endTurn(s, 'stopped')
      return 'stopped'
    }
    if (r === 'deadline') {
      await endWithDeadline(s)
      return 'deadline'
    }
  }

  for (;;) {
    const turn: TurnState | null = conv.turn
    if (!turn) throw new Error('turn_missing')

    // 1. 중지
    if (await readStopFlag(conv.id)) {
      if (conv.toolRun?.state === 'not_started') {
        conv.toolRun = { ...conv.toolRun, state: 'not_run', notRunReason: 'stopped' }
      }
      await clearStopFlag(conv.id).catch(() => undefined)
      pushNotice(s, 'stopped')
      await endTurn(s, 'stopped')
      return 'stopped'
    }
    // 2. 단계 상한
    if (turn.calls >= s.maxSteps) {
      pushNotice(s, 'max_steps')
      await endTurn(s, 'max_steps')
      return 'max_steps'
    }
    // 3. 마감 — 한 단계가 들어갈 창이 없으면 시작하지 않고 [이어서 진행] 으로.
    if (s.ctx.deadlineMs - Date.now() < AGENT_MIN_STEP_WINDOW_MS) {
      await endWithDeadline(s)
      return 'deadline'
    }
    // 크기 하드 상한 (900KB)
    if (exceedsHardCap(conv)) {
      conv.closed = 'size_cap'
      pushNotice(s, 'size_cap')
      await endTurn(s, 'complete')
      return 'complete'
    }

    // 4. 요청 만들기
    const staged = conv.staged ?? []
    if (staged.length === 0) throw new Error('staged_empty')
    const factsText = turn.factsDue
      ? await buildTurnFacts({
          now: nowOf(s),
          cardIds: conv.cardIds,
          lastFactsAt: conv.lastFactsAt,
          stepsLeft: s.maxSteps - turn.calls,
        })
      : null
    const userMsg: ClaudeMessageParam = { role: 'user', content: staged }
    const factsMsg: ClaudeMessageParam | null = factsText
      ? { role: 'system', content: factsText }
      : null
    const requestMessages = withCacheBreakpoint([
      ...conv.messages,
      userMsg,
      ...(factsMsg ? [factsMsg] : []),
    ])
    const system = systemBlocks()

    // 5. 단계 시작
    const step: number = turn.calls + 1
    conv.turn = { ...turn, calls: step }
    safeEmit(s, { event: 'step_started', data: { turnId: turn.id, step, maxSteps: s.maxSteps } })

    // 6. 모델 호출 (예약 → 호출 → 정산은 llm.ts)
    const result = await callSocialAgentModel({
      system,
      tools: AGENT_TOOLS,
      messages: requestMessages,
      deadlineMs: s.ctx.deadlineMs,
      estimate: {
        requestText: signatureFreeJson({ system, tools: AGENT_TOOLS, messages: requestMessages }),
        newText: JSON.stringify(staged) + (factsText ?? ''),
        lastUsage: conv.lastUsage,
      },
      label: 'social-agent',
    })
    if (!result.ok) {
      // 장부가 남긴 금액(보냈는데 결과를 못 받은 호출의 추정치)도 보이게 합계·cost 이벤트에.
      if (result.usd > 0) {
        const failedTurnUsd = (conv.turn?.usd ?? 0) + result.usd
        conv.turn = { ...conv.turn!, usd: failedTurnUsd }
        conv.totals = { ...conv.totals, usd: conv.totals.usd + result.usd }
        safeEmit(s, {
          event: 'cost',
          data: {
            turnId: turn.id,
            step,
            usd: result.usd,
            turnUsd: failedTurnUsd,
            agentTodayUsd: null,
            agentDailyCapUsd: null,
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            model: null,
            fallback: false,
          },
        })
      }
      if (result.reason === 'deadline') {
        await endWithDeadline(s)
        return 'deadline'
      }
      const { code, retryable } = modelFailureCode(result.reason, result.detail)
      emitError(s, code, retryable)
      await endTurn(s, 'error')
      return 'error'
    }

    // 7. 비용
    const usage = result.usage
    const turnUsd: number = (conv.turn?.usd ?? 0) + result.usd
    safeEmit(s, {
      event: 'cost',
      data: {
        turnId: turn.id,
        step,
        usd: result.usd,
        turnUsd,
        agentTodayUsd: result.agent.todayUsd,
        agentDailyCapUsd: result.agent.dailyCapUsd,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cacheReadTokens: usage.cacheReadTokens,
        cacheWriteTokens: usage.cacheCreationTokens,
        model: result.model,
        fallback: result.fallbackRan,
      },
    })
    conv.turn = { ...conv.turn!, usd: turnUsd }
    conv.totals = { ...conv.totals, usd: conv.totals.usd + result.usd }

    // 8a. 거절 — 출력 전이든 중간이든, 받은 내용은 히스토리에 붙이지 않고 보여주지도 않는다.
    //     거절된 입력(staged)도 다음 요청에 다시 실리지 않게 정리한다(withholdRefusedInput).
    //     이 교환에서 messages 에 들어간 것이 없으니 히스토리 편집이 아니다.
    if (result.stopReason === 'refusal') {
      withholdRefusedInput(conv)
      pushNotice(s, 'refusal')
      await endTurn(s, 'refusal')
      return 'refusal'
    }

    // 8b. 빈 응답 — 아무것도 붙이지 않는다(staged 유지).
    if (result.content.length === 0) {
      pushNotice(s, 'empty_reply')
      await endTurn(s, 'complete')
      return 'complete'
    }

    // 9. 교환 저장 — user(staged) → (facts) → assistant(받은 그대로) 를 한 번에.
    const at = nowOf(s).toISOString()
    conv.messages = [
      ...conv.messages,
      userMsg,
      ...(factsMsg ? [factsMsg] : []),
      {
        role: 'assistant',
        content: result.content,
      },
    ]
    conv.staged = null
    conv.turn = { ...conv.turn!, factsDue: false }
    if (factsMsg) conv.lastFactsAt = at
    conv.lastUsage = {
      inputTotal: usage.inputTokens + usage.cacheReadTokens + usage.cacheCreationTokens,
      output: usage.outputTokens,
    }
    const texts: Array<{ itemId: string; text: string }> = []
    for (const b of result.content) {
      const t = textOf(b)
      if (t && t.trim()) {
        const itemId = newViewItemId()
        texts.push({ itemId, text: t })
        conv.view = pushViewItems(conv.view, {
          kind: 'assistant',
          id: itemId,
          text: t,
          at,
          turnId: turn.id,
          step,
        })
      }
    }
    const toolUses = result.content.filter(isToolUse)
    const assistantIndex = conv.messages.length - 1
    const stop = result.stopReason

    // 10. stop_reason 분기 — 저장은 분기 결과까지 담아 한 번. (refusal 은 8a 에서 끝났다)
    if (stop === 'max_tokens') {
      if (toolUses.length > 0) {
        conv.toolRun = {
          assistantIndex,
          ids: toolUses.map((b) => b.id),
          state: 'not_run',
          notRunReason: stop,
        }
      }
    } else if (stop === 'tool_use' && toolUses.length > 0) {
      conv.toolRun = { assistantIndex, ids: toolUses.map((b) => b.id), state: 'not_started' }
    }
    const saved = await persist(s)
    if (saved !== 'ok') {
      emitError(s, 'redis_unavailable', true)
      s.ended = true
      safeEmit(s, {
        event: 'done',
        data: { turnId: turn.id, status: 'error', steps: step, turnUsd },
      })
      return 'error'
    }
    for (const t of texts) {
      safeEmit(s, {
        event: 'assistant_text',
        data: { turnId: turn.id, step, itemId: t.itemId, text: t.text },
      })
    }

    if (stop === 'max_tokens') {
      pushNotice(s, 'max_tokens')
      await endTurn(s, 'max_tokens')
      return 'max_tokens'
    }
    if (stop === 'end_turn' || stop === 'stop_sequence') {
      await endTurn(s, 'complete')
      return 'complete'
    }
    if (stop !== 'tool_use' || toolUses.length === 0) {
      pushNotice(s, 'empty_reply')
      await endTurn(s, 'complete')
      return 'complete'
    }

    // 11. 도구
    emitToolCalls(s, toolUses, step)
    const r = await maybeRunPendingTools(s, step)
    if (r === 'stopped') {
      pushNotice(s, 'stopped')
      await clearStopFlag(conv.id).catch(() => undefined)
      await endTurn(s, 'stopped')
      return 'stopped'
    }
    if (r === 'deadline') {
      await endWithDeadline(s)
      return 'deadline'
    }
  }
}

// ---------------------------------------------------------------------------
// 대화 상세 (GET)

export async function buildConversationDetail(
  conv: StoredConversation,
  locked: boolean | null,
  now: Date = new Date()
): Promise<ConversationDetail> {
  const loaded = await loadCards(conv.cardIds)
  const cards = loaded.ok ? loaded.cards.filter((c): c is PublishCard => !!c) : []
  // running = 실행 락이 있다. 락을 못 읽으면 저장된 턴 상태로 짐작한다. 락 없이 'running' 으로
  // 남은 턴은 함수가 죽은 것 — 다음 메시지가 미완 도구를 is_error 로 정리한다(idle).
  const running = locked === null ? conv.turn?.status === 'running' : locked
  const state: ConversationDetail['conversation']['state'] = running
    ? 'running'
    : conv.turn?.status === 'deadline' && !conv.closed
      ? 'can_continue'
      : 'idle'
  return {
    conversation: { ...toConversationSummary(conv), state, maxSteps: agentMaxSteps() },
    items: conv.view,
    cards: await cardViews(cards, now),
  }
}

// ---------------------------------------------------------------------------
// 라우트 진입 (messages / continue)

/** 값싼 사전 검사 (조언용 — 진짜 관문은 장부 예약). */
export async function agentPreflight(): Promise<
  { ok: true; budget: SocialBudget } | { ok: false; status: 503; code: AgentErrorCode }
> {
  if (!agentEnabled()) return { ok: false, status: 503, code: 'agent_off' }
  if (!socialClaudeConfigured()) return { ok: false, status: 503, code: 'claude_unavailable' }
  let budget: SocialBudget
  try {
    budget = await getSocialBudget()
  } catch {
    return { ok: false, status: 503, code: 'budget_off' }
  }
  const allowed = budget.agent.allowed
  const reason: string = budget.agent.reason
  if (allowed) return { ok: true, budget }
  const code: AgentErrorCode =
    reason === 'daily_cap'
      ? 'agent_daily_cap'
      : reason === 'monthly_cap'
        ? 'agent_monthly_cap'
        : reason === 'cap_zero'
          ? 'agent_off'
          : 'budget_off'
  return { ok: false, status: 503, code }
}

/**
 * 다음 단계의 예약 추정치가 오늘 에이전트 한도에 들어가는가 — 턴을 열기(staged 에 붙이고 턴을
 * 세기) *전에* 본다. 안 들어가면 conversation_too_large(새 대화) 또는 agent_daily_cap(내일).
 */
export function nextStepFit(
  conv: StoredConversation,
  newText: string,
  budget: SocialBudget
): 'ok' | 'conversation_too_large' | 'agent_daily_cap' {
  const system = systemBlocks()
  const pendingUser = [...(conv.staged ?? []), { type: 'text', text: newText }]
  const estimateUsd = estimateSocialAgentUsd({
    requestText: conv.lastUsage
      ? ''
      : signatureFreeJson({
          system,
          tools: AGENT_TOOLS,
          messages: [...conv.messages, { role: 'user', content: pendingUser }],
        }) + FACTS_ALLOWANCE_TEXT,
    newText: JSON.stringify(pendingUser) + FACTS_ALLOWANCE_TEXT,
    lastUsage: conv.lastUsage,
  })
  return agentStepFit({
    estimateUsd,
    freshEstimateUsd: freshConversationEstimateUsd(system, AGENT_TOOLS),
    dailyCapUsd: budget.agent.dailyCapUsd,
    todayUsd: budget.agent.todayUsd,
  })
}

/**
 * 락 → 읽기 → (크기 판정) → 턴 시작(저장) → SSE 스트림 안에서 루프. 스트림 전 실패는 JSON.
 * 락은 스트림이 끝날 때(또는 스트림 전 실패 때) 푼다.
 */
export async function startAgentTurnResponse(input: {
  conversationId: string
  kind: 'message' | 'continue'
  message?: { text: string; clientMessageId: string }
  actor: AuditActor
  routeStartMs: number
}): Promise<Response> {
  const id = input.conversationId
  if (!isConversationId(id)) return agentJsonError(404, 'not_found', ERROR_KO.not_found)
  const pre = await agentPreflight()
  if (!pre.ok) return agentJsonError(pre.status, pre.code, ERROR_KO[pre.code])

  const lock = await acquireConversationLock(id, randomUUID())
  if (lock === false) return agentJsonError(409, 'busy', ERROR_KO.busy)
  if (lock === null) return agentJsonError(503, 'redis_unavailable', ERROR_KO.redis_unavailable)

  let handedOff = false
  try {
    const loaded = await loadConversation(id)
    if (!loaded.ok) return agentJsonError(503, 'redis_unavailable', ERROR_KO.redis_unavailable)
    const conv = loaded.conv
    if (!conv) return agentJsonError(404, 'not_found', ERROR_KO.not_found)
    if (!conv.closed) {
      const fit = nextStepFit(conv, input.message?.text ?? '', pre.budget)
      if (fit !== 'ok') return agentJsonError(409, fit, ERROR_KO[fit])
    }
    const begun =
      input.kind === 'message' && input.message
        ? await beginMessageTurn(conv, input.message)
        : await beginContinueTurn(conv)
    if (!begun.ok) return agentJsonError(begun.status, begun.code, begun.message)

    handedOff = true
    return createAgentSseResponse(async (emit) => {
      try {
        await runAgentTurn(
          conv,
          { actor: input.actor, deadlineMs: input.routeStartMs + ROUTE_BUDGET_MS, emit },
          input.kind
        )
      } finally {
        await releaseConversationLock(id).catch(() => undefined)
      }
    })
  } finally {
    if (!handedOff) await releaseConversationLock(id).catch(() => undefined)
  }
}
