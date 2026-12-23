'use client'

import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useCallback, useEffect, useState } from 'react'
import { lazyWindow } from '@/components/site/lazyWindow'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { logger } from '@/lib/logger'

const NO_CODE = new Error('Loading chunk failed: the terms window')

/** 창의 코드를 못 받았을 때(그 사이 배포) — 조용히 건너뛰지 않고 새로 열어 다시 묻는다. */
function LoadPageAgain() {
  useStaleChunkReload(NO_CODE)
  return null
}

const ConsentWindow = lazyWindow(() => import('./LegalConsentWindow'), LoadPageAgain)

// 첫 로그인 후 (또는 LEGAL_VERSION bump 후) 창을 띄워서
// 약관·개인정보 동의 + 만 14세 이상 self-attest 를 강제로 받는다.
// - PIPA 22조의2 (14세 미만 처리 제한) 방어
// - 전상법 §13 ②항 (이용 계약 전 약관 명시 동의 입증 책임) 방어
//
// 창이 떠 있는 동안 backdrop click·ESC 로 닫히지 않는다 (강제 동의).
// 동의하거나 로그아웃해야만 사라지고, 그 결과는 UserSettings 에 timestamp 로 남는다.
//
// 비로그인 사용자에게는 안 띄운다 (로그인이 가입 시점이므로).
export default function LegalConsentModal() {
  const { status } = useSession()
  const pathname = usePathname()
  const [needsConsent, setNeedsConsent] = useState(false)

  // 로그인 직후 동의 상태를 조회. 게이트하기 전까지 창은 안 보인다 (깜빡임 방지).
  useEffect(() => {
    if (status !== 'authenticated') {
      setNeedsConsent(false)
      return
    }
    let cancelled = false
    fetch('/api/me/legal-consent')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return
        const data = (json?.data ?? json) as { needsConsent?: boolean } | null
        if (data?.needsConsent) setNeedsConsent(true)
      })
      .catch((err) => {
        if (!cancelled) logger.warn('[legal-consent] status fetch failed', err)
      })
    return () => {
      cancelled = true
    }
  }, [status])

  const onAgreed = useCallback(() => setNeedsConsent(false), [])

  // 약관·개인정보처리방침 자체는 읽을 수 있어야 한다 — 창의 링크가 여는 새 탭을 창이 다시 가렸다.
  if (!needsConsent || pathname?.startsWith('/policy/')) return null

  return <ConsentWindow onAgreed={onAgreed} />
}
