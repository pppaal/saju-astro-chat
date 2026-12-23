'use client'

import { useState } from 'react'
import { Button } from '@/components/site/Button'
import { useDialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { TextLink } from '@/components/site/TextLink'
import { logger } from '@/lib/logger'
import styles from '../profile.module.css'
import type { Part } from '../useProfileData'
import { PROFILE_WORDS } from '../words'
import { Failed } from './Failed'
import { shortDay, type PurchaseRow } from './profileShared'

/** The newest ones. The others open with one tap. */
const FIRST_ROWS = 5

interface PurchasesSectionProps {
  locale: SiteLocale
  purchases: Part<PurchaseRow[]>
  /** 환불 성공 후 구매내역·크레딧 재조회 */
  onRefunded: () => Promise<void>
  onTryAgain: () => void
}

/** 구매 내역 — 크레딧 팩 구매/보상 목록 + 7일 내 미사용 팩 환불. */
export function PurchasesSection({
  locale,
  purchases,
  onRefunded,
  onTryAgain,
}: PurchasesSectionProps) {
  const w = PROFILE_WORDS[locale].purchases
  const { ask, tell, dialog } = useDialog(locale)
  const [all, setAll] = useState(false)
  const [refundingId, setRefundingId] = useState<string | null>(null)
  const [refundError, setRefundError] = useState<string | null>(null)

  const handleRefundPurchase = async (purchaseId: string, packAmount: number) => {
    const ok = await ask(w.refundAsk(packAmount))
    if (!ok) return

    setRefundError(null)
    setRefundingId(purchaseId)
    try {
      const res = await fetch('/api/me/refund-credit-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purchaseId }),
      })
      const data = await res.json()
      if (!res.ok) {
        const errMsg = data?.error?.message || data?.error?.code || res.status
        setRefundError(w.refundRefused(String(errMsg)))
        return
      }
      const result = (data?.data || data) as { refundedKrw: number; feeWithheld: number }
      await tell(w.refundDone(result.refundedKrw, result.feeWithheld))
      await onRefunded()
    } catch (err) {
      logger.warn('[profile/refund] failed', err)
      setRefundError(w.refundFailed)
    } finally {
      setRefundingId(null)
    }
  }

  const rows = (purchases || []).slice(0, all ? undefined : FIRST_ROWS)
  const hidden = (purchases || []).length - rows.length

  return (
    <Section title={w.title}>
      {purchases === null ? (
        <Failed locale={locale} text={w.failed} onTryAgain={onTryAgain} />
      ) : !purchases ? (
        <p>{'\u00a0'}</p>
      ) : purchases.length === 0 ? (
        <>
          <p>{w.empty}</p>
          <p className={styles.note}>{w.emptyNote}</p>
        </>
      ) : (
        <ul className={styles.rows}>
          {rows.map((p) => {
            const isPaid = p.source === 'purchase'
            const within7Days =
              Date.now() - new Date(p.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000
            const isUnused = p.remaining === p.amount
            const canRefund = isPaid && !p.expired && isUnused && within7Days
            return (
              <li key={p.id}>
                <div className={styles.what}>
                  <p className={styles.first}>
                    <strong>{w.amount(p.amount)}</strong>
                    <span>{p.expired ? w.expired : w.left(p.remaining)}</span>
                  </p>
                  <p className={styles.note}>
                    <span>
                      {w.sources[p.source] ?? p.source} {shortDay(p.createdAt, locale)}
                    </span>{' '}
                    {!p.expired && <span>{w.until(shortDay(p.expiresAt, locale))}</span>}
                  </p>
                </div>
                {canRefund && (
                  <Button
                    kind="second"
                    compact
                    busy={refundingId === p.id}
                    busyLabel={w.refunding}
                    onClick={() => void handleRefundPurchase(p.id, p.amount)}
                  >
                    {w.refund}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {hidden > 0 && (
        <Button kind="quiet" onClick={() => setAll(true)}>
          {w.more(hidden)}
        </Button>
      )}
      {refundError && (
        <p role="alert" className={styles.problem}>
          {refundError} <TextLink href="/contact">{w.contact}</TextLink>
        </p>
      )}
      {dialog}
    </Section>
  )
}
