'use client'

import { createContext, startTransition, useContext, useEffect, useMemo, useState } from 'react'
import { readStoredConsent, writeStoredConsent } from './consentStorage'

type ConsentStatus = 'pending' | 'granted' | 'denied'

type ConsentContextValue = {
  status: ConsentStatus
  grant: () => void
  deny: () => void
}

const ConsentContext = createContext<ConsentContextValue | null>(null)

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<ConsentStatus>('pending')

  // 재방문자의 저장된 선택은 transition 으로 복원한다. 이 Provider 는 루트 레이아웃에서 페이지
  // Suspense 경계(loading.tsx)보다 위에 있다 — 마운트 effect 의 일반 업데이트로 컨텍스트 값을
  // 바꾸면, 페이지 청크가 아직 안 와 dehydrated 로 남은 그 경계의 서버 HTML 을 React 가 버리고
  // loading.tsx 폴백을 띄웠다가 청크가 오면 다시 그렸다(홈 · /calendar · /pricing 의 빈 화면
  // 깜빡임). transition 은 그 경계가 하이드레이션된 뒤에 적용된다.
  // 그동안 status 는 'pending' 으로 남는다: 배너는 저장값을 직접 확인해 재방문자에게 뜨지 않고
  // (ConsentBanner), 분석 스크립트는 'granted' 가 적용된 뒤에야 붙는다.
  useEffect(() => {
    const stored = readStoredConsent()
    if (stored) {
      startTransition(() => setStatus(stored))
    }
  }, [])

  useEffect(() => {
    if (status === 'pending') {
      return
    }
    writeStoredConsent(status)
  }, [status])

  // grant · deny 는 사용자의 선택(배너 버튼) — 일반 업데이트로 바로 적용한다.
  const value = useMemo(
    () => ({
      status,
      grant: () => setStatus('granted'),
      deny: () => setStatus('denied'),
    }),
    [status]
  )

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
}

export function useConsent() {
  const ctx = useContext(ConsentContext)
  if (!ctx) {
    throw new Error('useConsent must be used within a ConsentProvider')
  }
  return ctx
}
