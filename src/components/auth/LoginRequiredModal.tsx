'use client'

import { getProviders } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import KkachiMark from '@/components/branding/KkachiMark'
import V9Button from '@/components/v9/V9Button'
import V9Sheet from '@/components/v9/V9Sheet'
import { useI18n } from '@/i18n/I18nProvider'
import { funnelSurfaceForPath } from '@/lib/metrics/funnelEvents'
import { markSigninStarted } from '@/lib/metrics/funnelMarkers'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import GoogleLoginPanel from './GoogleLoginPanel'
import SignInOffer from './SignInOffer'
import {
  SIGNIN,
  pick,
  signInContextForSurface,
  signInTitle,
  type SignInContext,
} from './signinCopy'
import s from './signin.module.css'

interface LoginRequiredModalProps {
  isOpen: boolean
  onClose: () => void
  // 로그인 후 돌아올 경로. 없으면 현재 경로로 복귀.
  callbackUrl?: string
  /** 무엇을 하려다 로그인을 묻는지 — 제목이 달라진다. 없으면 경로(퍼널 표면)에서 정한다. */
  context?: SignInContext
  /** 궁합 맥락의 상대 이름('Sign in to ask about you and {name}.'). */
  partnerName?: string
}

/**
 * 로그인 시트(S2, 브리프 §3.3 · 시안 SignIn9) — 비로그인으로 유료 행동(질문 보내기 · 궁합 상담 ·
 * 타로 리딩 · 팩 구매)을 하려 할 때 지금 화면 위에 뜨는 v9 시트. 390 은 바닥 시트, 데스크톱은
 * 가운데 카드(V9Sheet). 머리 줄 = 24px 까치 + mono 눈썹 'Sign in required', 제목 = 맥락 h2,
 * 값 한 줄 + 판독 띠(SignInOffer), 약관 동의 + Google(GoogleLoginPanel v9), 'Not now'.
 *
 * - 대화상자 이름 = 눈썹 + 제목(aria-labelledby) — 'Sign in required' 가 이름에 남는다(e2e 09 ·
 *   counselor-pages · 포커스 테스트). 닫기 'Close', Esc · 막 누르기로 닫는다. 처음 포커스는 제목.
 * - 입력하던 질문은 호출부가 pendingChat 에 저장하고 로그인 뒤 되살린다 — 이 시트는 건드리지 않는다.
 * - 퍼널: 열릴 때 signin.shown, Google 로 떠나기 직전 markSigninStarted(S0c).
 */
export default function LoginRequiredModal({
  isOpen,
  onClose,
  callbackUrl,
  context,
  partnerName,
}: LoginRequiredModalProps) {
  const pathname = usePathname() ?? '/'
  const { locale } = useI18n()
  const lang: 'ko' | 'en' = locale.toLowerCase().startsWith('ko') ? 'ko' : 'en'
  const valueId = useId()

  const [providersReady, setProvidersReady] = useState(false)
  useEffect(() => {
    if (!isOpen) {
      return
    }
    void getProviders().then((p) => setProvidersReady(Boolean(p?.google)))
  }, [isOpen])

  // 퍼널 계측(S0c) — 열릴 때마다 signin.shown 한 번. 표면은 경로에서만 정한다(쿼리 · 콜백 URL 은
  // 보내지 않는다). 완료(signin.completed)는 OAuth 왕복 뒤 LoginModalProvider 가 센다.
  const surface = funnelSurfaceForPath(pathname)
  const shownRef = useRef(false)
  useEffect(() => {
    if (!isOpen) {
      shownRef.current = false
      return
    }
    // 열림 1회만 — 열린 채로 경로가 바뀌어도 다시 세지 않는다.
    if (shownRef.current) return
    shownRef.current = true
    trackFunnel('signin.shown', { surface })
  }, [isOpen, surface])

  const title = signInTitle(context ?? signInContextForSurface(surface), lang, partnerName)

  return (
    <V9Sheet
      open={isOpen}
      onClose={onClose}
      locale={lang}
      eyebrow={pick(SIGNIN.eyebrow, lang)}
      eyebrowIcon={<KkachiMark size={24} />}
      ruled={false}
      nameIncludesEyebrow
      describedBy={valueId}
      titleSize="lg"
      width={420}
      title={title}
      testId="signin-sheet"
    >
      <SignInOffer locale={lang} valueId={valueId} />
      <GoogleLoginPanel
        variant="v9"
        locale={lang}
        callbackUrl={callbackUrl || pathname}
        providersReady={providersReady}
        onSignInStart={() => markSigninStarted(surface)}
      />
      <V9Button variant="link" block className={s.notNow} onClick={onClose}>
        {pick(SIGNIN.notNow, lang)}
      </V9Button>
    </V9Sheet>
  )
}
