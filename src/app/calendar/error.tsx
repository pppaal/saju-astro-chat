'use client'

import BirthPageError from '@/components/birth/BirthPageError'

// 캘린더(/calendar · /calendar/preview) 라우트 에러 바운더리. 서버 계산이 실패하면 사용자 탓
// ("생년월일을 확인하라") 대신 솔직한 말 + 다시 시도 + 생년월일 고치기를 보여 주고, 실패한 출생
// 주소를 적어 다시 들어와도 같은 오류로 자동 이동하지 않게 한다(사이트 점검 FX-15).
export default function CalendarError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <BirthPageError error={error} reset={reset} page="calendar" />
}
