import FreeFunnelClient from './FreeFunnelClient'
import type { Metadata } from 'next'

// 무료 퍼널 (소셜 랜딩 /free → 무료 도구 → 상담사). 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '무료 퍼널' }

export default function AdminFreeFunnelPage() {
  return <FreeFunnelClient />
}
