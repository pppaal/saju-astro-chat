// src/app/api/admin/social/agent/route.ts
//
// 소셜 에이전트 부트스트랩 — 에이전트 사용 가능 여부(+이유), 예산, 일시정지, 이번 주 방향,
// 대화 목록(≤30), 최근 감사 기록(≤20), 대기 중인 게시 확인 카드. 읽기 전용.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { listRecentAgentActions } from '@/lib/social/agent/audit'
import { cardViews, listPendingCards } from '@/lib/social/agent/cards'
import type { AgentBootstrap } from '@/lib/social/agent/contract'
import { agentEnabled } from '@/lib/social/agent/loop'
import { listConversations } from '@/lib/social/agent/store'
import { toAgentBudgetView } from '@/lib/social/agent/view'
import { getDirection, toDirectionView } from '@/lib/social/direction'
import { socialClaudeConfigured } from '@/lib/social/llm'
import { readPauseState, toPauseStateView } from '@/lib/social/pause'
import { getSocialBudget, socialBudgetUsd, type SocialBudget } from '@/lib/social/spend'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function safe<T>(what: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    logger.warn('[admin/social/agent] section unavailable', {
      section: what,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return fallback
  }
}

function unknownBudget(): SocialBudget {
  return {
    month: '',
    spentUsd: 0,
    budgetUsd: socialBudgetUsd(),
    mode: 'off',
    todaySpentUsd: 0,
    paceUsd: 0,
    byKind: { draft: 0, judge: 0, safety: 0, reply: 0, learn: 0, visual: 0, look: 0, agent: 0 },
    ledger: 'unavailable',
    reason: 'status_unavailable',
    agent: {
      todayUsd: 0,
      dailyCapUsd: 0,
      monthUsd: 0,
      monthlyCapUsd: 0,
      allowed: false,
      reason: 'mode_off',
    },
  }
}

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    const now = new Date()
    const [budget, pause, direction, conversations, recentActions, pending] = await Promise.all([
      safe('budget', () => getSocialBudget(now), unknownBudget()),
      safe(
        'pause',
        async () => toPauseStateView(await readPauseState(now)),
        toPauseStateView({ readable: false })
      ),
      safe('direction', async () => toDirectionView(await getDirection(now)), null),
      safe('conversations', () => listConversations(), []),
      safe('recentActions', () => listRecentAgentActions(20), []),
      safe('pendingCards', () => listPendingCards(now), []),
    ])
    const reason: AgentBootstrap['agent']['reason'] = !agentEnabled()
      ? 'agent_off'
      : !socialClaudeConfigured()
        ? 'claude_unavailable'
        : budget.agent.allowed
          ? 'ok'
          : budget.agent.reason
    const body: AgentBootstrap = {
      agent: { enabled: reason === 'ok', reason },
      budget: toAgentBudgetView(budget),
      pause,
      direction,
      conversations,
      recentActions,
      pendingCards: await safe('pendingCardViews', () => cardViews(pending, now), []),
    }
    return apiSuccess(body)
  },
  createAdminGuard({ route: 'admin/social/agent', limit: 30 })
)
