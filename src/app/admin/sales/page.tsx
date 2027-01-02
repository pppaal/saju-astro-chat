import SalesClient from './SalesClient'
import type { Metadata } from 'next'

// 매출 AI — 판매와 방문자, AI 의 분석, 상품 다섯 개, 되돌리기, 멈추기. 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '매출 AI' }

export default function AdminSalesPage() {
  return <SalesClient />
}
