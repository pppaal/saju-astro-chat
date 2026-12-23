'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/site/Button'
import { Card } from '@/components/site/Card'
import { Dialog } from '@/components/site/Dialog'
import { useI18n } from '@/i18n/I18nProvider'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import { rememberCheckoutReturn } from '@/lib/payments/checkoutReturn'

export interface CreditDepletedModalProps {
  onClose: () => void
  /** depleted: the server refused, before it used any credits. low: somebody asked for the options. */
  type: 'depleted' | 'low'
  /** Only shown for 'low': a refusal can come with a few credits left, just not enough of them. */
  remainingCredits: number
}

interface StarterPack {
  credits: number
  krw: number
  usd: number
}

/** The window waits this long for the answer about the offer, so that nothing moves under a finger. */
const OFFER_WAIT_MS = 1500

/** The pack for a first purchase, or null: they have bought before, or there was no answer in time. */
function starterOffer(): Promise<StarterPack | null> {
  const answer = fetch('/api/me/starter-eligibility', { credentials: 'same-origin' })
    .then((res) => (res.ok ? res.json() : null))
    .then((body) => body?.data?.pack ?? body?.pack ?? null)
    .catch(() => null)
  const tooLate = new Promise<null>((resolve) => setTimeout(() => resolve(null), OFFER_WAIT_MS))
  return Promise.race([answer, tooLate])
}

/** Not enough credits, or nearly none left: what that means, and where to get more. */
export default function CreditDepletedModal({
  onClose,
  type,
  remainingCredits,
}: CreditDepletedModalProps) {
  const router = useRouter()
  const { t, locale } = useI18n()
  const [starter, setStarter] = useState<StarterPack | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let gone = false
    void starterOffer().then((pack) => {
      if (gone) return
      setStarter(pack)
      if (!pack) return
      trackFunnelEvent('starter_offer_shown', {
        source: type === 'low' ? 'modal_low' : 'modal_depleted',
        pack: 'starter',
      })
    })
    return () => {
      gone = true
    }
  }, [type])

  if (starter === undefined) return null

  const toPricing = () => {
    rememberCheckoutReturn()
    onClose()
    router.push('/pricing')
  }

  // 스타터팩 원클릭 — 평면그리드를 거치지 않고 바로 Stripe 체크아웃으로.
  const buyStarter = async () => {
    setBusy(true)
    trackFunnelEvent('starter_offer_clicked', { source: 'modal', pack: 'starter' })
    rememberCheckoutReturn()
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ creditPack: 'starter' }),
      })
      const body = await res.json().catch(() => null)
      const url = (body?.data ?? body)?.url
      if (typeof url === 'string') {
        // 결제 길목 계측 — Stripe 로 보내기 직전(keepalive 라 이동 중에도 전송).
        trackFunnelEvent('checkout_started', { source: 'modal', pack: 'starter' })
        window.location.href = url
      } else {
        // 자격 만료·설정 누락 등 — 일반 결제 흐름으로.
        toPricing()
      }
    } catch {
      toPricing()
    } finally {
      setBusy(false)
    }
  }

  // The words beside the keys only stand in until the dictionary is there, so they are always English.
  const [title, text] =
    type === 'depleted'
      ? [
          t('credits.depleted.title', 'Not enough credits'),
          t(
            'credits.depleted.description',
            'This needs more credits than you have, so it didn’t start. No credits were used.'
          ),
        ]
      : [
          remainingCredits === 1
            ? t('credits.low.titleOne', 'You have 1 credit left')
            : t('credits.low.title', 'You have {count} credits left').replace(
                '{count}',
                String(remainingCredits)
              ),
          t(
            'credits.low.description',
            'You can keep going with what you have. If you want more for later, the options are below.'
          ),
        ]

  return (
    <Dialog
      title={title}
      text={text}
      onClose={onClose}
      actions={
        <>
          <Button kind={starter ? 'second' : 'main'} onClick={toPricing}>
            {starter
              ? t('credits.seeAllPacks', 'See all packs')
              : t('credits.purchase', 'Buy credits')}
          </Button>
          <Button kind="quiet" onClick={onClose}>
            {t('common.later', 'Later')}
          </Button>
        </>
      }
    >
      {starter && (
        <Card title={t('credits.starter.title', 'Starter pack')}>
          <p>
            {t('credits.starter.meta', '{credits} credits. Only for your first purchase.').replace(
              '{credits}',
              String(starter.credits)
            )}
          </p>
          <Button
            wide
            busy={busy}
            busyLabel={t('common.loading', 'Loading…')}
            onClick={() => void buyStarter()}
          >
            {t('credits.starter.cta', 'Get it for {price}').replace(
              '{price}',
              locale === 'en' ? `$${starter.usd.toFixed(2)}` : `₩${starter.krw.toLocaleString()}`
            )}
          </Button>
        </Card>
      )}
    </Dialog>
  )
}
