'use client'

import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { isStandalonePWA } from '@/lib/auth/detectPWA'
import { getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { Button, IconButton } from '@/components/site/Button'
import { CloseMark } from '@/components/site/icons'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import styles from '@/components/home/home.module.css'

/**
 * "앱으로 설치하기" 한 줄 — 홈의 다섯 칸 아래, 맨 끝에 조용히 선다(띠를 가리는 카드가 아니다).
 *
 * 표시 조건:
 *   - 이미 PWA 모드면 X (`isStandalonePWA`)
 *   - 인앱 브라우저(인스타그램 등)면 X — 거기서는 설치할 수 없다
 *   - 영구 dismiss (`destinypal:pwa:dismissed`) 안 했을 때
 *   - 생일 입력해서 1회 이상 서비스를 써본 사용자 (가치 체험 후)
 *
 * 플랫폼별 분기:
 *   - Chrome / Edge — `beforeinstallprompt` 이벤트 → 네이티브 다이얼로그
 *   - iOS Safari — 다이얼로그 미지원. "공유 → 홈 화면에 추가" 가이드
 *   - Firefox / Samsung — 자동 미노출 (지원 X)
 *
 * 사용처: HomeMore (메인 페이지에서만 노출).
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const PWA_DISMISSED_KEY = 'destinypal:pwa:dismissed'

/**
 * 영구 dismiss 했는지. 사이트 데이터를 막은 브라우저(사파리 · 크롬 "쿠키 차단" 등)에선 localStorage
 * 를 읽기만 해도 SecurityError 가 난다 — 그대로 두면 effect 에서 던져 홈(/) 전체가 "Something went
 * wrong" 화면으로 바뀌었다. 못 읽으면 닫기도 저장되지 않아 매번 다시 뜰 테니, 닫은 것으로 보고 띄우지
 * 않는다.
 */
function isDismissed(): boolean {
  try {
    return localStorage.getItem(PWA_DISMISSED_KEY) === '1'
  } catch {
    return true
  }
}

function isIOSSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const isIOS = /iPhone|iPad|iPod/.test(ua)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
  return isIOS && isSafari
}

export default function PWAInstallPrompt() {
  const { t } = useI18n()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showBanner, setShowBanner] = useState(false)
  const [variant, setVariant] = useState<'install' | 'ios'>('install')

  useEffect(() => {
    if (isStandalonePWA() || isInAppBrowser()) return
    if (isDismissed()) return
    if (!getStoredBirthInfo()?.birthDate) return

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      setVariant('install')
      setShowBanner(true)
    }
    window.addEventListener('beforeinstallprompt', handler)

    if (isIOSSafari()) {
      setVariant('ios')
      setShowBanner(true)
    }

    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const dismiss = useCallback(() => {
    setShowBanner(false)
    try {
      localStorage.setItem(PWA_DISMISSED_KEY, '1')
    } catch {
      /* private mode — non-fatal */
    }
  }, [])

  const handleInstall = useCallback(async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      dismiss()
    }
    setDeferredPrompt(null)
  }, [deferredPrompt, dismiss])

  if (!showBanner) return null

  const install = variant === 'install'
  return (
    <section aria-labelledby="install-title" className={styles.install}>
      <div>
        <strong id="install-title">
          {install
            ? t('pwa.installTitle', 'Install DestinyPal as an app')
            : t('pwa.iosTitle', 'Put DestinyPal on your home screen')}
        </strong>
        <p>
          {install
            ? t('pwa.installDescription', 'It gets its own icon, so you can open it right away.')
            : t('pwa.iosGuide', 'In Safari, tap Share, then “Add to Home Screen”.')}
        </p>
      </div>
      {install && (
        <Button kind="second" compact onClick={handleInstall}>
          {t('pwa.installButton', 'Install')}
        </Button>
      )}
      <IconButton label={t('common.close', 'Close')} onClick={dismiss}>
        <CloseMark />
      </IconButton>
    </section>
  )
}
