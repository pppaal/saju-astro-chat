'use client'

import { useState } from 'react'
import { formatStripeAmount } from '../stripeAmount'
import { describeAdminError, type AdminErrorView } from '../adminErrorMessages'

interface RefundResult {
  success: boolean
  // 이름과 달리 원화가 아니라 Stripe 결제 통화의 최소 단위(USD 면 센트) 값이다.
  refundedKrw: number
  feeWithheld: number
  originalAmount: number
  stripeRefundId: string
  creditsRevoked: number
  alreadyUsedCredits: number
  feeSource: 'balance_transaction' | 'formula'
  /** 결제 통화(소문자 ISO). API 가 내려줄 때만 — 지금은 기록되지 않는다. */
  currency?: string
}

export default function RefundClient({
  initialPaymentId = '',
  embedded = false,
}: {
  initialPaymentId?: string
  embedded?: boolean
} = {}) {
  const [paymentId, setPaymentId] = useState(initialPaymentId)
  const [force, setForce] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<AdminErrorView | null>(null)
  const [result, setResult] = useState<RefundResult | null>(null)

  const canSubmit = paymentId.trim().length > 0 && !loading

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    // 실행 전 확인에 대상 결제와 강제 여부를 그대로 보여준다(금액·수수료 미리보기는
    // 환불 라우트 변경이 필요해 여기선 하지 않음 — 유저 상세의 결제 행에서 팩·잔여 확인).
    const pid = paymentId.trim()
    if (
      !window.confirm(
        `결제 ${pid} 를 환불할까요? 잔여 크레딧이 모두 회수됩니다.` +
          (force ? '\n\n⚠ 강제 환불: 7일·미사용 정책을 무시합니다.' : '')
      )
    )
      return

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const res = await fetch('/api/admin/refund-credit-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stripePaymentId: pid,
          force,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(describeAdminError(data, res.status))
        return
      }
      setResult((data?.data || data) as RefundResult)
    } catch (err) {
      setError({ message: err instanceof Error ? err.message : '알 수 없는 오류' })
    } finally {
      setLoading(false)
      // 강제 환불은 한 건에만 적용 — 다음 환불에 체크가 남아 정책을 실수로 우회하지 않게.
      setForce(false)
    }
  }

  return (
    <div className={embedded ? '' : 'mx-auto max-w-xl px-5 py-10'}>
      {!embedded && (
        <header className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">
            크레딧팩 환불 처리
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Stripe 결제수수료(약 3.5% + ₩300)를 차감해 부분 환불하고, 남은 크레딧을 자동 회수합니다.
            기본: 미사용 + 7일 이내만 가능 (관리자 강제 옵션 있음).
          </p>
        </header>
      )}

      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5"
      >
        <label className="block">
          <span className="text-sm font-medium text-stone-800">Stripe Payment Intent ID</span>
          <input
            type="text"
            value={paymentId}
            onChange={(e) => setPaymentId(e.target.value)}
            placeholder="pi_..."
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm focus:border-stone-500 focus:outline-none"
            autoComplete="off"
          />
          <span className="mt-1 block text-[12px] text-stone-500">
            Stripe 대시보드의 결제 상세 페이지에서 복사 (BonusCreditPurchase.stripePaymentId 와
            동일).
          </span>
        </label>

        <label className="flex items-start gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong>강제 환불</strong> — 7일 경과 / 일부 사용된 팩도 환불 (정책 우회). 신중히.
          </span>
        </label>

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-full bg-stone-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-400"
        >
          {loading ? '처리 중…' : '환불 처리'}
        </button>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error.message}
            {error.code && (
              <div className="mt-1 break-all font-mono text-[11px] text-rose-500">{error.code}</div>
            )}
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <div className="font-semibold text-emerald-800">환불 완료</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
              <dt className="text-emerald-700">원 결제액</dt>
              <dd className="text-right font-mono">
                {formatStripeAmount(result.originalAmount, result.currency)}
              </dd>
              <dt className="text-emerald-700">차감(수수료)</dt>
              <dd className="text-right font-mono">
                - {formatStripeAmount(result.feeWithheld, result.currency)}
              </dd>
              <dt className="text-emerald-700">실제 환불액</dt>
              <dd className="text-right font-mono font-semibold">
                {formatStripeAmount(result.refundedKrw, result.currency)}
              </dd>
              <dt className="text-emerald-700">수수료 출처</dt>
              <dd className="text-right">
                {result.feeSource === 'balance_transaction' ? '정확값 (Stripe)' : '공식 폴백'}
              </dd>
              <dt className="text-emerald-700">회수 크레딧</dt>
              <dd className="text-right">
                {result.creditsRevoked} (이미 사용: {result.alreadyUsedCredits})
              </dd>
              {!result.currency && (
                <p className="col-span-2 text-[11px] text-emerald-700">
                  금액은 Stripe 결제 통화의 최소 단위입니다(USD 면 센트: 999 = $9.99). 통화는 Stripe
                  환불 상세에서 확인하세요.
                </p>
              )}
              <dt className="text-emerald-700">Stripe Refund ID</dt>
              <dd className="text-right break-all font-mono text-[11px]">
                {result.stripeRefundId}
              </dd>
            </dl>
          </div>
        )}
      </form>

      <p className="mt-6 text-[12px] leading-relaxed text-stone-500">
        ※ Stripe 의 결제수수료는 환불 시 사장님께 돌려주지 않습니다. 그래서 환불액에서 미리 차감해
        손익 ±0으로 정산합니다. (전자상거래법 7일 청약철회 — 디지털 미사용 한정, 부득이한 비용 차감
        가능)
      </p>
    </div>
  )
}
