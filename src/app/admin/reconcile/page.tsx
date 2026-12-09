import ReconcileClient from './ReconcileClient'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '결제 점검·복구' }

// ?q=pi_… 로 들어오면(웹훅 모니터의 '확인 필요' 링크) 입력칸을 미리 채운다.
export default async function ReconcilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const q = typeof sp?.q === 'string' ? sp.q.slice(0, 200) : ''
  return <ReconcileClient initialQuery={q} />
}
