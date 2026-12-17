'use client'

import BirthPageError from '@/components/birth/BirthPageError'

// 인생 흐름(/destiny) 라우트 에러 바운더리 — 예전엔 전역 "Something went wrong" 으로 떨어졌다.
// 캘린더와 같은 화면: 솔직한 말 + 다시 시도 + 생년월일 고치기 + 실패 주소 기억(사이트 점검 FX-15).
export default function DestinyError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <BirthPageError error={error} reset={reset} page="destiny" />
}
