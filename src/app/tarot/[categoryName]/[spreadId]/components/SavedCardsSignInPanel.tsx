'use client'

// 비로그인 방문자가 카드를 다 고른 뒤 화면 아래에 뜨는 가입 안내(FX-01). 예전엔 여기서
// 뽑기 API 가 401 을 내 '인증이 필요합니다' 한국어 에러 화면으로 끝났다. 이제 고른 카드는
// 화면 위 슬롯에 그대로 두고, 로그인 모달과 같은 문구(loginPromptCopy 'tarot_cards')로
// 가입을 권한다. 모달을 닫아도 이 패널의 버튼으로 다시 열 수 있다.
// 인앱 브라우저(인스타·스레드 등)에선 로그인이 바깥 브라우저로 넘어가 고른 자리가 따라가지
// 않으므로, 모달과 똑같이 '저장됨' 약속 없는 기본 문구로 바꾼다.

import React, { useEffect, useState } from 'react'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import { loginPromptCopy } from '@/lib/auth/loginPrompt'
import { enabledLocale } from '@/i18n/localeSwitch'

export interface SavedCardsSignInPanelProps {
  language: string
  onSignIn: () => void
  onPickAgain: () => void
}

export function SavedCardsSignInPanel({
  language,
  onSignIn,
  onPickAgain,
}: SavedCardsSignInPanelProps) {
  const locale = enabledLocale(language)
  const isKo = locale === 'ko'
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isInAppBrowser())
  }, [])
  const copy = loginPromptCopy('tarot_cards', locale, { inApp })

  return (
    <div
      role="region"
      aria-label={isKo ? '가입 안내' : 'Sign up to see your reading'}
      data-testid="saved-cards-signin-panel"
      className="fixed inset-x-0 bottom-0 z-[60] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4"
      style={{
        background: 'linear-gradient(180deg, rgba(5,5,15,0) 0%, rgba(5,5,15,0.92) 28%)',
      }}
    >
      <div className="mx-auto w-full max-w-md rounded-2xl border border-amber-700/40 bg-[#0b0a18]/95 p-5 text-center shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-md">
        <h2 className="text-base font-semibold tracking-wide text-amber-100">{copy.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-amber-50/75">{copy.body}</p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-4 w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-[#14110a] transition-colors hover:bg-amber-400"
        >
          {isKo ? '무료로 가입하고 리딩 보기' : 'Sign up free to see my reading'}
        </button>
        <button
          type="button"
          onClick={onPickAgain}
          className="mt-2 w-full rounded-xl px-4 py-2 text-xs text-amber-100/60 underline-offset-4 hover:text-amber-100/90 hover:underline"
        >
          {isKo ? '다른 카드 고르기' : 'Pick different cards'}
        </button>
        <p className="mt-1 text-[11px] text-amber-50/40">{copy.note}</p>
      </div>
    </div>
  )
}
