'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import LoginRequiredModal from '@/components/auth/LoginRequiredModal'
import type { SignInContext } from '@/components/auth/signinCopy'
import { CREDIT_MODAL_EVENT } from '@/lib/api/client'
import { takeSigninMarker } from '@/lib/metrics/funnelMarkers'
import { trackFunnel } from '@/lib/metrics/trackFunnel'

/**
 * 로그인 시트의 맥락(S2) — 무엇을 하려다 로그인을 묻는지에 따라 제목이 달라진다('Sign in to send your
 * question.' · 'Sign in to ask about you and {name}.' …). 주지 않으면 시트가 경로(퍼널 표면)에서 정한다.
 */
export interface LoginPromptOptions {
  context?: SignInContext
  /** 궁합 상대의 이름 — context 'compat' 제목에 들어간다. */
  partnerName?: string
}

interface LoginModalContextType {
  // 로그인 모달을 띄운다. callbackUrl 을 주면 로그인 후 그 경로로 복귀.
  showLogin: (callbackUrl?: string, options?: LoginPromptOptions) => void
  hideLogin: () => void
}

const LoginModalContext = createContext<LoginModalContextType | null>(null)

export function LoginModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [callbackUrl, setCallbackUrl] = useState<string | undefined>(undefined)
  const [prompt, setPrompt] = useState<LoginPromptOptions>({})

  const showLogin = useCallback((cb?: string, options?: LoginPromptOptions) => {
    setCallbackUrl(cb)
    setPrompt(options ?? {})
    setIsOpen(true)
  }, [])

  const hideLogin = useCallback(() => {
    setIsOpen(false)
  }, [])

  // 비로그인 상태로 gated API 를 호출하면 서버가 401 → apiFetch 가 쏘는 전역
  // 이벤트(kind:'guest')를 받아 로그인 시트를 띄운다. 화면마다 가드를 안
  // 달아도 모든 401 이 여기로 모여 일관되게 로그인을 유도한다. (게스트 폐지, audit 2026-06)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onSignal = (e: Event) => {
      const kind = (e as CustomEvent<{ kind?: string }>).detail?.kind
      if (kind === 'guest') {
        // 401 은 어디서 왔는지 모른다 — 맥락 제목은 시트가 경로에서 정한다.
        setPrompt({})
        setIsOpen(true)
      }
    }
    window.addEventListener(CREDIT_MODAL_EVENT, onSignal)
    return () => window.removeEventListener(CREDIT_MODAL_EVENT, onSignal)
  }, [])

  // 퍼널 계측(S0c) — 로그인 모달의 구글 버튼으로 떠났던 탭이 인증된 채 돌아오면
  // signin.completed 한 번(표식은 꺼내면서 지운다). 메뉴 · /auth/signin 로그인은 세지 않는다.
  const { status } = useSession()
  useEffect(() => {
    if (status !== 'authenticated') return
    const marker = takeSigninMarker()
    if (marker) trackFunnel('signin.completed', marker.surface ? { surface: marker.surface } : {})
  }, [status])

  return (
    <LoginModalContext.Provider value={{ showLogin, hideLogin }}>
      {children}
      <LoginRequiredModal
        isOpen={isOpen}
        onClose={hideLogin}
        callbackUrl={callbackUrl}
        context={prompt.context}
        partnerName={prompt.partnerName}
      />
    </LoginModalContext.Provider>
  )
}

export function useLoginModal() {
  const ctx = useContext(LoginModalContext)
  if (!ctx) {
    throw new Error('useLoginModal must be used within LoginModalProvider')
  }
  return ctx
}

/**
 * 유료 액션을 가드하는 헬퍼. 핸들러 첫 줄에서 `if (!requireLogin()) return` 으로
 * 쓴다. 인증 완료면 true(진행), 비로그인이면 로그인 모달을 띄우고 false.
 * 세션 확인 중('loading')에는 모달 없이 false 만 반환해 잘못된 모달 깜빡임을
 * 막는다(사용자가 다시 시도하면 그때 정확히 분기).
 */
export function useRequireLogin() {
  const { status } = useSession()
  const { showLogin } = useLoginModal()
  return useCallback(
    (callbackUrl?: string, options?: LoginPromptOptions): boolean => {
      if (status === 'authenticated') {
        return true
      }
      if (status === 'unauthenticated') {
        showLogin(callbackUrl, options)
      }
      return false
    },
    [status, showLogin]
  )
}
