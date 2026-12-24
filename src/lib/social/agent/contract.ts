// 소셜 에이전트 — 서버 라우트와 어드민 UI 사이의 계약. 타입·상수만 (어떤 모듈도 import 하지 않는다).

export type AgentToolName =
  | 'boost_pick'
  | 'draft_creator_outreach'
  | 'draft_human_comments'
  | 'edit_draft'
  | 'generate_drafts'
  | 'get_draft'
  | 'get_insights'
  | 'get_playbook'
  | 'get_schedule'
  | 'get_spend'
  | 'get_status'
  | 'list_drafts'
  | 'list_flagged_comments'
  | 'pause'
  | 'request_publish_now'
  | 'restore_draft'
  | 'resume'
  | 'set_direction'
  | 'skip_draft'

export type PauseScope = 'all' | 'threads' | 'instagram' | 'replies' | 'drafts'
export type PauseTarget = 'threads' | 'instagram' | 'replies' | 'drafts'

export interface PauseFlagView {
  scope: PauseScope
  until: string | null
  reason: string
  setBy: string
  via: 'button' | 'agent'
  setAt: string
}
export interface PauseStateView {
  readable: boolean
  flags: Partial<Record<PauseScope, PauseFlagView>>
  effective: Record<
    PauseTarget,
    { paused: boolean; by: PauseScope | 'unknown' | null; until: string | null }
  >
}
export interface DirectionView {
  text: string
  focusCategories: string[]
  until: string
  setBy: string
  via: 'button' | 'agent'
  setAt: string
}
export interface AgentBudgetView {
  mode: 'full' | 'lean' | 'off'
  reason: string
  monthSpentUsd: number
  monthBudgetUsd: number
  agentTodayUsd: number
  agentDailyCapUsd: number
  agentMonthUsd: number
  agentMonthlyCapUsd: number
  agentAllowed: boolean
  agentBlockReason: 'ok' | 'mode_off' | 'daily_cap' | 'monthly_cap' | 'cap_zero'
}
export type PublishCardStatus =
  | 'pending'
  | 'published'
  | 'partial'
  | 'failed'
  | 'cancelled'
  | 'expired'
export interface PublishCardView {
  cardId: string
  conversationId: string
  draftId: string
  date: string
  platforms: Array<'threads' | 'instagram'>
  hook: string
  preview: { threads?: string; instagram?: string; imageUrl?: string }
  status: PublishCardStatus
  createdAt: string
  expiresAt: string
  createdBy: string
  pausedWarning: string | null
  results?: Array<{
    platform: 'threads' | 'instagram'
    ok: boolean
    url?: string
    error?: string
    skipped?: string
    uncertain?: boolean
  }>
  handledBy?: string
  handledAt?: string
}
export type AgentTurnStatus =
  | 'complete'
  | 'deadline'
  | 'stopped'
  | 'refusal'
  | 'max_tokens'
  | 'max_steps'
  | 'error'
export type AgentNoticeCode =
  | 'refusal'
  | 'max_tokens'
  | 'max_steps'
  | 'stopped'
  | 'empty_reply'
  | 'size_cap'
export type AgentErrorCode =
  | 'agent_off'
  | 'budget_off'
  | 'agent_daily_cap'
  | 'agent_monthly_cap'
  | 'budget'
  | 'claude_unavailable'
  | 'claude_error'
  | 'redis_unavailable'
  | 'busy'
  | 'conversation_closed'
  | 'duplicate'
  | 'not_found'
  | 'nothing_to_continue'
  | 'conversation_too_large'
  | 'internal'

export type AgentViewItem =
  | { kind: 'user'; id: string; text: string; at: string }
  | { kind: 'assistant'; id: string; text: string; at: string; turnId: string; step: number }
  | {
      kind: 'tool'
      id: string
      name: string
      labelKo: string
      ok: boolean | null
      summaryKo: string
      errorCode: string | null
      at: string
      turnId: string
      step: number
    }
  | { kind: 'card'; id: string; cardId: string; at: string }
  | { kind: 'notice'; id: string; code: AgentNoticeCode; messageKo: string; at: string }
  | {
      kind: 'turn_end'
      id: string
      turnId: string
      status: AgentTurnStatus
      steps: number
      usd: number
      at: string
    }

