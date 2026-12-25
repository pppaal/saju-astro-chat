'use client'

import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react'
import { lazyWindow } from '@/components/site/lazyWindow'
import { useFocusBack } from '@/hooks/useFocusBack'
import { CREDIT_MODAL_EVENT, type CreditModalDetail } from '@/lib/api/ApiClient'
import { readCreditNumbers, type CreditNumbers } from '@/lib/credits/shortfall'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import { rememberCheckoutReturn } from '@/lib/payments/checkoutReturn'

interface CreditModalContextType {
  /**
   * 서버가 크레딧 부족으로 거절했다. 답에 있던 수를 넘기면 창이 말하고, 없으면 말하지 않는다.
   * counted = 화면이 이미 스스로 말하고 센 거절이다. 창은 다시 세지 않는다.
   */
  showDepleted: (numbers?: CreditNumbers, how?: { counted?: boolean }) => void
  showLowCredits: (remaining: number) => void
  checkAndShowModal: (remaining: number, threshold?: number) => boolean
}

const CreditModalContext = createContext<CreditModalContextType | null>(null)

/** 창의 코드를 못 받았을 때(그 사이 배포) — 요금 페이지에서 같은 일을 할 수 있다. */
function ToPricingPage() {
  useEffect(() => {
    rememberCheckoutReturn()
    window.location.assign('/pricing')
  }, [])
  return null
}

const CreditWindow = lazyWindow(() => import('@/components/ui/CreditDepletedModal'), ToPricingPage)

interface OpenWindow extends CreditNumbers {
  type: 'depleted' | 'low'
}

export function CreditModalProvider({ children }: { children: ReactNode }) {
  /** 떠 있는 창. null 이면 닫혀 있다. */
  const [credit, setCredit] = useState<OpenWindow | null>(null)
  useFocusBack(credit !== null)

  const showDepleted = useCallback((answer?: CreditNumbers, how?: { counted?: boolean }) => {
    const numbers = readCreditNumbers(answer)
    // 같은 거절이 두 번 온다 — apiFetch 가 수를 실어 먼저, 그 화면이 수 없이 한 번 더. 두 번째가
    // 첫 번째가 아는 수를 지우면 안 된다. 창을 닫은 뒤의 새 거절은 옛 수를 물려받지 않는다.
    setCredit((open) =>
      open?.type === 'depleted' && Object.keys(numbers).length === 0
        ? open
        : { type: 'depleted', ...numbers }
    )
    // 결제 길목 계측 — 크레딧 소진 안내가 뜬 순간(영구 저장).
    if (!how?.counted) trackFunnelEvent('credits_depleted_shown')
  }, [])

  const showLowCredits = useCallback((remaining: number) => {
    setCredit({ type: 'low', remaining })
  }, [])

  // Utility: check remaining credits and show appropriate modal
  // Returns true if modal was shown
  const checkAndShowModal = useCallback(
    (remaining: number, threshold: number = 2): boolean => {
      if (remaining <= 0) {
        showDepleted({ remaining: 0 })
        return true
      }
      if (remaining <= threshold) {
        showLowCredits(remaining)
        return true
      }
      return false
    },
    [showDepleted, showLowCredits]
  )

  const close = useCallback(() => {
    setCredit(null)
  }, [])

  // 단일 표시 지점 — apiFetch 가 크레딧(402)/게스트 한도(401) 응답을 감지해
  // 쏘는 전역 이벤트를 듣고 적절한 모달을 띄운다. 크레딧 쓰는 모든 호출이
  // 자동으로 동일한 안내를 받게 되어, 화면마다 따로 붙일 필요가 없다.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onSignal = (e: Event) => {
      const detail = (e as CustomEvent<CreditModalDetail | undefined>).detail
      // 'guest'(비로그인 401)은 LoginModalContext 가 blur 로그인 모달로 처리한다.
      // 여기선 로그인 사용자의 크레딧 소진(402='depleted')만 담당. (게스트 폐지, audit 2026-06)
      if (detail?.kind === 'guest') return
      showDepleted(detail)
    }
    window.addEventListener(CREDIT_MODAL_EVENT, onSignal)
    return () => window.removeEventListener(CREDIT_MODAL_EVENT, onSignal)
  }, [showDepleted])

  return (
    <CreditModalContext.Provider value={{ showDepleted, showLowCredits, checkAndShowModal }}>
      {children}
      {credit && (
        <CreditWindow
          onClose={close}
          type={credit.type}
          requiredCredits={credit.required}
          remainingCredits={credit.remaining}
        />
      )}
    </CreditModalContext.Provider>
  )
}

/** Provider 밖에서도 안전한 버전 — 없으면 null(보조 UI 가 테스트·임베드에서 throw 하지 않게). */
export function useOptionalCreditModal(): CreditModalContextType | null {
  return useContext(CreditModalContext)
}

export function useCreditModal() {
  const context = useContext(CreditModalContext)
  if (!context) {
    throw new Error('useCreditModal must be used within CreditModalProvider')
  }
  return context
}

// Helper for API responses - can be used without React context
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export function shouldShowCreditModal(
  response: Response,
  data: unknown
): {
  show: boolean
  type: 'depleted' | 'low'
  remaining: number
} {
  // 402 Payment Required → 크레딧 소진 안내 (크레딧 전용, 한도 분기 없음)
  if (response.status === 402) {
    return { show: true, type: 'depleted', remaining: 0 }
  }

  // Check for low credits in response data
  const remainingCredits = isRecord(data) ? data.remainingCredits : undefined
  if (typeof remainingCredits === 'number') {
    if (remainingCredits <= 0) {
      return { show: true, type: 'depleted', remaining: 0 }
    }
    if (remainingCredits <= 2) {
      return { show: true, type: 'low', remaining: remainingCredits }
    }
  }

  return { show: false, type: 'depleted', remaining: 0 }
}
