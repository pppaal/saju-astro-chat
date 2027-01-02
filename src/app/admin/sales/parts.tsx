'use client'

// "매출 AI" 화면이 같이 쓰는 작은 부품. 첫 화면 아래는 모두 Fold: 닫혀 있어도 한 줄로 답이 보인다.

import { useState, type ReactNode, type Ref } from 'react'
import type { SalesAction } from '@/lib/sales/types'

export const CARD = 'rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5'
export const QUIET_BUTTON =
  'min-h-11 rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50'
export const MAIN_BUTTON =
  'min-h-11 rounded-full bg-stone-900 px-5 text-sm font-semibold text-white transition hover:bg-stone-700 disabled:opacity-50'
/** 표의 숫자 칸. */
export const NUMBER = 'px-0.5 py-1.5 text-right align-baseline tabular-nums'

/** 단추 옆에 보여 줄 말. `key` 는 누른 단추. */
export interface Said {
  key: string
  text: string
  bad?: boolean
}
export const keyOf = (action: SalesAction) => (action.action === 'undo' ? action.id : action.action)

export function SaidLine({ said, at }: { said: Said | null; at: string }) {
  if (said?.key !== at) return null
  return (
    <p
      role={said.bad ? 'alert' : 'status'}
      className={`mt-2 text-sm ${said.bad ? 'text-rose-700' : 'text-emerald-700'}`}
    >
      {said.text}
    </p>
  )
}

export function Fold({
  title,
  hint,
  warn = false,
  children,
  onOpen,
  ref,
}: {
  title: string
  /** 닫혀 있을 때 보이는 답 한 줄. */
  hint: string
  /** 그 한 줄이 봐야 할 일이다. */
  warn?: boolean
  children: ReactNode
  /** 열릴 때마다. */
  onOpen?: () => void
  ref?: Ref<HTMLDetailsElement>
}) {
  return (
    <section aria-label={title}>
      <details
        ref={ref}
        onToggle={(event) => {
          if (event.currentTarget.open) onOpen?.()
        }}
        className="group rounded-2xl border border-stone-200 bg-white shadow-sm"
      >
        <summary className="flex min-h-14 cursor-pointer select-none list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <div>
            <h2 className="text-[15px] font-semibold text-stone-900">{title}</h2>
            <p className={`text-[13px] ${warn ? 'text-rose-700' : 'text-stone-500'}`}>{hint}</p>
          </div>
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            className="h-5 w-5 shrink-0 text-stone-400 transition group-open:rotate-180"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <div className="border-t border-stone-100 p-4 sm:p-5">{children}</div>
      </details>
    </section>
  )
}

/** 접힌 것 안에서 한 번 더 접는 것. */
export function Inner({
  title,
  className = '',
  children,
}: {
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <details className={`border-t border-stone-100 text-sm text-stone-700 ${className}`}>
      <summary className="cursor-pointer select-none py-3 font-medium">{title}</summary>
      {children}
    </details>
  )
}

export function DeadButtons({ text }: { text: string }) {
  return (
    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
      {text}
    </p>
  )
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void copy()} aria-label={label} className={QUIET_BUTTON}>
        복사하기
      </button>
      {copied && (
        <span
          role={copied === 'ok' ? 'status' : 'alert'}
          className={`text-sm ${copied === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}
        >
          {copied === 'ok' ? '복사했어요.' : '복사가 안 돼요. 글을 길게 눌러 복사해 주세요.'}
        </span>
      )}
    </div>
  )
}
