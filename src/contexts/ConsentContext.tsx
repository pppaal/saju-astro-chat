'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useStreamSettledValue } from '@/hooks/useStreamSettledValue'

type ConsentStatus = 'pending' | 'granted' | 'denied'

type ConsentContextValue = {
  status: ConsentStatus
  grant: () => void
  deny: () => void
}

const ConsentContext = createContext<ConsentContextValue | null>(null)

const STORAGE_KEY = 'destinypal-consent'

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<ConsentStatus>('pending')

  useEffect(() => {
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null
    if (stored === 'granted' || stored === 'denied') {
      setStatus(stored)
    }
  }, [])

  useEffect(() => {
    if (status === 'pending' || typeof window === 'undefined') {
      return
    }
    window.localStorage.setItem(STORAGE_KEY, status)
  }, [status])

  const value = useMemo(
    () => ({
      status,
      grant: () => setStatus('granted'),
      deny: () => setStatus('denied'),
    }),
    [status]
  )
  // 저장된 동의를 마운트 때 복원하면 값이 바뀐다 — 스트리밍 공개가 끝난 뒤에 내려보내
  // 공개 대기 중인 경계가 클라이언트에서 다시 그려지지 않게 한다(D27, useStreamSettledValue).
  const settledValue = useStreamSettledValue(value)

  return <ConsentContext.Provider value={settledValue}>{children}</ConsentContext.Provider>
}

export function useConsent() {
  const ctx = useContext(ConsentContext)
  if (!ctx) {
    throw new Error('useConsent must be used within a ConsentProvider')
  }
  return ctx
}
