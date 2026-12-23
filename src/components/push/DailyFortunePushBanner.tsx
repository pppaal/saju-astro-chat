'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useI18n } from '@/i18n/I18nProvider'
import {
  isPushConfigured,
  isPushSupported,
  getExistingPushSubscription,
  subscribeToDailyFortunePush,
  unsubscribeFromDailyFortunePush,
} from '@/lib/push/subscribe'
import { BOTTOM_TOAST_STYLE } from '@/components/ui/bottomToastStyle'

/**
 * "매일 아침 오늘의 운세 알림 받기" 옵트인 배너 — 캘린더 페이지 하단.
 *
 * 표시 조건:
 *   - 로그인한 회원 (알림은 회원에게만 보낸다)
 *   - VAPID 키 설정 + 브라우저 푸시 지원 (iOS 는 설치형 PWA 만)
 *   - localStorage 로 "닫기" 영구 기억 (`destinypal:push:daily-fortune:dismissed`)
 *
 * 이미 구독 상태면 해제 토글을 보여준다. 권한이 거부돼 있으면 안내만.
 * "켜져 있어요"는 서버가 받았다고 답했을 때만 말한다 — 브라우저에만 남은 구독으로는 알림이 안 온다.
 * 브라우저의 구독은 하나뿐이라, 누가 켰는지 기기에 적어 둔다. 같은 컴퓨터를 쓰는 다른 회원에게는
 * 새로 권하고, 그 회원이 직접 켤 때만 옮긴다.
 * 스타일은 PWAInstallPrompt 배너와 동일한 디자인 토큰(카드/스톤 톤)을 따른다.
 */

const PUSH_DISMISSED_KEY = 'destinypal:push:daily-fortune:dismissed'
const PUSH_MEMBER_KEY = 'destinypal:push:daily-fortune:member'

/** 이 브라우저에서 알림을 켠 회원의 id. 켜져 있지 않거나 모르면 null. */
function memberWhoTurnedOn(): string | null {
  try {
    return localStorage.getItem(PUSH_MEMBER_KEY)
  } catch {
    return null
  }
}

function rememberWhoTurnedOn(memberId: string | null | undefined) {
  try {
    if (memberId) localStorage.setItem(PUSH_MEMBER_KEY, memberId)
    else localStorage.removeItem(PUSH_MEMBER_KEY)
  } catch {
    /* private mode — 다음 방문에 다시 권할 뿐이다 */
  }
}

type BannerState = 'hidden' | 'optin' | 'subscribed' | 'denied' | 'failed'

export default function DailyFortunePushBanner({ locale }: { locale: 'ko' | 'en' }) {
  const { t } = useI18n()
  const { status, data: session } = useSession()
  const isMember = status === 'authenticated'
  const memberId = session?.user?.id
  const [state, setState] = useState<BannerState>('hidden')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isMember || !isPushConfigured() || !isPushSupported()) return
    try {
      if (localStorage.getItem(PUSH_DISMISSED_KEY) === '1') return
    } catch {
      /* private mode */
    }

    let cancelled = false
    const look = async () => {
      // 이 회원이 켠 구독이 브라우저에 있으면 서버에도 한 번 더 알린다(같은 행을 덮어쓴다).
      const isOn =
        memberId === memberWhoTurnedOn() &&
        (await getExistingPushSubscription()) !== null &&
        Notification.permission === 'granted' &&
        (await subscribeToDailyFortunePush(locale)).status === 'subscribed'
      if (cancelled) return
      if (isOn) {
        setState('subscribed')
      } else if (Notification.permission === 'denied') {
        // 권한 차단 상태 — 눌러도 소용없으니 배너를 띄우지 않는다.
        setState('hidden')
      } else {
        setState('optin')
      }
    }
    void look()
    return () => {
      cancelled = true
    }
  }, [isMember, memberId, locale])

  const dismiss = useCallback(() => {
    setState('hidden')
    try {
      localStorage.setItem(PUSH_DISMISSED_KEY, '1')
    } catch {
      /* private mode — non-fatal */
    }
  }, [])

  const handleSubscribe = useCallback(async () => {
    setBusy(true)
    const result = await subscribeToDailyFortunePush(locale)
    // 서버가 받지 않았으면 브라우저에 만든 구독도 되돌린다.
    if (result.status === 'error') await unsubscribeFromDailyFortunePush()
    rememberWhoTurnedOn(result.status === 'subscribed' ? memberId : null)
    setBusy(false)
    if (result.status === 'subscribed') setState('subscribed')
    else if (result.status === 'denied') {
      // 브라우저가 묻는 창을 답 없이 닫은 것(default)은 막힌 게 아니다 — 카드는 그대로, 다시 누를 수 있다.
      if (Notification.permission === 'denied') setState('denied')
    } else if (result.status === 'unsupported' || result.status === 'not_configured') {
      setState('hidden')
    } else setState('failed')
  }, [locale, memberId])

  const handleUnsubscribe = useCallback(async () => {
    setBusy(true)
    await unsubscribeFromDailyFortunePush()
    rememberWhoTurnedOn(null)
    setBusy(false)
    setState('optin')
  }, [])

  if (!isMember || state === 'hidden') return null

  return (
    <div
      role="dialog"
      aria-label={t('push.dailyFortuneAriaLabel', 'Daily fortune notifications')}
      className="fixed z-[var(--z-notification)] mx-auto max-w-sm rounded-xl border border-[#e7e5e4] bg-white p-2.5 shadow-[0_16px_36px_rgba(28,25,23,0.14)]"
      // 폰에서 전역 [role='dialog'] 규칙이 화면 전체로 늘리지 않게 위치는 인라인으로.
      style={BOTTOM_TOAST_STYLE}
    >
      <div className="flex items-start gap-2">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgba(212,181,114,0.15)] text-base">
          🌅
        </div>
        <div className="flex-1">
          <h3 className="text-[12.5px] font-semibold text-[#1c1917]">
            {/* 발송은 13:00 UTC 한 번 — 미국 동부 아침 8~9시지만 서부는 새벽 5~6시라 EN 은
                '아침'을 약속하지 않는다(감사 ai-text-15). */}
            {t('push.dailyFortuneTitle', 'Get your daily fortune')}
          </h3>
          <p aria-live="polite" className="mt-0.5 text-[11px] leading-snug text-[#57534e]">
            {state === 'denied'
              ? t(
                  'push.permissionDenied',
                  'Notifications are blocked. Allow them in your browser settings.'
                )
              : state === 'subscribed'
                ? t('push.dailyFortuneEnabled', 'Daily fortune notifications are on.')
                : state === 'failed'
                  ? locale === 'ko'
                    ? '알림을 켜지 못했어요. 지금은 꺼져 있어요. 잠시 후 다시 눌러 주세요.'
                    : 'That didn’t work, so notifications are off for now. Please try again in a moment.'
                  : t(
                      'push.dailyFortuneDescription',
                      'One line of fortune for your day, sent once a day.'
                    )}
          </p>
          <div className="mt-2 flex items-center gap-2">
            {(state === 'optin' || state === 'failed') && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSubscribe}
                className="inline-flex items-center rounded-full bg-[#1c1917] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#3a3530] disabled:opacity-60"
              >
                {t('push.enableButton', 'Turn on')}
              </button>
            )}
            {state === 'subscribed' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleUnsubscribe}
                className="inline-flex items-center rounded-full border border-[#d6d3d1] px-3 py-1 text-[11px] font-medium text-[#1c1917] hover:bg-[#f5f4f1] disabled:opacity-60"
              >
                {t('push.disableButton', 'Turn off')}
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
