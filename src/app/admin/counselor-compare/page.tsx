import type { Metadata } from 'next'
import CompareClient from './CompareClient'

// 상담사 비교: 준비한 질문 8개를 세 버전에 묻고 답을 읽는 화면. 인증 가드는 layout.tsx 공통.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '상담사 비교' }

export default function CounselorComparePage() {
  return <CompareClient />
}
