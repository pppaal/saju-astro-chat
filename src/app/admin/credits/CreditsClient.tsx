'use client'

import { useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import GrantCreditsClient from '../grant-credits/GrantCreditsClient'
import RefundClient from '../refunds/RefundClient'

// 지급/환불을 한 화면에서. 유저 상세에서 ?tab=grant&user= / ?tab=refund&pid= 로
// 딥링크되면 해당 탭이 열리고 입력값이 자동 채워진다. 탭을 바꾸면 ?tab= 도
// 바꿔 새로고침·뒤로가기에도 같은 탭이 열리고, 두 폼은 숨기기만 해 입력값이
// 탭 전환으로 사라지지 않는다.
type Tab = 'grant' | 'refund'

export default function CreditsClient() {
  const params = useSearchParams()
  const initialTab: Tab = params.get('tab') === 'refund' ? 'refund' : 'grant'
  const [tab, setTab] = useState<Tab>(initialTab)
  const router = useRouter()
  const pathname = usePathname()

  const selectTab = (t: Tab) => {
    setTab(t)
    const next = new URLSearchParams(params.toString())
    next.set('tab', t)
    router.replace(`${pathname}?${next.toString()}`, { scroll: false })
  }

  const user = params.get('user') ?? ''
  const pid = params.get('pid') ?? ''

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-stone-900">크레딧 관리</h1>
        <p className="mt-1 text-sm text-stone-500">보너스 크레딧 지급 · 크레딧팩 환불</p>
      </div>

      <div className="mb-6 inline-flex gap-1 rounded-full border border-stone-200 bg-white p-1">
        {(['grant', 'refund'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => selectTab(t)}
            aria-pressed={tab === t}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === t ? 'bg-stone-900 text-white' : 'text-stone-500 hover:bg-stone-100'
            }`}
          >
            {t === 'grant' ? '지급(충전)' : '환불'}
          </button>
        ))}
      </div>

      <div hidden={tab !== 'grant'}>
        <GrantCreditsClient embedded initialUserId={user} />
      </div>
      <div hidden={tab !== 'refund'}>
        <div>
          <RefundClient embedded initialPaymentId={pid} />
          <a
            href="https://dashboard.stripe.com/payments"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex min-h-[44px] items-center text-base font-medium text-stone-600 underline underline-offset-2 hover:text-stone-900"
          >
            ↗ Stripe에서 결제 확인하기
          </a>
        </div>
      </div>
    </div>
  )
}
