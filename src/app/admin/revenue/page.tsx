import RevenueClient from './RevenueClient'
import type { Metadata } from 'next'

// 매출 · 크레딧 경제. 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '매출·크레딧' }

export default function AdminRevenuePage() {
  return <RevenueClient />
}
