'use client'

import { useEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'

// ko/en 쌍 — 로케일은 I18nProvider(스위치 경유)가 정한다. 영어 전용 중엔 항상 en.
const OFFLINE_COPY = {
  ko: {
    onlineTitle: '다시 연결되었습니다!',
    offlineTitle: '오프라인 상태입니다',
    onlineBody: '잠시 후 메인 페이지로 이동합니다...',
    offlineBody: '인터넷 연결을 확인해주세요. 연결되면 자동으로 복구됩니다.',
    retry: '다시 시도',
    tipsTitle: '오프라인에서 할 수 있는 것들',
    tips: [
      '이전에 본 페이지는 캐시에서 볼 수 있습니다',
      '앱을 설치하면 더 빠르게 접근할 수 있습니다',
      'Wi-Fi나 데이터를 확인해주세요',
    ],
  },
  en: {
    onlineTitle: 'You’re back online!',
    offlineTitle: 'You’re offline',
    onlineBody: 'Taking you to the home page in a moment...',
    offlineBody: 'Check your internet connection. We’ll pick up again as soon as you’re back.',
    retry: 'Try again',
    tipsTitle: 'What you can do offline',
    tips: [
      'Pages you’ve already visited can still open from the cache',
      'Install the app for faster access',
      'Check your Wi-Fi or mobile data',
    ],
  },
} as const

export default function OfflinePage() {
  const { locale } = useI18n()
  const copy = OFFLINE_COPY[locale === 'ko' ? 'ko' : 'en']
  const [isOnline, setIsOnline] = useState(false)
  // Track the pending auto-redirect so a flaky network that drops out
  // again within the 1s grace period cancels the navigation instead of
  // landing the user on /  with no connection.
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setIsOnline(navigator.onLine)

    const cancelPendingRedirect = () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current)
        redirectTimerRef.current = null
      }
    }

    const handleOnline = () => {
      setIsOnline(true)
      // Don't stack timers if `online` fires repeatedly on a flaky
      // connection — clear the previous redirect first.
      cancelPendingRedirect()
      redirectTimerRef.current = setTimeout(() => {
        redirectTimerRef.current = null
        // 오프라인 폴백은 "원래 가려던 URL" 을 그대로 유지한 채 이 페이지
        // 내용만 보여준다(SW document fallback). 따라서 reload() 하면 홈(/)
        // 이 아니라 사용자가 보던 페이지(예: 운명상담사)로 그대로 복귀한다.
        // 예전엔 location.href='/' 라 다른 앱 갔다 오면 홈으로 튕겼음.
        if (window.location.pathname === '/offline') {
          // SW 오프라인 폴백 페이지라 클라이언트 라우터 대신 전체 로드가 맞다(청크 미보장).
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = '/'
        } else {
          window.location.reload()
        }
      }, 1000)
    }

    const handleOffline = () => {
      setIsOnline(false)
      // Cancel the pending redirect; the user is offline again so '/'
      // would just fail silently.
      cancelPendingRedirect()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      cancelPendingRedirect()
    }
  }, [])

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md mx-auto">
        {/* Offline Icon */}
        <div className="mb-8">
          <svg
            className="w-24 h-24 mx-auto text-[#d4b572]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a5 5 0 01-.707-7.364m1.414 5.95l-2.829 2.829m0 0l-3.536 3.536M3 3l3.536 3.536"
            />
          </svg>
        </div>

        {/* Status Message */}
        <h1 className="text-3xl font-bold text-white mb-4">
          {isOnline ? copy.onlineTitle : copy.offlineTitle}
        </h1>

        <p className="text-gray-300 mb-8">{isOnline ? copy.onlineBody : copy.offlineBody}</p>

        {/* Retry Button */}
        {!isOnline && (
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-3 bg-[#d4b572] hover:bg-[#e8cc8a] text-[#1c1917] rounded-full font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#d4b572] focus:ring-offset-2 focus:ring-offset-[#07091a]"
          >
            {copy.retry}
          </button>
        )}

        {/* Loading indicator when online */}
        {isOnline && (
          <div className="flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#d4b572]" />
          </div>
        )}

        {/* Tips */}
        <div className="mt-12 p-4 bg-slate-800/50 rounded-lg border border-slate-700">
          <h2 className="text-sm font-semibold text-[#e8cc8a] mb-2">{copy.tipsTitle}</h2>
          <ul className="text-sm text-gray-400 space-y-1 text-left">
            {copy.tips.map((tip) => (
              <li key={tip}>• {tip}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
