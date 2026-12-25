'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/site/Button'
import { Card } from '@/components/site/Card'
import { Dialog } from '@/components/site/Dialog'
import { useI18n } from '@/i18n/I18nProvider'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import {
  isEnough,
  missingCredits,
  packAnchor,
  packForMissingCredits,
} from '@/lib/credits/shortfall'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import { rememberCheckoutReturn } from '@/lib/payments/checkoutReturn'

export interface CreditDepletedModalProps {
  onClose: () => void
  /** depleted: the server refused, before it used any credits. low: somebody asked for the options. */
  type: 'depleted' | 'low'
  /** What the refused action takes. Left out when nobody knows it: then the window doesn't say it either. */
  requiredCredits?: number
  /** What the person has now. Left out when nobody knows it: a 0 here is a real 0, never a guess. */
  remainingCredits?: number
}

interface StarterPack {
  credits: number
  krw: number
  usd: number
}

/** The window waits this long for the answer about the offer, so that nothing moves under a finger. After that it
 *  opens without the offer, and a late yes still brings it: nobody loses the offer to a slow connection. */
const OFFER_WAIT_MS = 1500

/** The pack for a first purchase, or null: they have bought before, or there is no answer. */
function starterOffer(): Promise<StarterPack | null> {
  return fetch('/api/me/starter-eligibility', { credentials: 'same-origin' })
    .then((res) => (res.ok ? res.json() : null))
    .then((body) => body?.data?.pack ?? body?.pack ?? null)
    .catch(() => null)
}

/** Not enough credits, or nearly none left: what that means, and where to get more. */
export default function CreditDepletedModal({
  onClose,
  type,
  requiredCredits,
  remainingCredits,
}: CreditDepletedModalProps) {
  const router = useRouter()
  const { t, locale } = useI18n()
  const [offer, setOffer] = useState<StarterPack | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  const refused = type === 'depleted' || remainingCredits === undefined
  // Only a pack that closes the gap is on offer: 8 credits more would still not open a report for 25.
  const missing = missingCredits({ required: requiredCredits, remaining: remainingCredits })
  const starterFits = !refused || isEnough(CREDIT_PACKS.starter, missing)

  useEffect(() => {
    if (!starterFits) return
    let gone = false
    void starterOffer().then((pack) => {
      if (gone) return
      setOffer(pack)
      if (!pack) return
      trackFunnelEvent('starter_offer_shown', {
        source: type === 'low' ? 'modal_low' : 'modal_depleted',
        pack: 'starter',
      })
    })
    const slow = setTimeout(() => setOffer((pack) => pack ?? null), OFFER_WAIT_MS)
    return () => {
      gone = true
      clearTimeout(slow)
    }
  }, [type, starterFits])

  const starter = starterFits ? offer : null
  if (starter === undefined) return null
  const pack = refused && !starter ? packForMissingCredits(missing) : null

  // The price page marks the pack that this window names.
  const prices = pack ? `/pricing#${packAnchor(pack.id)}` : '/pricing'
  const leave = () => {
    rememberCheckoutReturn()
    onClose()
  }
  const toPricing = () => {
    leave()
    router.push(prices)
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

  const price = ({ usd, krw }: { usd: number; krw: number }) =>
    locale === 'en' ? `$${usd.toFixed(2)}` : `₩${krw.toLocaleString('ko-KR')}`

  // The words beside the keys only stand in until the dictionary is there, so they are always English.
  const title = () => {
    if (!refused) {
      return remainingCredits === 1
        ? t('credits.low.titleOne', 'You have 1 credit left')
        : t('credits.low.title', 'You have {count} credits left').replace(
            '{count}',
            String(remainingCredits)
          )
    }
    return remainingCredits === 0
      ? t('credits.depleted.titleNone', "You're out of credits")
      : t('credits.depleted.title', 'Not enough credits')
  }

  /** Says the numbers that are known, and no others. */
  const text = () => {
    if (!refused) {
      return t(
        'credits.low.description',
        'You can keep going with what you have. If you want more for later, the options are below.'
      )
    }
    if (requiredCredits === undefined) {
      return t(
        'credits.depleted.description',
        'This needs more credits than you have, so it didn’t start. No credits were used.'
      )
    }
    const one = requiredCredits === 1
    const sentence =
      remainingCredits === undefined
        ? one
          ? t(
              'credits.depleted.takesOne',
              'This takes 1 credit. That’s more than you have, so it didn’t start. No credits were used.'
            )
          : t(
              'credits.depleted.takes',
              'This takes {required} credits. That’s more than you have, so it didn’t start. No credits were used.'
            )
        : one
          ? t('credits.depleted.takesOneHas', 'This takes 1 credit. You have {remaining}.')
          : t('credits.depleted.takesHas', 'This takes {required} credits. You have {remaining}.')
    return sentence
      .replace('{required}', String(requiredCredits))
      .replace('{remaining}', String(remainingCredits))
  }

  return (
    <Dialog
      title={title()}
      text={text()}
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
            {t('credits.starter.cta', 'Get it for {price}').replace('{price}', price(starter))}
          </Button>
        </Card>
      )}
      {pack && (
        <Card title={t(`pricing.creditPackNames.${pack.id}`)} href={prices} onClick={leave}>
          <p>
            {t('credits.pack.offer', '{credits} credits for {price}. Enough for this.')
              .replace('{credits}', String(pack.credits))
              .replace('{price}', price(pack.pricing))}
          </p>
        </Card>
      )}
    </Dialog>
  )
}
