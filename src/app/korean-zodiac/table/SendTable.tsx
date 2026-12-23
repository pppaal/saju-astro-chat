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

type Sending = ReturnType<typeof useSending>

/**
 * The phone's own share window with a ready sentence. Browsers without one, like Instagram's on Android, copy the link.
 * Nothing may happen between the tap and the share window: an iPhone doesn't open it after a wait.
 */
export function useSending(seats: Seats, own: OwnSeat | null, locale: SiteLocale) {
  const w = TABLE[locale]
  const toast = useToast()
  const [byHand, setByHand] = useState(false)
  const link = () => window.location.origin + tablePath(seats)
  const isSent = () => trackFunnelOnce('zodiac.table_sent', 'table')

  async function copy() {
    if (!(await copyToClipboard(link()))) return setByHand(true)
    toast.success(w.copy.done)
    isSent()
  }

  async function send() {
    const text = (own?.guest ? answerText(seats, own.me) : inviteText(seats))[locale]
    try {
      await navigator.share({ title: w.meta.title, text, url: link() })
      isSent()
    } catch (error) {
      if (!(error instanceof Error && NOT_A_FAILURE.includes(error.name))) await copy()
    }
  }

  return {
    send,
    copy,
    guest: own?.guest,
    canShare: typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    /** The link in plain sight, when the browser refuses everything else. */
    byHand: byHand ? link() : null,
  }
}

/** The one main button. It stands above the picture, so that no phone hides it below the fold or the cookie notice. */
export function SendButton({ sending, locale }: { sending: Sending; locale: SiteLocale }) {
  const w = TABLE[locale]
  return (
    <div className={styles.send}>
      {sending.canShare ? (
        <Button wide onClick={sending.send}>
          {sending.guest ? w.send.back : w.send.own}
        </Button>
      ) : (
        <Button wide onClick={sending.copy}>
          {w.copy.button}
        </Button>
      )}
      {sending.byHand && (
        <TextField
          label={w.copy.byHand}
          value={sending.byHand}
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}

/** Under the picture: what the link holds, and the quieter ways. */
export function SendMore({
  sending,
  locale,
  children,
}: {
  sending: Sending
  locale: SiteLocale
  /** More to do with this table, beside "Copy link". */
  children: ReactNode
}) {
  const w = TABLE[locale]
  return (
    <div className={styles.more}>
      <p>{w.send.note}</p>
      <div className={styles.row}>
        {sending.canShare && (
          <Button kind="second" compact onClick={sending.copy}>
            {w.copy.button}
          </Button>
        )}
        {children}
      </div>
    </div>
  )
}
