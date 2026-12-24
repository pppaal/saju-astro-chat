'use client'

/**
 * 로그인했지만 계정에 쓸 수 있는 생일이 없을 때, 묻기 전에 이 기기에 남은 생일을 먼저 본다 — 손님으로
 * 달력을 보던 사람에게 로그인했다고 다시 묻지 않게.
 *
 * 있으면 손님과 같은 길(주소에 싣기 — BirthGate)로 연다. 계정에는 쓰지 않고, 화면에 생일을 찍지 않는다.
 * 계정에 다른 생일이 있으면 계정이 이긴다. 같은 주소가 방금 실패했거나 서버가 그 주소도 못 읽었으면
 * 다시 보내지 않고 children(안내 카드)을 보여 준다.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { sameBirth, type AccountBirth } from '@/app/(main)/birthAccountSync'
import { buildReportBirthQuery, getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { birthRouteFailedRecently, sameBirthQuery } from '@/components/birth/birthRouteFailure'

export default function DeviceBirthFirst({
  locale,
  children,
}: {
  locale: 'ko' | 'en'
  children: ReactNode
}) {
  const router = useRouter()
  const base = usePathname()
  // 주소가 바뀌면 다시 본다 — 보낸 주소를 서버가 못 읽어 같은 카드가 와도 '불러오는 중…'에 멈추지 않는다.
  const search = useSearchParams()?.toString() ?? ''
  const [ask, setAsk] = useState(false)

  useEffect(() => {
    const info = getStoredBirthInfo()
    const target = buildReportBirthQuery(info, locale)
    if (!info || birthRouteFailedRecently(base, target) || sameBirthQuery(search, target)) {
      setAsk(true)
      return
    }
    let stale = false
    const open = async () => {
      const res = await fetch('/api/me/profile', {
        credentials: 'include',
        // 답이 없으면 8초 뒤엔 오류 때처럼 기기의 생일로 연다. 오래된 사파리에는 timeout 이 없다.
        signal: AbortSignal.timeout?.(8000),
      }).catch(() => null)
      const data = res?.ok ? await res.json().catch(() => null) : null
      if (stale) return
      const own: AccountBirth | undefined = data?.user
      if (own?.birthDate && !sameBirth(own, info)) setAsk(true)
      else router.replace(`${base}?${target}`)
    }
    void open()
    return () => {
      stale = true
    }
  }, [base, search, locale, router])

  if (ask) return children
  return (
    <main className="flex min-h-[60vh] items-center justify-center text-sm opacity-70">
      {locale === 'ko' ? '불러오는 중…' : 'Loading…'}
    </main>
  )
}
