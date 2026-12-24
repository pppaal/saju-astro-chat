import AnomaliesClient from './AnomaliesClient'
import type { Metadata } from 'next'

// 이상징후 탐지 (과다 소비·과다 무료지급). 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '이상징후' }

// 폰 알림은 ?days=1 로 연다 — 기준을 넘은 줄이 빨갛게 보이는 24시간 보기.
export default async function AdminAnomaliesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  return <AnomaliesClient initialDays={sp?.days === '1' ? 1 : undefined} />
}
