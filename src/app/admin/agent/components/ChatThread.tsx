'use client'

// 대화 화면 — 서버가 만든 뷰 아이템(AgentViewItem)만 그린다. 모델 원문 블록·도구 입력은 오지 않는다.
// 어시스턴트 글은 그냥 텍스트(줄바꿈만 살림)로 — HTML·마크다운 변환 없음. 링크는 카드 결과에만.

import type { AgentViewItem, PublishCardView } from '@/lib/social/agent/contract'
import { NOTICE_KO, TURN_STATUS_KO, formatKst, smallUsd } from '../labels'
import ConfirmCard from './ConfirmCard'

export interface ChatThreadProps {
  items: AgentViewItem[]
  cards: Record<string, PublishCardView>
  onCardChange: (card: PublishCardView) => void
  onCardStale?: () => void
  onAction?: () => void
}

function ToolChip({ item }: { item: Extract<AgentViewItem, { kind: 'tool' }> }) {
  const state =
    item.ok === null
      ? { icon: '…', style: 'border-stone-200 bg-stone-50 text-stone-600' }
      : item.ok
        ? { icon: '✓', style: 'border-emerald-200 bg-emerald-50 text-emerald-800' }
        : { icon: '✕', style: 'border-rose-200 bg-rose-50 text-rose-700' }
  return (
    <div className="flex justify-start">
      <span
        className={`inline-flex max-w-full flex-wrap items-center gap-x-1 rounded-lg border px-2 py-1 text-[11px] ${state.style}`}
      >
        <span className="font-semibold">{item.labelKo || item.name}</span>
        {item.summaryKo ? <span className="break-words opacity-90">· {item.summaryKo}</span> : null}
        {!item.ok && item.errorCode && !item.summaryKo ? (
          <span className="opacity-90">· 처리하지 못했어요</span>
        ) : null}
        <span aria-label={item.ok === null ? '진행 중' : item.ok ? '성공' : '실패'}>
          · {state.icon}
        </span>
      </span>
    </div>
  )
}

export default function ChatThread({
  items,
  cards,
  onCardChange,
  onCardStale,
  onAction,
}: ChatThreadProps) {
  return (
    <ol aria-live="polite" aria-label="대화" className="space-y-2.5">
      {items.map((item) => {
        switch (item.kind) {
          case 'user':
            return (
              <li key={item.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-stone-900 px-3.5 py-2 text-sm text-white">
                  <p className="whitespace-pre-wrap break-words">{item.text}</p>
                </div>
              </li>
            )
          case 'assistant':
            return (
              <li key={item.id} className="flex justify-start">
                <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-800 shadow-sm">
                  <p className="whitespace-pre-wrap break-words">{item.text}</p>
                </div>
              </li>
            )
          case 'tool':
            return (
              <li key={item.id}>
                <ToolChip item={item} />
              </li>
            )
          case 'card': {
            const card = cards[item.cardId]
            return (
              <li key={item.id} className="max-w-full sm:max-w-[92%]">
                {card ? (
                  <ConfirmCard
                    card={card}
                    onChange={onCardChange}
                    onStale={onCardStale}
                    onAction={onAction}
                  />
                ) : (
                  <p className="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-500">
                    게시 확인 카드를 불러오지 못했어요 (만료됐거나 정리됨).
                  </p>
                )}
              </li>
            )
          }
          case 'notice':
            return (
              <li key={item.id}>
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {item.messageKo || NOTICE_KO[item.code] || item.code}
                </p>
              </li>
            )
          case 'turn_end':
            return (
              <li key={item.id} className="flex items-center gap-2 text-[11px] text-stone-400">
                <span className="h-px flex-1 bg-stone-200" />
                <span>
                  {TURN_STATUS_KO[item.status] ?? item.status} · {item.steps}단계 ·{' '}
                  {smallUsd(item.usd)} · {formatKst(item.at)}
                </span>
                <span className="h-px flex-1 bg-stone-200" />
              </li>
            )
          default:
            return null
        }
      })}
    </ol>
  )
}
