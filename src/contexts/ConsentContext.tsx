'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useStreamSettledValue } from '@/hooks/useStreamSettledValue'

// 'unknown' — 저장된 선택을 아직 읽지 않았다(SSR · 하이드레이션 첫 렌더). 'pending' 은 '읽어 봤는데
// 선택이 없다'(새 방문자)일 때만이다 — 배너는 'pending' 에만 뜨고, 분석은 'granted' 에만 켜진다.
// 첫 상태를 'pending' 으로 두면 이미 고른 방문자에게도 배너가 열렸다 닫혔다(D37): 복원된 값은
// useStreamSettledValue 를 거쳐 한 렌더(스트리밍 공개 대기 중이면 공개까지 내내) 늦게 내려가므로,
// 그동안 배너가 '아직 안 골랐다'고 보고 떴고, 그 사이 Tab 으로 배너에 온 키보드 사용자는 배너가
// 사라질 때 포커스를 BODY 로 잃었다.
type ConsentStatus = 'unknown' | 'pending' | 'granted' | 'denied'

type ConsentContextValue = {
  status: ConsentStatus
  grant: () => void
  deny: () => void
}

const ConsentContext = createContext<ConsentContextValue | null>(null)

const STORAGE_KEY = 'destinypal-consent'

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<ConsentStatus>('unknown')

  useEffect(() => {
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(STORAGE_KEY)
    } catch {
      // 저장소가 막힌 브라우저 — 고른 적 없는 새 방문자로 본다(배너가 뜬다).
    }
    // 저장된 선택과 '선택 없음'을 한 번에 정한다 — 이 값이 바뀌는 건 마운트 뒤 이 한 번뿐이다.
    setStatus(stored === 'granted' || stored === 'denied' ? stored : 'pending')
  }, [])

  useEffect(() => {
    // 사용자가 고른 값만 저장한다 — 'unknown' · 'pending' 은 중간 상태다.
    if ((status !== 'granted' && status !== 'denied') || typeof window === 'undefined') {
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
