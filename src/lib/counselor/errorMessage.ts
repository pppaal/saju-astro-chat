// src/lib/counselor/errorMessage.ts
// Shared counselor error-message localizer. Used by both 운명상담사
// (destiny-map) and 궁합상담사 (compatibility) so the user-visible copy for
// 429/5xx/timeout/auth/credit branches is identical and the raw error
// string (e.g. "Failed (500): RateLimitError: …") never leaks into a chat
// bubble.
//
// Previously this lived in `src/components/destiny-map/chat-utils.ts` and
// 궁합상담사 had its own ad-hoc `${base}\n[${errMsg}]` concat that exposed
// the raw stack tag to end users. Promoting it here keeps a single source
// of truth; the original path re-exports for backward compatibility.

import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

export type CounselorErrorLang = 'en' | 'ko'

/**
 * Localize a chat/counselor error into user-friendly copy.
 *
 * @param error    The thrown Error (or unknown — we'll coerce safely).
 * @param lang     Locale key. Only 'ko' has full translations; everything
 *                 else falls back to English copy (same behavior as the
 *                 original destiny-map implementation).
 * @param fallback Generic "something went wrong" string to use when no
 *                 branch matches. Callers pass their already-localized
 *                 copy (e.g. `tr.error` or `isKo ? '오류…' : 'An error…'`).
 */
export function getErrorMessage(
  error: unknown,
  lang: CounselorErrorLang,
  fallback: string
): string {
  const message = error instanceof Error ? error.message || '' : String(error ?? '')

  if (
    message.includes('API_ERROR:401') ||
    message.toLowerCase().includes('unauthorized') ||
    message.toLowerCase().includes('authentication required')
  ) {
    // "만료" 라고 단정하면 한 번도 로그인 안 한 비회원에게 어색함. 회원가입
    // 인센티브(무료 크레딧)도 같이 안내해서 비회원이 다음 행동을 알게 함.
    // 액수는 signupBonus.ts 가 정한다 — 문장에 숫자를 적지 않는다.
    return lang === 'ko'
      ? `상담사 이용에는 로그인이 필요해요. 회원가입 시 무료 크레딧 ${SIGNUP_BONUS_CREDITS}개로 시작할 수 있어요.`
      : `Sign-in required to use the counselor. New accounts get ${SIGNUP_BONUS_CREDITS} free credits to start.`
  }

  if (message.includes('API_ERROR:403') || message.toLowerCase().includes('csrf')) {
    return lang === 'ko'
      ? '질문을 보내지 못했어요. 페이지를 새로고침한 뒤 다시 물어봐 주세요.'
      : 'We couldn’t send this. Please reload the page and ask again.'
  }

  if (message.includes('INSUFFICIENT_CREDITS') || message.includes('API_ERROR:402')) {
    return lang === 'ko'
      ? '크레딧이 모자라요. 충전한 뒤 다시 물어봐 주세요.'
      : 'You don’t have enough credits for this question.'
  }

  if (message.includes('timeout') || message.includes('connection')) {
    return lang === 'ko'
      ? '연결이 끊겼어요. 인터넷을 확인하고 다시 물어봐 주세요.'
      : 'We lost the connection. Check your internet, then ask again.'
  }

  if (message.includes('429') || message.includes('rate limit')) {
    return lang === 'ko'
      ? '짧은 시간에 질문이 많았어요. 1분 뒤에 다시 물어봐 주세요.'
      : 'That was a lot of questions at once. Please wait a minute, then ask again.'
  }

  // "Failed (5xx): …" 는 궁합 라우트가 응답 body 에서 만든 string.
  if (/50[023]|API_ERROR:/.test(message) || /^Failed \(5\d\d\)/i.test(message)) {
    return lang === 'ko'
      ? '저희 쪽에 문제가 생겼어요. 잠시 뒤에 다시 물어봐 주세요.'
      : 'Something went wrong on our side. Please ask again in a minute.'
  }

  return fallback
}
