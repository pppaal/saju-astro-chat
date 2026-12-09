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
  message: string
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

export function classifyTarotDrawError(
  status: number,
  errorData: unknown,
  isKo: boolean
): TarotDrawError {
  const detail = extractApiErrorMessage(errorData)

  if (status === 402) {
    return {
      code: 'credit_exhausted',
      status,
      message:
        detail ||
        (isKo
          ? '리딩 크레딧이 부족합니다. 충전 후 다시 시도해 주세요.'
          : 'Not enough reading credits. Please recharge and try again.'),
    }
  }

  if (status === 401 || status === 403) {
    return {
      code: 'auth_failed',
      status,
      message:
        detail ||
        (isKo
          ? '인증이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.'
          : 'Authentication is invalid or expired. Please sign in again.'),
    }
  }

  return {
    code: 'server_error',
    status,
    message:
      detail ||
      (isKo
        ? '카드 드로우 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'
        : 'A server error occurred while drawing cards. Please try again shortly.'),
  }
}
