'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import type { SiteLocale } from '@/components/site/links'
import { SmartLink } from '@/components/site/SmartLink'
import { CREDIT_UPDATE_EVENT } from '@/lib/api/ApiClient'
import { readRemainingCredits } from '@/lib/funnel/lastFreeQuestion'
import { rememberCheckoutReturn } from '@/lib/payments/checkoutReturn'
import { CHAT_WORDS } from './words'
import styles from './chat.module.css'

/** How many credits are left, as a way to the prices. Nothing for a guest, or when we don't know. */
export function CreditsLink({ locale }: { locale: SiteLocale }) {
  const left = useCreditsLeft()
  if (left === null) return null
  const w = CHAT_WORDS[locale]
  return (
    <SmartLink href="/pricing" onClick={rememberCheckoutReturn} className={styles.credits}>
      {left > 0 ? w.credits(left) : w.getCredits}
    </SmartLink>
  )
}

/** The last number we heard, so it doesn't blink when the page takes over from its waiting screen. */
let lastKnown: number | null = null

function useCreditsLeft(): number | null {
  const { status } = useSession()
  const [left, setLeft] = useState(lastKnown)
  const signedIn = status === 'authenticated'

  const ask = useCallback(async () => {
    try {
      const response = await fetch('/api/me/credits')
      lastKnown = response.ok ? readRemainingCredits(await response.json()) : null
    } catch {
      lastKnown = null
    }
    setLeft(lastKnown)
  }, [])

  useEffect(() => {
    if (!signedIn) return
    void ask()
    window.addEventListener(CREDIT_UPDATE_EVENT, ask)
    return () => window.removeEventListener(CREDIT_UPDATE_EVENT, ask)
  }, [signedIn, ask])

  return signedIn ? left : null
}
