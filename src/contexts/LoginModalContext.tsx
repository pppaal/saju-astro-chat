'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSession } from 'next-auth/react'
import type { LoginRequiredModalProps } from '@/components/auth/LoginRequiredModal'
import { lazyWindow } from '@/components/site/lazyWindow'
import { CREDIT_MODAL_EVENT, type CreditModalDetail } from '@/lib/api/ApiClient'
import type { LoginPromptContext } from '@/lib/auth/loginPrompt'
import { buildSignInUrl } from '@/lib/auth/signInUrl'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'

interface LoginModalContextType {
  // 로그인 모달을 띄운다. callbackUrl 을 주면 로그인 후 그 경로로 복귀.
  // context 는 어디서 막혔는지(상담·궁합·타로) — 모달 카피가 그 자리에 맞게 바뀐다.
  // 생략하면 'generic'(질문 저장·이어짐을 약속하지 않는 기본 안내).
  showLogin: (callbackUrl?: string, context?: LoginPromptContext) => void
  hideLogin: () => void
}

const LoginModalContext = createContext<LoginModalContextType | null>(null)

const loadLoginWindow = () => import('@/components/auth/LoginRequiredModal')

/** 창의 코드를 못 받았을 때(오프라인, 그 사이 배포) — 로그인 페이지가 같은 일을 한다. */
function ToSignInPage({ callbackUrl }: LoginRequiredModalProps) {
  useEffect(() => {
    window.location.assign(buildSignInUrl(callbackUrl))
  }, [callbackUrl])
  return null
}

const LoginWindow = lazyWindow(loadLoginWindow, ToSignInPage)

/** 로그인 창을 띄울 수 있는 화면은 다 뜬 뒤 창의 코드를 미리 받아 둔다 — 누르면 바로 열리게. */
const PREPARE_AFTER_MS = 3000

export function LoginModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [callbackUrl, setCallbackUrl] = useState<string | undefined>(undefined)
  const [context, setContext] = useState<LoginPromptContext>('generic')
  // 이벤트 핸들러가 '이미 열려 있음'을 읽기 위한 ref — 명시 호출(showLogin)이 방금
  // 연 모달의 복귀 경로·맥락을 뒤이은 401 신호가 덮어쓰지 않게 한다.
  const openRef = useRef(false)

  const showLogin = useCallback((cb?: string, ctx: LoginPromptContext = 'generic') => {
    setCallbackUrl(cb)
    setContext(ctx)
    openRef.current = true
    setIsOpen(true)
    // 결제 길목 계측 — 어디서 막혀 로그인 안내가 떴는지(영구 저장, 개인정보 없음).
    trackFunnelEvent('login_prompt_shown', { context: ctx })
  }, [])

  const hideLogin = useCallback(() => {
    openRef.current = false
    setIsOpen(false)
  }, [])

  // 비로그인 상태로 gated API 를 호출하면 서버가 401 → apiFetch 가 쏘는 전역
  // 이벤트(kind:'guest')를 받아 blur 로그인 모달을 띄운다. 화면마다 가드를 안
  // 달아도 모든 401 이 여기로 모여 일관되게 로그인을 유도한다. (게스트 폐지, audit 2026-06)
  // detail.context 는 apiFetch 가 요청 경로로 붙인 맥락. 복귀 경로는 현재 페이지(모달 기본).
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onSignal = (e: Event) => {
      const detail = (e as CustomEvent<Partial<CreditModalDetail>>).detail
      if (detail?.kind !== 'guest') return
      if (openRef.current) return
      setCallbackUrl(undefined)
      setContext(detail.context ?? 'generic')
      openRef.current = true
      setIsOpen(true)
      trackFunnelEvent('login_prompt_shown', {
        context: detail.context ?? 'generic',
        source: 'api_401',
      })
    }
    window.addEventListener(CREDIT_MODAL_EVENT, onSignal)
    return () => window.removeEventListener(CREDIT_MODAL_EVENT, onSignal)
  }, [])

  return (
    <LoginModalContext.Provider value={{ showLogin, hideLogin }}>
      {children}
      {isOpen && <LoginWindow onClose={hideLogin} callbackUrl={callbackUrl} context={context} />}
    </LoginModalContext.Provider>
  )
}

export function useLoginModal() {
  const ctx = useContext(LoginModalContext)
  useEffect(() => {
    const timer = setTimeout(() => void loadLoginWindow().catch(() => undefined), PREPARE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])
  if (!ctx) {
    throw new Error('useLoginModal must be used within LoginModalProvider')
  }
  return ctx
}

/**
 * Provider 밖에서도 안전한 버전 — 없으면 null. 로그인 버튼이 '있으면 좋은' 보조 UI
 * (예: 게스트용 초대 안내)가 Provider 없는 테스트·임베드에서 throw 하지 않게 쓴다.
 */
export function useOptionalLoginModal(): LoginModalContextType | null {
  return useContext(LoginModalContext)
}

/**
 * 유료 액션을 가드하는 헬퍼. 핸들러 첫 줄에서 `if (!requireLogin()) return` 으로
 * 쓴다. 인증 완료면 true(진행), 비로그인이면 로그인 모달을 띄우고 false.
 * 세션 확인 중('loading')에는 모달 없이 false 만 반환해 잘못된 모달 깜빡임을
 * 막는다(사용자가 다시 시도하면 그때 정확히 분기).
 * context 는 showLogin 과 같다 — 막힌 질문을 실제로 저장·복원하는 화면만 넘긴다.
 */
export function useRequireLogin() {
  const { status } = useSession()
  const { showLogin } = useLoginModal()
  return useCallback(
    (callbackUrl?: string, context?: LoginPromptContext): boolean => {
      if (status === 'authenticated') {
        return true
      }
      if (status === 'unauthenticated') {
        showLogin(callbackUrl, context)
      }
      return false
    },
    [status, showLogin]
  )
}
