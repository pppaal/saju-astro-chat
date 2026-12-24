'use client'

// 셀프 링크 댓글 2주 테스트 — 그날 첫 Threads 글에 봇이 단 무료 페이지 링크 답글의 효과 보기.
// 링크 단 날 vs 안 단 날의 "첫 Threads 글" 중앙 조회수를 나란히 보여 준다(같은 시간대끼리 비교).
// 데이터: GET /api/admin/social/insights 의 selfLink (저장된 지표만, 외부 호출 없음).

import type { SelfLinkView } from '@/lib/social/selfLinkReply'
import { CATEGORY_META } from '@/lib/social/types'
import { formatKst } from '../agent/labels'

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
      <p className="mb-1 text-base font-semibold text-stone-600">
        🔗 링크 댓글 시험 (쓰레드 그날 첫 글)
      </p>
      <p className="text-base text-stone-600">
        {view.enabled ? '켜짐' : '꺼짐'} · 오늘{' '}
        {today ? (
          <span>
            {CATEGORY_META[today.category]?.labelKo ?? today.category} 글에 링크를 달았어요 (
            {formatKst(today.at)})
          </span>
        ) : (
          '아직 없음'
        )}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-base">
        <div className="rounded-lg bg-stone-50 px-3 py-2">
          <p className="font-semibold text-stone-700">링크 단 날 {withLink.days}일</p>
          <p className="mt-0.5 text-stone-900">
            보통 조회수 <b>{fmt(withLink.medianViews)}</b> · 좋아요 {fmt(withLink.medianLikes)}
          </p>
        </div>
        <div className="rounded-lg bg-stone-50 px-3 py-2">
          <p className="font-semibold text-stone-700">링크 없는 날 {withoutLink.days}일</p>
          <p className="mt-0.5 text-stone-900">
            보통 조회수 <b>{fmt(withoutLink.medianViews)}</b> · 좋아요{' '}
            {fmt(withoutLink.medianLikes)}
          </p>
        </div>
      </div>
      <p className="mt-1.5 text-base leading-relaxed text-stone-600">
        각 날짜의 첫 쓰레드 글끼리 비교해요. 최근 28일 동안 조회수가 들어온 글만 세요. ‘보통’은
        조회수 순서로 세웠을 때 딱 가운데 글의 숫자예요.
      </p>
    </div>
  )
}