export interface ConversationSummary {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  closed: null | 'size_cap' | 'prompt_changed'
  turns: number
  totalUsd: number
}
export interface ConversationDetail {
  conversation: ConversationSummary & {
    state: 'idle' | 'running' | 'can_continue'
    maxSteps: number
  }
  items: AgentViewItem[]
  cards: PublishCardView[]
}
export interface AgentActionView {
  at: string
  adminEmail: string
  action: string
  targetId: string | null
  via: 'agent' | 'button'
  success: boolean
  summaryKo: string
}
export interface AgentBootstrap {
  agent: {
    enabled: boolean
    reason: 'ok' | 'agent_off' | 'claude_unavailable' | AgentBudgetView['agentBlockReason']
  }
  budget: AgentBudgetView
  pause: PauseStateView
  direction: DirectionView | null
  conversations: ConversationSummary[]
  recentActions: AgentActionView[]
  pendingCards: PublishCardView[]
}

export type AgentSseEvent =
  | {
      event: 'turn_started'
      data: { conversationId: string; turnId: string; kind: 'message' | 'continue'; at: string }
    }
  | { event: 'step_started'; data: { turnId: string; step: number; maxSteps: number } }
  | {
      event: 'assistant_text'
      data: { turnId: string; step: number; itemId: string; text: string }
    }
  | {
      event: 'tool_call'
      data: {
        turnId: string
        step: number
        toolUseId: string
        name: string
        labelKo: string
        inputSummary: Record<string, string | number | boolean | null | string[]>
      }
    }
  | {
      event: 'tool_result'
      data: {
        turnId: string
        step: number
        toolUseId: string
        name: string
        ok: boolean
        summaryKo: string
        errorCode: string | null
      }
    }
  | { event: 'confirm_card'; data: { card: PublishCardView } }
  | {
      event: 'cost'
      data: {
        turnId: string
        step: number
        usd: number
        turnUsd: number
        /** null = 실패한 호출(장부가 추정치를 남김) — 예산 스냅샷 없음 */
        agentTodayUsd: number | null
        agentDailyCapUsd: number | null
        inputTokens: number
        outputTokens: number
        cacheReadTokens: number
        cacheWriteTokens: number
        model: string | null
        fallback: boolean
      }
    }
  | { event: 'notice'; data: { turnId: string; code: AgentNoticeCode; messageKo: string } }
  | {
      event: 'error'
      data: { turnId: string | null; code: AgentErrorCode; messageKo: string; retryable: boolean }
    }
  | {
      event: 'deadline'
      data: { turnId: string; canContinue: true; pendingTools: number; messageKo: string }
    }
  | {
      event: 'done'
      data: { turnId: string; status: AgentTurnStatus; steps: number; turnUsd: number }
    }

export const AGENT_TOOL_LABEL_KO: Record<AgentToolName, string> = {
  boost_pick: '광고 후보 추천',
  draft_creator_outreach: '크리에이터 DM 초안',
  draft_human_comments: '댓글 초안 (직접 올리기)',
  edit_draft: '초안 수정',
  generate_drafts: '초안 추가 생성',
  get_draft: '초안 보기',
  get_insights: '성과 분석',
  get_playbook: '지난 글에서 배운 점',
  get_schedule: '게시 일정',
  get_spend: '예산 확인',
  get_status: '현황 확인',
  list_drafts: '초안 목록',
  list_flagged_comments: '확인 필요 댓글',
  pause: '일시정지',
  request_publish_now: '게시 확인 카드',
  restore_draft: '초안 되살리기',
  resume: '재개',
  set_direction: '이번 주 방향',
  skip_draft: '초안 건너뛰기',
}
