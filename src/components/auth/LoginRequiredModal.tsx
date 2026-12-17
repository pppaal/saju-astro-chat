'use client'

import { getProviders } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '@/i18n/I18nProvider'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import { loginPromptCopy, type LoginPromptContext } from '@/lib/auth/loginPrompt'
import GoogleLoginPanel from './GoogleLoginPanel'

interface LoginRequiredModalProps {
  isOpen: boolean
  onClose: () => void
  // 로그인 후 돌아올 경로. 없으면 현재 경로로 복귀.
  callbackUrl?: string
  // 어디서 막혔는지 — 상담·궁합·타로면 "질문은 저장해 뒀어요" 맞춤 안내(loginPrompt.ts).
  context?: LoginPromptContext
}

/**
 * 유료 서비스(궁합·운명·타로)를 비로그인 상태로 사용하려 할 때 뜨는 로그인
 * 모달. 화면 전체를 블러 처리하고(backdrop-blur) 가운데에 흰 카드 + Google
 * 로그인 패널을 띄운다. 닫기(X)로 액션을 취소할 수 있다(브라우징은 계속 가능).
 */
export default function LoginRequiredModal({
  isOpen,
  onClose,
  callbackUrl,
  context = 'generic',
}: LoginRequiredModalProps) {
  const pathname = usePathname() ?? '/'
  const { locale } = useI18n()
  const normalizedLocale: 'ko' | 'en' = locale.toLowerCase().startsWith('ko') ? 'ko' : 'en'
  const isKo = normalizedLocale === 'ko'

  const [providersReady, setProvidersReady] = useState(false)
  const [mounted, setMounted] = useState(false)
  // 인앱 브라우저(인스타·스레드 등) — 구글 로그인이 외부 브라우저로 넘어가 저장된 질문이
  // 따라가지 않으므로, 그때는 '저장됨/바로 이어짐'을 약속하지 않는 기본 안내로 바꾼다.
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])
  useEffect(() => {
    if (isOpen) setInApp(isInAppBrowser())
  }, [isOpen])

  // 모달이 떠 있는 동안 배경 스크롤 잠금.
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = original
    }
  }, [isOpen])

  // ESC 로 닫기.
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) {
      return
    }
    void getProviders().then((p) => setProvidersReady(Boolean(p?.google)))
  }, [isOpen])

  if (!isOpen || !mounted) {
    return null
  }

  // 로그인 후 돌아올 곳 — 쿼리까지 그대로(구글·이메일 코드 공통). pathname 만 쓰면
  // ?persons=… 같은 쿼리가 빠져 로그인 뒤 같은 화면으로 못 돌아온다.
  const currentUrl = `${window.location.pathname}${window.location.search}` || pathname
  const copy = loginPromptCopy(context, normalizedLocale, { inApp })

  // createPortal — 부모 트리의 transform/filter 가 position:fixed 의 컨테이닝
  // 블록을 viewport 가 아닌 부모로 바꿔 모달이 화면 밖에 mount 되던 회귀 차단.
  // 오버레이는 스크롤 가능(overflow-y-auto) + 카드는 m-auto 로 가운데 — 카드가 화면보다 크면
  // (인앱 브라우저의 이메일 로그인 단계, iPhone SE 375×560 등) 위쪽부터 보이고 스크롤된다.
  // items-center 로 가운데 정렬하면 넘친 위·아래가 스크롤로도 닿지 않아 닫기(X)·제목·
  // "브라우저로 열기" 안내가 잘렸다(body 스크롤은 잠겨 있으므로).
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? '로그인 필요' : 'Sign in required'}
      onClick={onClose}
      data-testid="login-required-overlay"
      className="fixed inset-0 flex overflow-y-auto overscroll-contain px-4 py-6 backdrop-blur-md"
      // 인앱 브라우저 안내 배너(InAppBrowserNotice)가 위에 떠 있으면 그 높이만큼 아래에서
      // 시작한다 — 배너가 카드의 닫기(X)·제목을 가리던 문제(FX-03). 배너가 없으면 0.
      style={{
        zIndex: 'var(--z-modal-backdrop)',
        backgroundColor: 'rgba(7, 9, 26, 0.55)',
        paddingTop: 'calc(var(--inapp-notice-h, 0px) + 1.5rem)',
      }}
    >
      {/* 카드 내부 클릭이 backdrop(onClose)로 버블링되지 않도록 차단 */}
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="login-required-card"
        className="relative m-auto w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl sm:p-7"
      >
        {/* 닫기 버튼 */}
        <button
          type="button"
          onClick={onClose}
          aria-label={isKo ? '닫기' : 'Close'}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-black/5 hover:text-slate-600"
        >
          <svg
            viewBox="0 0 24 24"
            width={20}
            height={20}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>

        {/* 상단 로그인 아이콘 배지 */}
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-violet-100">
          <svg
            viewBox="0 0 24 24"
            width={26}
            height={26}
            fill="none"
            stroke="#6d28d9"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <polyline points="10 17 15 12 10 7" />
            <line x1="15" y1="12" x2="3" y2="12" />
          </svg>
        </div>

        {/* 서비스 카피 — 그라데이션 부제 */}
        <p className="text-center text-sm font-bold">
          <span className="text-violet-600">{isKo ? '사주' : 'Saju'}</span>
          <span className="text-slate-300"> · </span>
          <span className="text-indigo-500">{isKo ? '점성술' : 'Astrology'}</span>
          <span className="text-slate-300"> · </span>
          <span className="text-pink-500">{isKo ? '타로' : 'Tarot'}</span>
        </p>

        {/* 맥락별 카피 — 어디서 막혔는지(상담·궁합·타로)에 맞춰, 코드로 확인한 사실만
            (질문 저장·로그인 후 바로 이어짐·가입 보너스 액수와 기한). loginPrompt.ts 참고. */}
        <h2 className="mt-2 text-center text-2xl font-extrabold text-slate-900">{copy.title}</h2>

        <p className="mt-2 text-center text-[13px] text-slate-600">{copy.body}</p>
        <p className="mt-1 text-center text-[11.5px] text-slate-400">{copy.note}</p>

        {/* Google 로그인 + 약관 동의 (기존 패널 재사용, 흰 배경용 light variant) */}
        <div className="mt-5">
          <GoogleLoginPanel
            locale={normalizedLocale}
            callbackUrl={callbackUrl || currentUrl}
            providersReady={providersReady}
            variant="light"
          />
        </div>
      </div>
    </div>,
    document.body
  )
}
