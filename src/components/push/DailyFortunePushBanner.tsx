'use client'

import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import {
  isPushConfigured,
  isPushSupported,
  getExistingPushSubscription,
  subscribeToDailyFortunePush,
  unsubscribeFromDailyFortunePush,
} from '@/lib/push/subscribe'
import { Button, IconButton } from '@/components/site/Button'
import { EdgeCard } from '@/components/site/EdgeCard'
import { CloseMark } from '@/components/site/icons'

/**
 * "매일 아침 오늘의 운세 알림 받기" 옵트인 배너 — 캘린더 페이지 하단.
 *
 * 표시 조건:
 *   - VAPID 키 설정 + 브라우저 푸시 지원 (iOS 는 설치형 PWA 만)
 *   - localStorage 로 "닫기" 영구 기억 (`destinypal:push:daily-fortune:dismissed`)
 *
 * 이미 구독 상태면 해제 토글을 보여준다. 권한이 거부돼 있으면 안내만.
 */

const PUSH_DISMISSED_KEY = 'destinypal:push:daily-fortune:dismissed'

type BannerState = 'hidden' | 'optin' | 'subscribed' | 'denied'

export default function DailyFortunePushBanner({ locale }: { locale: 'ko' | 'en' }) {
  const { t } = useI18n()
  const [state, setState] = useState<BannerState>('hidden')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isPushConfigured() || !isPushSupported()) return
    try {
      if (localStorage.getItem(PUSH_DISMISSED_KEY) === '1') return
    } catch {
      /* private mode */
    }

    let cancelled = false
    void getExistingPushSubscription().then((subscription) => {
      if (cancelled) return
      if (subscription) {
        setState('subscribed')
      } else if (Notification.permission === 'denied') {
        // 권한 차단 상태 — 눌러도 소용없으니 배너를 띄우지 않는다.
        setState('hidden')
      } else {
        setState('optin')
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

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
    setBusy(false)
    if (result.status === 'subscribed') setState('subscribed')
    else if (result.status === 'denied') {
      // 브라우저가 묻는 창을 답 없이 닫은 것(default)은 막힌 게 아니다 — 카드는 그대로, 다시 누를 수 있다.
      if (Notification.permission === 'denied') setState('denied')
    } else if (result.status === 'unsupported' || result.status === 'not_configured') {
      setState('hidden')
    }
    // 'error' 는 상태 유지 — 재시도 가능
  }, [locale])

  const handleUnsubscribe = useCallback(async () => {
    setBusy(true)
    await unsubscribeFromDailyFortunePush()
    setBusy(false)
    setState('optin')
  }, [])

  if (state === 'hidden') return null

  return (
    <EdgeCard
      data-bottom-card="push"
      id="push-card"
      // 발송은 13:00 UTC 한 번 — 미국 동부 아침 8~9시지만 서부는 새벽 5~6시라 '아침'을 약속하지
      // 않는다(감사 ai-text-15).
      title={t('push.dailyFortuneTitle', 'Get your daily fortune')}
      text={
        state === 'denied'
          ? t(
              'push.permissionDenied',
              'Notifications are blocked. Allow them in your browser settings.'
            )
          : state === 'subscribed'
            ? t('push.dailyFortuneEnabled', 'Daily fortune notifications are on.')
            : t('push.dailyFortuneDescription', 'One line, once a day.')
      }
      cross={
        <IconButton label={t('common.close', 'Close')} onClick={dismiss}>
          <CloseMark />
        </IconButton>
      }
    >
      {state === 'optin' && (
        <Button compact busy={busy} onClick={handleSubscribe}>
          {t('push.enableButton', 'Turn on')}
        </Button>
      )}
      {state === 'subscribed' && (
        <Button kind="second" compact busy={busy} onClick={handleUnsubscribe}>
          {t('push.disableButton', 'Turn off')}
        </Button>
      )}
    </EdgeCard>
  )
}
