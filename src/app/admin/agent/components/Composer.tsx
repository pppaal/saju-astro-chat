'use client'

// 입력창 — 데스크톱은 Enter 전송·Shift+Enter 줄바꿈, 터치 기기(pointer: coarse)는 Enter 가
// 줄바꿈이고 버튼으로만 보낸다. 한글 IME 조합 중의 Enter 는 전송하지 않는다.
// 빠른 칩은 문장을 채워 바로 보낼 뿐, 특별한 동작은 없다.

import type { KeyboardEvent } from 'react'
import { MAX_MESSAGE_CHARS } from '../labels'

export const QUICK_PROMPTS: Array<{ label: string; text: string }> = [
  { label: '오늘 상태', text: '오늘 상태 알려줘' },
  { label: '지난 7일 베스트', text: '지난 7일 동안 제일 잘 된 글 뭐야?' },
  { label: '초안 목록', text: '오늘 초안 목록 보여줘' },
  { label: '예산', text: '이번 달 예산 어때?' },
]

function isCoarsePointer(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
  } catch {
    return false
  }
}

export interface ComposerProps {
  value: string
  onChange: (value: string) => void
  onSend: (text: string) => void
  /** 턴 진행 중·에이전트 꺼짐·읽기 전용 대화 */
  disabled: boolean
  /** 비활성 이유(한국어) — 입력창 아래에 보여 준다 */
  disabledReason?: string | null
  running?: boolean
}

export default function Composer({
  value,
  onChange,
  onSend,
  disabled,
  disabledReason,
  running,
}: ComposerProps) {
  const trimmed = value.trim()
  const tooLong = value.length > MAX_MESSAGE_CHARS
  const canSend = !disabled && trimmed.length > 0 && !tooLong

  const submit = () => {
    if (canSend) onSend(trimmed)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return
    // 한글 조합 확정용 Enter(229)는 전송이 아니다.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (isCoarsePointer()) return
    e.preventDefault()
    submit()
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => onSend(q.text)}
            disabled={disabled}
            className="shrink-0 rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-200 disabled:opacity-50"
          >
            {q.label}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <textarea
          aria-label="AI 비서에게 보낼 메시지"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          rows={2}
          placeholder={disabled ? '' : '예: 궁합 글 2개 더 써줘 · 쓰레드는 내일 아침까지 멈춰'}
          className="min-h-[44px] min-w-0 flex-1 resize-none rounded-xl border border-stone-300 bg-white px-3 py-2 text-base text-stone-800 disabled:bg-stone-100 sm:text-sm"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          className="h-11 shrink-0 rounded-xl bg-stone-900 px-4 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
        >
          {running ? '진행 중…' : '보내기'}
        </button>
      </div>
      {tooLong ? (
        <p className="text-[11px] text-rose-600">
          {MAX_MESSAGE_CHARS.toLocaleString()}자 이내로 나눠서 보내 주세요 (
          {value.length.toLocaleString()}
          자).
        </p>
      ) : disabledReason ? (
        <p className="text-[11px] text-stone-500">{disabledReason}</p>
      ) : null}
    </div>
  )
}
