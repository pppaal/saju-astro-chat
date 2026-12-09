import VisitorsClient from './VisitorsClient'
import type { Metadata } from 'next'

// 방문자 (비로그인 포함 트래픽). 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '방문자' }

export default function AdminVisitorsPage() {
  return <VisitorsClient />
}
