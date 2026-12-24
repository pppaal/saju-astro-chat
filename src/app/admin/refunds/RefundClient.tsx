'use client'

import { useState } from 'react'
import { formatStripeAmount } from '../stripeAmount'
import { askAdmin } from '../adminErrorMessages'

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

// 답을 못 받으면 환불이 이미 나갔을 수도 있다 — 다시 누르기 전에 Stripe 를 먼저 보게 한다.
const REFUND_UNKNOWN =
  '답을 받지 못했어요. 환불이 이미 됐을 수 있어요. 다시 누르기 전에 Stripe에서 이 결제를 먼저 확인해 주세요.'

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
  const [error, setError] = useState<string | null>(null)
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
        `결제 ${pid} 를 환불할까요? 남은 크레딧은 모두 거둬들여요.` +
          (force
            ? '\n\n⚠ 강제 환불이에요. 산 지 7일이 지났거나 크레딧을 이미 썼어도 환불해요.'
            : '')
      )
    )
      return

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const answer = await askAdmin<RefundResult>('/api/admin/refund-credit-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stripePaymentId: pid,
          force,
        }),
      })
      if (!answer.ok) {
        setError(answer.unknown ? REFUND_UNKNOWN : answer.message)
        return
      }
      setResult(answer.data)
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
          <p className="mt-2 text-base leading-relaxed text-stone-600">
            Stripe가 떼어 간 결제 수수료를 빼고 돌려줘요. 남은 크레딧은 저절로 거둬들여요. 산 지 7일
            안이고 크레딧을 하나도 쓰지 않았을 때 할 수 있어요. 아니면 ‘강제 환불’을 골라야 해요.
          </p>
        </header>
      )}

      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5"
      >
        <label className="block">
          <span className="text-base font-medium text-stone-800">Stripe 결제 ID</span>
          <input
            type="text"
            value={paymentId}
            onChange={(e) => setPaymentId(e.target.value)}
            placeholder="pi_..."
            className="mt-1 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-base focus:border-stone-500 focus:outline-none"
            autoComplete="off"
          />
          <span className="mt-1 block text-base leading-relaxed text-stone-600">
            Stripe에서 그 결제를 열면 있어요. pi_ 로 시작해요.
          </span>
        </label>

        <label className="flex min-h-[44px] items-start gap-2 text-base text-stone-700">
          {/* !w-5 — 폰에서 form input 은 폭이 100% 라, 이 칸이 글자 자리의 절반을 차지했다. */}
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            className="mt-0.5 h-5 !w-5 shrink-0"
          />
          <span>
            <strong>강제 환불</strong> — 7일이 지났거나 일부 쓴 팩도 환불해요. 규칙을 건너뛰니
            조심해서 골라 주세요.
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
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-base leading-relaxed text-rose-800"
          >
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-base text-emerald-900">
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
                {result.feeSource === 'balance_transaction' ? 'Stripe가 알려 준 값' : '계산한 값'}
              </dd>
              <dt className="text-emerald-700">회수 크레딧</dt>
              <dd className="text-right">
                {result.creditsRevoked} (이미 사용: {result.alreadyUsedCredits})
              </dd>
              {!result.currency && (
                <p className="col-span-2 leading-relaxed text-emerald-800">
                  어느 나라 돈인지 답에 없어서 가장 작은 단위로 보여 드려요. 달러라면 999는
                  $9.99예요. 정확한 금액은 Stripe에서 봐 주세요.
                </p>
              )}
              <dt className="text-emerald-700">Stripe 환불 ID</dt>
              <dd className="text-right break-all font-mono text-[11px]">
                {result.stripeRefundId}
              </dd>
            </dl>
          </div>
        )}
      </form>

      <p className="mt-6 text-base leading-relaxed text-stone-600">
        ※ 환불해도 Stripe는 결제 수수료를 우리에게 돌려주지 않아요. 그래서 그만큼 빼고 돌려줘요.
        (전자상거래법 7일 청약철회 — 디지털 미사용 한정, 부득이한 비용 차감 가능)
      </p>
    </div>
  )
}
