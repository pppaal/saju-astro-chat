'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { useToast } from '@/components/site/Toast'
import { trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import { copyToClipboard } from '@/lib/utils/clipboard'
import { answerText, inviteText, tablePath, type Seats } from '@/lib/zodiacYear/table'
import type { OwnSeat } from './ownSeat'
import styles from './table.module.css'
import { TABLE } from './words'

/** Closed without sending, or pressed twice. Nothing went wrong. */
const NOT_A_FAILURE = ['AbortError', 'InvalidStateError']

/**
 * The phone's own share window with a ready sentence. Browsers without one, like Instagram's on Android, copy the link.
 * Nothing may happen between the tap and the share window: an iPhone doesn't open it after a wait.
 */
export function SendTable({
  seats,
  own: { me, guest },
  locale,
  children,
}: {
  seats: Seats
  own: OwnSeat
  locale: SiteLocale
  /** More to do with this table, beside "Copy link". */
  children: ReactNode
}) {
  const w = TABLE[locale]
  const toast = useToast()
  const [byHand, setByHand] = useState(false)
  const url = window.location.origin + tablePath(seats)
  const canShare = typeof navigator.share === 'function'
  const isSent = () => trackFunnelOnce('zodiac.table_sent', 'table')

  async function copy() {
    if (!(await copyToClipboard(url))) return setByHand(true)
    toast.success(w.copy.done)
    isSent()
  }

  async function send() {
    const text = (guest ? answerText(seats, me) : inviteText(seats))[locale]
    try {
      await navigator.share({ title: w.meta.title, text, url })
      isSent()
    } catch (error) {
      if (!(error instanceof Error && NOT_A_FAILURE.includes(error.name))) await copy()
    }
  }

  return (
    <div className={styles.send}>
      {canShare ? (
        <Button wide onClick={send}>
          {guest ? w.send.back : w.send.own}
        </Button>
      ) : (
        <Button wide onClick={copy}>
          {w.copy.button}
        </Button>
      )}
      <p>{w.send.note}</p>
      {byHand && (
        <TextField label={w.copy.byHand} value={url} readOnly onFocus={(e) => e.target.select()} />
      )}
      <div className={styles.row}>
        {canShare && (
          <Button kind="second" compact onClick={copy}>
            {w.copy.button}
          </Button>
        )}
        {children}
      </div>
    </div>
  )
}
