import WebhooksClient from './WebhooksClient'
import type { Metadata } from 'next'

// 결제·웹훅 오류 모니터. 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '결제·웹훅' }

export default function AdminWebhooksPage() {
  return <WebhooksClient />
}
