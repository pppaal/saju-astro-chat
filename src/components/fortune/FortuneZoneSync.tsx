'use client'

/**
 * 띠 운세의 '오늘'을 기기의 존에 맞춘다(사이트 점검 FX-08).
 *
 * 서버는 dp_tz 쿠키 → IP 존 → 기본(뉴욕)으로 오늘을 센다. 처음 온 손님은 쿠키가 없으니, 여기서
 * 기기 존(Intl)을 dp_tz 에 적어 둔다(달력과 같은 쿠키). 서버가 그린 날짜가 기기의 오늘과 다를 때만
 * 한 번 새로 받는다(router.refresh) — 같으면 아무것도 하지 않는다. 같은 날짜로 두 번 새로 받지
 * 않도록 sessionStorage 로 막는다(쿠키가 막힌 브라우저에서 무한 새로고침 방지).
 */

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  VIEWER_TZ_COOKIE,
  deviceTimeZone,
  readBrowserCookie,
  writeBrowserCookie,
} from '@/lib/datetime/dayBasisShared'

const REFRESH_GUARD_PREFIX = 'dp_fortune_day_refreshed:'

function deviceDate(timeZone: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    return null
  }
}

export default function FortuneZoneSync({ serverDate }: { serverDate: string }) {
  const router = useRouter()
  useEffect(() => {
    const device = deviceTimeZone()
    if (!device) return
    if (readBrowserCookie(VIEWER_TZ_COOKIE) !== device) {
      if (!writeBrowserCookie(VIEWER_TZ_COOKIE, device)) return
    }
    const today = deviceDate(device)
    if (!today || today === serverDate) return
    const guard = `${REFRESH_GUARD_PREFIX}${today}`
    try {
      if (sessionStorage.getItem(guard)) return
      sessionStorage.setItem(guard, '1')
    } catch {
      return
    }
    router.refresh()
  }, [serverDate, router])
  return null
}
