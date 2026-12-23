'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Coins, Gift, Receipt } from 'lucide-react'
import { useDialog, type Message, type Question } from '@/components/site/useDialog'
import { logger } from '@/lib/logger'
import { REFUND_WORDS, refundProblem } from '../refundWords'
import {
  GOLD,
  type Locale,
  type PurchasesResponse,
  SectionSkeleton,
  cardCls,
  emptyCls,
  formatDateOnly,
  loadingCls,
  purchaseSourceLabel,
  rowCls,
  sectionLabelCls,
} from './profileShared'

interface Props {
  /** null = 불러오지 못했다. 구매가 없는 것과 다르다. */
  purchases: PurchasesResponse | null
  loading: boolean
  locale: Locale
  /** 환불을 시도한 뒤 구매내역·크레딧 재조회 — 실패했어도 화면이 사실과 같게. */
  onRefunded: () => Promise<void>
}

// 구매 내역 — 크레딧 팩 구매/보상 목록 + 7일 내 미사용 팩 환불.
export function PurchasesSection({ purchases, loading, locale, onRefunded }: Props) {
  const router = useRouter()
  const { ask, tell, dialog } = useDialog(locale)
  const [refundingId, setRefundingId] = useState<string | null>(null)
  const words = REFUND_WORDS[locale]

  const handleRefundPurchase = async (purchaseId: string, packAmount: number) => {
    if (!(await ask(words.ask(packAmount)))) return

    setRefundingId(purchaseId)
    let answer: Message | Question = words.noAnswer
    try {
      const res = await fetch('/api/me/refund-credit-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purchaseId }),
      })
      const data = await res.json()
      if (res.ok) {
        const result = (data?.data || data) as { refundedKrw: number; feeWithheld: number }
        answer = words.done(result.refundedKrw, result.feeWithheld)
      } else {
        logger.warn('[profile/refund] refused', { status: res.status, error: data?.error })
        answer = refundProblem(words, res.status, data?.error?.message)
      }
    } catch (err) {
      logger.warn('[profile/refund] failed', err)
    }
    await onRefunded()
    setRefundingId(null)
    if ('yes' in answer) {
      if (await ask(answer)) router.push('/contact')
    } else {
      await tell(answer)
    }
  }

  return (
    <section className={`mt-6 ${cardCls}`}>
      {dialog}
      <h2 className={sectionLabelCls}>
        <Receipt className="h-3.5 w-3.5 text-[#a07a3c]" />
        {locale === 'ko' ? '구매 내역' : 'Purchase history'}
      </h2>

      {loading ? (
        <SectionSkeleton rows={3} />
      ) : !purchases ? (
        <p className={loadingCls}>
          {locale === 'ko'
            ? '구매 내역을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.'
            : 'We couldn’t load your purchases. Reload the page in a moment.'}
        </p>
      ) : purchases.purchases.length === 0 ? (
        <div className={emptyCls}>
          <p className="text-[14px] text-[#57534e]">
            {locale === 'ko' ? '아직 구매 내역이 없어요' : 'No purchases yet'}
          </p>
          <p className="mt-1 text-[12px] text-[#a8a29e]">
            {locale === 'ko'
              ? '추천 보상이나 프로모션 크레딧도 여기에 표시돼요'
              : 'Referral and promotion credits will also show up here'}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {purchases.purchases.map((p) => {
            const isPaid = p.source === 'purchase'
            const within7Days =
              Date.now() - new Date(p.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000
            const isUnused = p.remaining === p.amount
            const canRefund = isPaid && !p.expired && isUnused && within7Days
            return (
              <li key={p.id} className={rowCls}>
                <div
                  className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl"
                  style={
                    isPaid
                      ? { background: '#f1efeb', color: '#57534e' }
                      : { background: 'rgba(160,122,60,0.10)', color: GOLD }
                  }
                >
                  {isPaid ? <Coins className="h-4 w-4" /> : <Gift className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-[#1c1917]">
                    +{p.amount} {locale === 'ko' ? '크레딧' : 'credits'}
                    <span className="rounded-full bg-[#f1efeb] px-1.5 py-0.5 text-[10.5px] font-medium uppercase tracking-wider text-[#78716c]">
                      {purchaseSourceLabel(p.source, locale)}
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#a8a29e]">
                    {formatDateOnly(p.createdAt, locale)} ·{' '}
                    {p.expired
                      ? locale === 'ko'
                        ? '만료됨'
                        : 'expired'
                      : `${locale === 'ko' ? '남은' : 'remaining'} ${p.remaining}`}
                  </p>
                </div>
                {!p.expired && (
                  <span className="flex-shrink-0 text-[11px] text-[#a8a29e]">
                    {locale === 'ko' ? '만료' : 'exp'} {formatDateOnly(p.expiresAt, locale)}
                  </span>
                )}
                {canRefund && (
                  <button
                    type="button"
                    onClick={() => void handleRefundPurchase(p.id, p.amount)}
                    disabled={refundingId === p.id}
                    className="ml-1 flex-shrink-0 rounded-full border border-[#e7e5e4] px-2.5 py-1 text-[11px] font-medium text-[#57534e] hover:border-[#a8a29e] hover:text-[#1c1917] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {refundingId === p.id
                      ? locale === 'ko'
                        ? '처리 중…'
                        : 'Refunding…'
                      : locale === 'ko'
                        ? '환불'
                        : 'Refund'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
