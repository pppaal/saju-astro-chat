/**
 * 쿠키 · 분석 동의 선택의 저장소 — localStorage 'destinypal-consent'.
 *
 * ConsentProvider(복원 · 저장)와 ConsentBanner(저장된 선택이 있는 재방문자에게 배너를 띄우지
 * 않기 위한 확인)가 같은 키, 같은 허용값('granted' | 'denied')을 쓰도록 한곳에 둔다.
 * 저장소를 읽을 수 없는 브라우저(사이트 데이터 차단 등)에서는 저장된 선택이 없는 것으로 본다.
 */
export const CONSENT_STORAGE_KEY = 'destinypal-consent'

export type StoredConsent = 'granted' | 'denied'

export function readStoredConsent(): StoredConsent | null {
  if (typeof window === 'undefined') return null
  try {
    const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY)
    return stored === 'granted' || stored === 'denied' ? stored : null
  } catch {
    return null
  }
}

export function writeStoredConsent(value: StoredConsent): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, value)
  } catch {
    // 저장하지 못해도 이번 방문 동안은 메모리에 있는 선택을 따른다.
  }
}
