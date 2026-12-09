'use client'

// 턴이 도는 동안의 진행 줄 — "2/8 단계 · 초안 목록 확인 중…" + [중지].
// step_started / tool_call / tool_result 이벤트로 갱신된다. [중지]는 stop 플래그만 세운다:
// 서버가 다음 단계 전에 멈추고(이미 끝난 작업은 그대로) notice stopped + done 을 보낸다.

import { smallUsd } from '../labels'

export interface StepProgressProps {
  step: number
  maxSteps: number
  label: string
  turnUsd: number
  onStop: () => void
  stopping: boolean
}

export default function StepProgress({
  step,
  maxSteps,
  label,
  turnUsd,
  onStop,
  stopping,
}: StepProgressProps) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900"
    >
      <span
        aria-hidden="true"
        className="inline-block h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-violet-500"
      />
      <span className="min-w-0 flex-1 truncate">
        {step > 0 ? `${step}/${maxSteps} 단계 · ` : ''}
        {stopping ? '멈추는 중…' : `${label}…`}
        {turnUsd > 0 ? <span className="ml-1 text-violet-600">· {smallUsd(turnUsd)}</span> : null}
      </span>
      <button
        type="button"
        onClick={onStop}
        disabled={stopping}
        className="shrink-0 rounded-full border border-violet-300 bg-white px-3 py-1 text-xs font-medium text-violet-800 transition hover:bg-violet-100 disabled:opacity-50"
      >
        중지
      </button>
    </div>
  )
}
