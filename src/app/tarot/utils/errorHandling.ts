type AnalyzeFallbackReason =
  | 'auth_failed'
  | 'rate_limited'
  | 'parse_failed'
  | 'no_candidate'
  | 'invalid_spread'
  | 'server_error'
  | 'network_error'

export function isAnalyzeFallbackReason(value: unknown): value is AnalyzeFallbackReason {
  return (
    value === 'auth_failed' ||
    value === 'rate_limited' ||
    value === 'parse_failed' ||
    value === 'no_candidate' ||
    value === 'invalid_spread' ||
    value === 'server_error' ||
    value === 'network_error'
  )
}

export function classifyAnalyzeFallbackReason(status?: number): AnalyzeFallbackReason {
  if (status === 401 || status === 403) return 'auth_failed'
  if (status === 429) return 'rate_limited'
  return 'server_error'
}

type TarotDrawErrorCode = 'credit_exhausted' | 'auth_failed' | 'server_error'

export interface TarotDrawError {
  code: TarotDrawErrorCode
  status: number
  /** 화면에 그대로 띄우는 문구 — 항상 우리 ko/en 문구다(서버 원문은 detail 로만). */
  message: string
  /** 서버가 보낸 원문(로그·디버깅용). 언어·표현을 보장할 수 없어 화면엔 쓰지 않는다. */
  detail?: string
}

function extractApiErrorMessage(errorData: unknown): string {
  if (!errorData || typeof errorData !== 'object') return ''
  const record = errorData as Record<string, unknown>
  const rawError = record.error
  if (typeof rawError === 'string') return rawError
  if (rawError && typeof rawError === 'object') {
    const nested = rawError as Record<string, unknown>
    if (typeof nested.message === 'string') return nested.message
  }
  if (typeof record.message === 'string') return record.message
  return ''
}

/**
 * 카드 뽑기(/api/tarot) 실패를 화면용으로 분류한다. isKo 는 호출부가 로케일 스위치
 * (enabledLocale)를 거쳐 정한다. 서버 원문(한국어일 수도, 'Invalid spread' 같은 개발자용
 * 문구일 수도 있음)은 화면에 내보내지 않는다 — 영어 화면에 한국어 에러가 뜨던 FX-01.
 */
export function classifyTarotDrawError(
  status: number,
  errorData: unknown,
  isKo: boolean
): TarotDrawError {
  const detail = extractApiErrorMessage(errorData) || undefined

  if (status === 402) {
    return {
      code: 'credit_exhausted',
      status,
      message: isKo
        ? '이 리딩에 쓸 크레딧이 부족해요. 충전한 뒤 다시 시도해 주세요.'
        : 'You need more credits for this reading. Top up and try again.',
      detail,
    }
  }

  if (status === 401 || status === 403) {
    return {
      code: 'auth_failed',
      status,
      message: isKo
        ? '로그인이 만료됐어요. 다시 로그인하면 리딩을 이어 갈 수 있어요.'
        : 'Your sign-in has expired. Sign in again to continue your reading.',
      detail,
    }
  }

  if (status === 429) {
    return {
      code: 'server_error',
      status,
      message: isKo
        ? '요청이 잠시 몰렸어요. 1분쯤 뒤에 다시 시도해 주세요.'
        : 'Too many requests right now. Please wait a minute and try again.',
      detail,
    }
  }

  return {
    code: 'server_error',
    status,
    message: isKo
      ? '카드를 뽑는 중에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'
      : 'Something went wrong while drawing your cards. Please try again in a moment.',
    detail,
  }
}
