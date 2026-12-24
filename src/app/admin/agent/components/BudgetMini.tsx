'use client'

// 예산 요약 — 소셜 Claude 월 예산(에이전트 포함 같은 장부)과 에이전트 자체 한도.
// 턴 중에는 cost 이벤트로 숫자가 바로 바뀐다(턴이 끝나면 부트스트랩을 다시 읽어 맞춘다).

import type { AgentBudgetView } from '@/lib/social/agent/contract'
import {
  BUDGET_MODE_KO,
  BUDGET_MODE_STYLE,
  agentBlockReasonKo,
  budgetReasonKo,
  capUsd,
  usd,
} from '../labels'

export function BudgetModeBadge({ mode }: { mode: AgentBudgetView['mode'] }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-base font-semibold ${BUDGET_MODE_STYLE[mode]}`}
    >
      {BUDGET_MODE_KO[mode]}
    </span>
  )
}

export default function BudgetMini({
  budget,
  unread,
}: {
  budget: AgentBudgetView | null
  unread?: string | null
}) {
  if (!budget) {
    return (
      <section className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
        <p className="text-base font-semibold text-stone-600">💰 예산</p>
        <p className="mt-1 text-base text-stone-500">
          {unread ?? '예산 정보를 불러오지 못했어요.'}
        </p>
      </section>
    )
  }
  const pct =
    budget.monthBudgetUsd > 0
      ? Math.min(100, (budget.monthSpentUsd / budget.monthBudgetUsd) * 100)
      : 0
  const barColor =
    budget.mode === 'full'
      ? 'bg-emerald-500'
      : budget.mode === 'lean'
        ? 'bg-amber-500'
        : 'bg-stone-400'
  return (
    <section
      aria-label="예산"
      className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-stone-600">💰 소셜 AI 예산</p>
        <BudgetModeBadge mode={budget.mode} />
      </div>
      <p className="mt-1 text-base text-stone-800">
        이번 달 <b>{usd(budget.monthSpentUsd)}</b>
        <span className="text-stone-500"> / {capUsd(budget.monthBudgetUsd)}</span>
      </p>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-base text-stone-600" data-testid="agent-budget-line">
        AI 비서 오늘 {usd(budget.agentTodayUsd)} / {capUsd(budget.agentDailyCapUsd)} · 이번 달{' '}
        {usd(budget.agentMonthUsd)} / {capUsd(budget.agentMonthlyCapUsd)}
      </p>
      {budget.reason && budget.reason !== 'ok' ? (
        <p className="mt-0.5 text-base text-amber-700">{budgetReasonKo(budget.reason)}</p>
      ) : null}
      {!budget.agentAllowed ? (
        <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-base text-amber-800">
          {agentBlockReasonKo(budget.agentBlockReason)}
        </p>
      ) : null}
    </section>
  )
}
