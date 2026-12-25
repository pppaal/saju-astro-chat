'use client'

// 비로그인 방문자가 카드를 다 고른 뒤에 보는 가입 안내(FX-01). 예전엔 여기서 뽑기 API 가 401 을 내
// '인증이 필요합니다' 한국어 에러 화면으로 끝났다. 이제 고른 카드는 위 자리에 그대로 두고, 로그인
// 모달과 같은 문구(loginPromptCopy 'tarot_cards')로 가입을 권한다. 모달을 닫아도 이 버튼으로 다시 연다.
// 인앱 브라우저(인스타·스레드 등)에선 로그인이 바깥 브라우저로 넘어가 고른 자리가 따라가지 않으므로,
// 모달과 똑같이 '저장됨' 약속 없는 기본 문구로 바꾼다.

import { useEffect, useState } from 'react'
import { Button } from '@/components/site/Button'
import site from '@/components/site/site.module.css'
import { enabledLocale } from '@/i18n/localeSwitch'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import { loginPromptCopy } from '@/lib/auth/loginPrompt'
import styles from '../reading.module.css'
import { READING_WORDS } from '../words'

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
  const words = READING_WORDS[locale].guest
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isInAppBrowser())
  }, [])
  const copy = loginPromptCopy('tarot_cards', locale, { inApp })

  return (
    <div
      role="region"
      aria-label={words.label}
      data-testid="saved-cards-signin-panel"
      className={styles.guest}
    >
      <h2 className={site.h2}>{copy.title}</h2>
      <p>{copy.body}</p>
      <div className={site.actions}>
        <Button onClick={onSignIn}>{words.signUp}</Button>
        <Button kind="quiet" onClick={onPickAgain}>
          {words.other}
        </Button>
      </div>
      <p className={styles.note}>{copy.note}</p>
    </div>
  )
}
