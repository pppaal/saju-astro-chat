'use client'

// 위기 댓글 카드 안 — 사람이 직접 올릴 답장 문구(988 안내) + [복사] + 댓글이 달린 글 열기.
// 봇은 이 댓글에 답하지 않는다. 문구는 src/lib/social/crisisReplyTemplate.ts.

import { useState } from 'react'
import { CRISIS_REPLY_NOTE_KO, CRISIS_REPLY_TEMPLATE_EN } from '@/lib/social/crisisReplyTemplate'

export default function CrisisReplyTemplate({ permalink }: { permalink?: string }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CRISIS_REPLY_TEMPLATE_EN)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  return (
    <div className="mt-1.5 rounded-md border border-rose-200 bg-white px-2 py-1.5">
      <p className="text-[11px] text-rose-800">{CRISIS_REPLY_NOTE_KO}</p>
      <p
        className="mt-1 select-all whitespace-pre-wrap text-[11px] text-stone-700"
        data-testid="crisis-template"
      >
        {CRISIS_REPLY_TEMPLATE_EN}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void copy()}
          className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700"
        >
          답장 문구 복사
        </button>
        {permalink ? (
          <a
            href={permalink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-medium text-sky-700 underline"
          >
            댓글 열기 ↗
          </a>
        ) : (
          <span className="text-[11px] text-stone-500">
            링크 없음 — 앱에서 최근 글의 댓글을 확인하세요
          </span>
        )}
        {copied === 'ok' ? <span className="text-[11px] text-emerald-700">복사됨</span> : null}
        {copied === 'fail' ? (
          <span className="text-[11px] text-amber-700">복사 실패 — 문구를 길게 눌러 복사</span>
        ) : null}
      </div>
    </div>
  )
}
