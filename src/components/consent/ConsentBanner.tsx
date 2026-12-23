'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useConsent } from '@/contexts/ConsentContext'
import { readStoredConsent } from '@/contexts/consentStorage'
import { useI18n } from '@/i18n/I18nProvider'
import { Button } from '@/components/site/Button'
import { EdgeCard } from '@/components/site/EdgeCard'
import { TextLink } from '@/components/site/TextLink'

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

  // 자리 · 높이 알림(--bottom-overlay-h) · 비켜 서기 규칙은 EdgeCard 와 globals.css [data-bottom-card]
  // 에 있다: 폰에서 하단 입력창에 글을 쓰는 동안, 모달 대화창(aria-modal)이나 페이지 안 생년월일 카드
  // (data-bottom-cards-aside)가 떠 있는 동안 비켜 섰다가 돌아온다 — 동의 상태는 그대로다. 앱 설치 ·
  // 알림 안내는 이 배너에 답할 때까지 기다린다.
  if (!visible) {
    return null
  }

  // EU EDPB: 거절도 수락만큼 쉬워야 한다 — 두 버튼은 같은 크기다(EdgeCard).
  return (
    <EdgeCard
      data-bottom-card="consent"
      id="consent-banner"
      title={t('consent.title', 'Help us improve')}
      text={
        <>
          {t(
            'consent.description',
            'We anonymously track which features help you, to keep improving the app. Rejecting still lets you use every feature.'
          )}{' '}
          <TextLink href="/policy/privacy" newTab>
            {t('consent.policyLink', 'Privacy Policy')}
          </TextLink>
        </>
      }
    >
      <Button
        kind="second"
        compact
        onClick={() => {
          deny()
          setVisible(false)
        }}
      >
        {t('consent.reject', 'No thanks')}
      </Button>
      <Button
        compact
        onClick={() => {
          grant()
          setVisible(false)
        }}
      >
        {t('consent.accept', 'OK')}
      </Button>
    </EdgeCard>
  )
}
