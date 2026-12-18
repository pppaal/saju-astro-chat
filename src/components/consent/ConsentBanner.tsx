'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useConsent } from '@/contexts/ConsentContext'
import { readStoredConsent } from '@/contexts/consentStorage'
import { useI18n } from '@/i18n/I18nProvider'
import { useBottomOverlay } from '@/hooks/useBottomOverlay'
import styles from './consentBanner.module.css'

export function ConsentBanner() {
  const { status, grant, deny } = useConsent()
  const { status: authStatus } = useSession()
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const [legalNeedsConsent, setLegalNeedsConsent] = useState<boolean | null>(null)

  // 로그인 직후 LegalConsentModal 이 강제로 떠 있을 가능성 — 그 위에 쿠키
  // 배너까지 겹치면 사용자가 두 개 모달을 동시에 처리해야 함.
  useEffect(() => {
    if (authStatus !== 'authenticated') {
      setLegalNeedsConsent(false)
      return
    }
    let cancelled = false
    fetch('/api/me/legal-consent')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return
        const data = (json?.data ?? json) as { needsConsent?: boolean } | null
        setLegalNeedsConsent(!!data?.needsConsent)
      })
      .catch(() => {
        if (!cancelled) setLegalNeedsConsent(false)
      })
    return () => {
      cancelled = true
    }
  }, [authStatus])

  // 배너는 선택이 저장돼 있지 않은 방문자에게만 뜬다. 재방문자의 저장된 선택은 ConsentProvider
  // 가 transition 으로 복원하므로 페이지가 하이드레이션되는 동안 status 가 잠시 'pending' 으로
  // 남는다 — 그 사이에도 배너가 한 프레임도 뜨지 않게 저장값을 직접 확인한다(같은 키 · 같은 값).
  useEffect(() => {
    setVisible(status === 'pending' && legalNeedsConsent === false && readStoredConsent() === null)
  }, [status, legalNeedsConsent])

  // 배너가 떠 있는 동안 그 높이를 <html> 에 알린다(useBottomOverlay) — 홈은 하단
  // 입력창을 배너 바로 위에 세우고 페이지 끝을 배너만큼 띄워, 둘이 겹치지 않으면서
  // 첫 화면에 입력창이 보이게 한다(main-page.module.css). 타로 · 상담사 입력창도 같은
  // 값으로 배너 위에 선다(ChatInputArea.module.css). data-bottom-card(globals.css):
  // 폰에서 홈 입력창에 글을 쓰는 동안 잠시 비켜 주고, 떠 있는 동안 앱 설치 안내는
  // 같은 자리에 겹쳐 뜨지 않고 기다린다. 모달 대화창(aria-modal — 생년월일 창, 궁합 상담사의
  // 두 사람 정보 창, 메뉴 서랍 등)과 그 자리에 선 페이지 안 생년월일 카드(처음 온 /calendar —
  // data-bottom-cards-aside)가 떠 있는 동안에도 비켜 섰다가 사라지면 다시 뜬다
  // (globals.css) — 동의 상태는 그대로다.
  const bannerRef = useRef<HTMLDivElement>(null)
  useBottomOverlay(bannerRef, visible)

  if (!visible) {
    return null
  }

  return (
    <div
      ref={bannerRef}
      data-bottom-card="consent"
      className={styles.banner}
      role="dialog"
      aria-live="polite"
      aria-labelledby="consent-banner-title"
      aria-describedby="consent-banner-desc"
    >
      <div className={styles.text}>
        <strong id="consent-banner-title" className={styles.title}>
          {t('consent.title', 'Help us improve')}
        </strong>
        <p id="consent-banner-desc" className={styles.description}>
          {t(
            'consent.description',
            'We anonymously track which features help you, to keep improving the app. Rejecting still lets you use every feature.'
          )}{' '}
          <Link
            href="/policy/privacy"
            className={styles.policyLink}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('consent.policyLink', 'Privacy Policy')}
          </Link>
        </p>
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            deny()
            setVisible(false)
          }}
        >
          {t('consent.reject', 'No thanks')}
        </button>
        <button
          type="button"
          className={styles.primary}
          onClick={() => {
            grant()
            setVisible(false)
          }}
        >
          {t('consent.accept', 'OK')}
        </button>
      </div>
    </div>
  )
}
