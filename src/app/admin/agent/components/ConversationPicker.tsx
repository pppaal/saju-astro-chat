'use client'

// 대화 목록(최근 30개, Redis 30일 보관) + [새 대화]. 닫힌 대화(너무 길어짐 / 에이전트 업데이트)는
// 읽기 전용 배지를 단다 — 열어서 볼 수는 있지만 이어서 말할 수는 없다.

import type { ConversationSummary } from '@/lib/social/agent/contract'
import { formatKst, smallUsd } from '../labels'

export interface ConversationPickerProps {
  conversations: ConversationSummary[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  disabled?: boolean
  creating?: boolean
}

export default function ConversationPicker({
  conversations,
  activeId,
  onSelect,
  onNew,
  disabled,
  creating,
}: ConversationPickerProps) {
  return (
    <section
      aria-label="대화 목록"
      className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">🗂️ 대화</p>
        <button
          type="button"
          onClick={onNew}
          disabled={disabled || creating}
          className="rounded-full bg-stone-900 px-3 py-1 text-xs font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
        >
          {creating ? '만드는 중…' : '새 대화'}
        </button>
      </div>
      {conversations.length === 0 ? (
        <p className="text-xs text-stone-400">아직 대화가 없어요.</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {conversations.map((c) => {
            const active = c.id === activeId
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  disabled={disabled}
                  aria-current={active ? 'true' : undefined}
                  className={`w-full rounded-lg px-2.5 py-1.5 text-left transition disabled:opacity-60 ${
                    active ? 'bg-stone-100' : 'hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-sm text-stone-800">
                      {c.title || '(제목 없음)'}
                    </span>
                    {c.closed ? (
                      <span className="shrink-0 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                        읽기 전용
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-stone-500">
                    {formatKst(c.updatedAt)} · {c.turns}턴 · {smallUsd(c.totalUsd)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
