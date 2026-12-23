'use client'

import { RouteError } from '@/components/site/RouteError'

// Covers the free check, the animal pairs and the counselor. A broken-off answer of the counselor is
// kept on the server and fetched again by its own number (useCompatCounselorChat).
const WORDS = {
  en: {
    title: 'The compatibility page stopped working',
    text: 'This one’s on us. Opening the page never uses credits. If an answer was on its way, try again first: it may already be there, and you won’t pay for it twice.',
  },
  ko: {
    title: '궁합 페이지가 멈췄어요',
    text: '저희 쪽 문제예요. 페이지를 여는 데는 크레딧이 들지 않아요. 답변을 받던 중이었다면 먼저 다시 시도해 주세요. 이미 도착해 있을 수 있고, 두 번 결제되지 않아요.',
  },
}

export default function CompatibilityError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} log="Compatibility error:" words={WORDS} />
}
