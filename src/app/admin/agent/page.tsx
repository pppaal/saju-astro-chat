import { Suspense } from 'react'
import AgentClient from './AgentClient'
import type { Metadata } from 'next'

// 소셜 에이전트 — 운영자가 말로 소셜 자동화를 확인·조정하는 채팅 + 일시정지 스위치.
// 인증 가드는 layout.tsx 공통(어드민만). 서버 쪽은 /api/admin/social/agent/** 와
// /api/admin/social/pause · /direction (모두 withApiMiddleware + createAdminGuard).
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '소셜 에이전트' }

export default function AdminAgentPage() {
  return (
    <Suspense
      fallback={<div className="p-10 text-center text-sm text-stone-500">불러오는 중…</div>}
    >
      <AgentClient />
    </Suspense>
  )
}
