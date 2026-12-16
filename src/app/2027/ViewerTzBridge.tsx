'use client'

/* /2027 — 보는 사람 기기 tz 를 ?vtz= 로 붙여 다시 연다(한 번만).
   입춘 2027 은 UTC 2월 4일 01:46 — 미국 시간대에선 2월 3일 저녁이라, 날짜를 서버가 그 사람
   시간으로 쓰려면 기기 tz 가 필요하다. 기기 tz 를 못 읽으면 'unknown' 을 실어 서버가 출생 tz 로
   쓰게 한다(루프 없음). */

import { useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

export default function ViewerTzBridge({ lang }: { lang: 'ko' | 'en' }) {
  const router = useRouter()
  const pathname = usePathname() ?? '/2027'
  const sp = useSearchParams()
  const done = useRef(false)

  useEffect(() => {
    if (done.current) return
    done.current = true
    let tz = 'unknown'
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown'
    } catch {
      /* 기기 tz 를 못 읽으면 서버가 출생 tz 로 쓴다 */
    }
    const next = new URLSearchParams(sp?.toString() ?? '')
    next.set('vtz', tz)
    router.replace(`${pathname}?${next.toString()}`)
  }, [router, pathname, sp])

  return (
    <main className="flex min-h-[60vh] items-center justify-center text-sm opacity-70">
      {lang === 'ko' ? '불러오는 중…' : 'Loading…'}
    </main>
  )
}
