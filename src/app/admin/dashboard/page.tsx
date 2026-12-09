import ServicesClient from './ServicesClient'
import type { Metadata } from 'next'

// 상세 지표 — 서비스 3개(사주·궁합·타로) 중심 재구성.
// 인증 가드는 /admin/layout.tsx 에서 공통 처리.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '상세 지표' }

export default function AdminDashboardPage() {
  return <ServicesClient />
}
