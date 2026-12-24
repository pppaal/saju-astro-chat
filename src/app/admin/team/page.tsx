import TeamClient from './TeamClient'
import type { Metadata } from 'next'

// AI 팀 — 다섯 숫자와 사이트 상태. 지금은 보기만 한다. 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'AI 팀' }

export default function AdminTeamPage() {
  return <TeamClient />
}
