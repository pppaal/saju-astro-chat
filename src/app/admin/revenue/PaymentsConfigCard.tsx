'use client'

// 결제 설정 점검(읽기 전용) — 팩별 Stripe Price env·통화·금액이 pricing.ts 와 맞는지,
// Apple Pay / Google Pay 가 Checkout 기본 설정에서 켜져 있는지. Stripe 에 아무것도 쓰지 않는다.
// 페이지를 열 때마다 Stripe 를 7번 부르지 않도록 버튼을 눌렀을 때만 조회한다(서버 1분 캐시).

import { useCallback, useState } from 'react'
import { PRICE_ISSUE_LABEL, type PriceIssue } from '@/lib/admin/paymentsConfigCheck'

interface PackRow {
  pack: string
  credits: number
  envVar: string
  envSet: boolean
  priceRef: string | null
  expected: { currency: string; unitAmount: number }
  actual: { currency: string; unitAmount: number | null; active: boolean; type: string } | null
  issues: PriceIssue[]
  ok: boolean
}
interface Report {
  checkedAt: string
  stripeConfigured: boolean
  mode: 'live' | 'test' | 'unknown'
  packs: PackRow[]
  wallets: {
    source: 'api' | 'unknown'
    configName: string | null
    applePay: 'on' | 'off' | 'not_available' | null
    googlePay: 'on' | 'off' | 'not_available' | null
  }
  problems: number
  cached?: boolean
}

const money = (amount: number | null, currency: string): string => {
  if (amount === null) return '—'
  const cur = currency.toUpperCase()
  // 소수 2자리 통화만 /100 — KRW·JPY 같은 0자리 통화는 그대로.
  const zeroDecimal = ['KRW', 'JPY', 'VND', 'CLP', 'ISK', 'TWD'].includes(cur)
  const v = zeroDecimal ? amount : amount / 100
  return `${zeroDecimal ? v.toLocaleString('en-US') : v.toFixed(2)} ${cur}`
}

const WALLET_LABEL: Record<'on' | 'off' | 'not_available', string> = {
  on: '켜짐',
  off: '꺼짐',
  not_available: '사용 불가(계정·지역)',
}

export default function PaymentsConfigCard() {
  const [data, setData] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (refresh: boolean) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/payments-config${refresh ? '?refresh=1' : ''}`, {
        cache: 'no-store',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`)
      setData((json?.data ?? json) as Report)
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류')
    } finally {
      setLoading(false)
    }
  }, [])

  return (
    <section className="mb-8" data-testid="payments-config-card">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
            결제 설정 점검 (읽기 전용)
          </h2>
          <p className="mt-1 text-xs text-stone-400">
            pricing.ts 팩 ↔ Stripe Price(통화·금액) · Apple Pay / Google Pay. Stripe 에서 읽기만
            하고 아무것도 바꾸지 않아요. 1분 캐시.
          </p>
        </div>
        <button
          onClick={() => void load(data !== null)}
          disabled={loading}
          className="rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
        >
          {loading ? '확인 중…' : data ? '다시 확인' : '점검하기'}
        </button>
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-3">
          <p className="text-sm text-stone-600">
            {data.stripeConfigured ? (
              <>
                Stripe 모드: <b>{data.mode}</b> ·{' '}
              </>
            ) : (
              <span className="text-rose-700">STRIPE_SECRET_KEY 없음 — Price 조회 생략 · </span>
            )}
            {data.problems === 0 ? (
              <span className="text-emerald-700">문제 없음</span>
            ) : (
              <span className="font-medium text-rose-700">확인 필요 {data.problems}건</span>
            )}
            <span className="text-stone-400">
              {' '}
              · {new Date(data.checkedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}
              {data.cached ? ' (캐시)' : ''}
            </span>
          </p>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left text-xs text-stone-500">
                  <th className="px-3 py-2 font-medium">팩</th>
                  <th className="px-3 py-2 font-medium">env</th>
                  <th className="px-3 py-2 text-right font-medium">기대(pricing.ts)</th>
                  <th className="px-3 py-2 text-right font-medium">Stripe Price</th>
                  <th className="px-3 py-2 font-medium">상태</th>
                </tr>
              </thead>
              <tbody>
                {data.packs.map((p) => {
                  const bad = p.issues.length > 0
                  return (
                    <tr
                      key={p.pack}
                      data-pack={p.pack}
                      data-bad={bad ? '1' : '0'}
                      className={`border-b border-stone-50 last:border-0 ${bad ? 'bg-rose-50' : ''}`}
                    >
                      <td className="px-3 py-1.5">
                        {p.pack} <span className="text-stone-400">({p.credits})</span>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-xs text-stone-600">
                        {p.envVar}
                        <span className="ml-1 text-stone-400">
                          {p.envSet ? (p.priceRef ?? '') : '— 없음'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {money(p.expected.unitAmount, p.expected.currency)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {p.actual ? money(p.actual.unitAmount, p.actual.currency) : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-xs">
                        {bad ? (
                          <span className="text-rose-700">
                            {p.issues.map((i) => PRICE_ISSUE_LABEL[i]).join(' · ')}
                          </span>
                        ) : p.ok ? (
                          <span className="text-emerald-700">일치</span>
                        ) : (
                          <span className="text-stone-400">조회 안 함</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 text-sm shadow-sm">
            <p className="mb-1 font-medium text-stone-700">Apple Pay / Google Pay</p>
            {data.wallets.source === 'api' ? (
              <ul className="space-y-0.5 text-stone-600">
                <li data-testid="wallet-apple">
                  Apple Pay:{' '}
                  <span
                    className={
                      data.wallets.applePay === 'on' ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {WALLET_LABEL[data.wallets.applePay ?? 'not_available']}
                  </span>
                </li>
                <li data-testid="wallet-google">
                  Google Pay:{' '}
                  <span
                    className={
                      data.wallets.googlePay === 'on' ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {WALLET_LABEL[data.wallets.googlePay ?? 'not_available']}
                  </span>
                </li>
                <li className="text-xs text-stone-400">
                  Checkout 기본 결제수단 설정
                  {data.wallets.configName ? ` (${data.wallets.configName})` : ''} 기준
                </li>
              </ul>
            ) : (
              <p className="text-stone-500" data-testid="wallet-unknown">
                API 로 확인하지 못했어요 — Stripe 대시보드 → Settings → Payment methods 에서 확인해
                주세요.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
