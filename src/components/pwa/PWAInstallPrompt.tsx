'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { isStandalonePWA } from '@/lib/auth/detectPWA'
import { getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { BOTTOM_TOAST_STYLE } from '@/components/ui/bottomToastStyle'
import { useBottomOverlay } from '@/hooks/useBottomOverlay'

/**
 * "앱으로 설치하기" 안내 배너.
 *
 * 표시 조건:
 *   - 이미 PWA 모드면 X (`isStandalonePWA`)
 *   - 영구 dismiss (`destinypal:pwa:dismissed`) 안 했을 때
 *   - 생일 입력해서 1회 이상 서비스를 써본 사용자 (가치 체험 후)
 *
 * 플랫폼별 분기:
 *   - Chrome / Edge — `beforeinstallprompt` 이벤트 → 네이티브 다이얼로그
 *   - iOS Safari — 다이얼로그 미지원. "공유 → 홈 화면에 추가" 가이드
 *   - Firefox / Samsung / in-app webview — 자동 미노출 (지원 X)
 *
 * 사용처: MainPageClient (메인 페이지에서만 노출).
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

/**
 * locale prop 은 MainPageClient 가 useI18n 으로 이미 가지고 있는 값을
 * 그대로 전달 — useI18n() 추가 호출은 t() 만 위해서.
 */
export default function PWAInstallPrompt(_props: { locale: 'ko' | 'en' }) {
  const { t } = useI18n()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showBanner, setShowBanner] = useState(false)
  const [variant, setVariant] = useState<'install' | 'ios'>('install')
  // 떠 있는 동안 높이를 <html> 에 알려 메인 하단 입력창이 이 카드 바로 위에 서게 한다.
  // data-bottom-card(globals.css): 폰에서 홈 입력창에 글을 쓰는 동안 잠시 비켜 주고,
  // 쿠키 동의 배너가 떠 있으면 같은 자리에 겹치지 않게 배너가 닫힐 때까지 기다린다.
  const bannerRef = useRef<HTMLDivElement>(null)
  useBottomOverlay(bannerRef, showBanner)

  useEffect(() => {
    if (isStandalonePWA()) return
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

  return (
    <div
      ref={bannerRef}
      data-bottom-card="install"
      role="dialog"
      aria-label={t('pwa.installAriaLabel', 'Install as app')}
      className="fixed z-[var(--z-notification)] mx-auto max-w-sm rounded-xl border border-[#e7e5e4] bg-white p-2.5 shadow-[0_16px_36px_rgba(28,25,23,0.14)]"
      style={BOTTOM_TOAST_STYLE}
    >
      <div className="flex items-start gap-2">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgba(212,181,114,0.15)] text-base">
          📱
        </div>
        <div className="flex-1">
          <h3 className="text-[12.5px] font-semibold text-[#1c1917]">
            {t('pwa.installTitle', 'Quick access — install as app')}
          </h3>
          <p className="mt-0.5 text-[11px] leading-snug text-[#57534e]">
            {variant === 'install'
              ? t(
                  'pwa.installDescription',
                  'Opens faster than the browser, and you can get answer notifications.'
                )
              : t('pwa.iosGuide', 'Tap the share icon (↑) below → "Add to Home Screen".')}
          </p>
          <div className="mt-2 flex items-center gap-2">
            {variant === 'install' && (
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center rounded-full bg-[#1c1917] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#3a3530]"
              >
                {t('pwa.installButton', 'Install')}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="text-[11px] font-medium text-[#a8a29e] hover:text-[#1c1917]"
            >
              {t('common.later', 'Later')}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('common.close', 'Close')}
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#a8a29e] transition hover:bg-[#f5f4f1] hover:text-[#1c1917]"
        >
          ✕
        </button>
      </div>
    </div>
  )
}
