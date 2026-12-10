'use client'

// 셀프 링크 댓글 2주 테스트 — 그날 첫 Threads 글에 봇이 단 무료 페이지 링크 답글의 효과 보기.
// 링크 단 날 vs 안 단 날의 "첫 Threads 글" 중앙 조회수를 나란히 보여 준다(같은 시간대끼리 비교).
// 데이터: GET /api/admin/social/insights 의 selfLink (저장된 지표만, 외부 호출 없음).

import type { SelfLinkView } from '@/lib/social/selfLinkReply'

function fmt(n: number): string {
  return n.toLocaleString('en-US')
}

export default function SelfLinkPanel({ view }: { view: SelfLinkView }) {
  const { withLink, withoutLink, today } = view
  return (
    <div
      className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
      data-testid="self-link-panel"
    >
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        🔗 셀프 링크 댓글 테스트 (Threads 첫 글)
      </p>
      <p className="text-xs text-stone-600">
        {view.enabled ? '켜짐' : '꺼짐 (SOCIAL_SELF_LINK_REPLY=off)'} · 오늘{' '}
        {today ? (
          <span>
            {today.category} 링크 달림 ({today.at.slice(11, 16)} UTC)
          </span>
        ) : (
          '아직 없음'
        )}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-stone-50 px-3 py-2">
          <p className="font-semibold text-stone-700">링크 단 날 {withLink.days}일</p>
          <p className="mt-0.5 text-stone-900">
            중앙 조회수 <b>{fmt(withLink.medianViews)}</b> · 좋아요 {fmt(withLink.medianLikes)}
          </p>
        </div>
        <div className="rounded-lg bg-stone-50 px-3 py-2">
          <p className="font-semibold text-stone-700">링크 없는 날 {withoutLink.days}일</p>
          <p className="mt-0.5 text-stone-900">
            중앙 조회수 <b>{fmt(withoutLink.medianViews)}</b> · 좋아요{' '}
            {fmt(withoutLink.medianLikes)}
          </p>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-stone-400">
        각 날짜의 첫 Threads 글끼리 비교(최근 28일, 지표 수집된 글만). 판단 기준은 GROWTH_MONTH §12.
      </p>
    </div>
  )
}
