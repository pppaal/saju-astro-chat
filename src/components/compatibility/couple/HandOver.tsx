'use client'

import { Fragment, useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { copy, hasShareSheet, messageWithLink, share } from './outbox'
import css from './report.module.css'
import { COUPLE_WORDS } from './words'

export interface HandOverProps {
  locale: SiteLocale
  /** Ready to send as it is. */
  message: string
  url: string
  /** Deletes the link. Resolves to false when that did not work. */
  onRemove: () => Promise<boolean>
}

/** Without "https://", cut where a long address may go on in the next line. */
const pieces = (url: string) => url.replace(/^https?:\/\//, '').split(/(?<=[/=])/)

/** A ready message with a link: send it, copy it, or take the link back. */
export function HandOver({ locale, message, url, onRemove }: HandOverProps) {
  const w = COUPLE_WORDS[locale].send
  const [said, setSaid] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [sheet, setSheet] = useState(hasShareSheet)

  const copyIt = async () => {
    const done = await copy(messageWithLink(message, url))
    setSaid(done === 'copied' ? w.copied : COUPLE_WORDS[locale].copyFailed)
  }

  if (removed) return <p role="status">{w.removed}</p>
  return (
    <div className={css.handOver}>
      <p className={css.outgoing}>
        {message}
        <span>
          {pieces(url).map((piece, i) => (
            <Fragment key={i}>
              {piece}
              <wbr />
            </Fragment>
          ))}
        </span>
      </p>
      {sheet && (
        <Button
          wide
          onClick={async () => {
            // The browser can refuse the sheet, for example inside another app. Then copying is left.
            if ((await share({ text: message, url })) === 'failed') setSheet(false)
          }}
        >
          {w.share}
        </Button>
      )}
      <Button kind={sheet ? 'second' : 'main'} wide onClick={() => void copyIt()}>
        {w.copy}
      </Button>
      <p role="status">{said}</p>
      <Button
        kind="quiet"
        compact
        busy={removing}
        onClick={async () => {
          setRemoving(true)
          const gone = await onRemove()
          setRemoving(false)
          if (gone) setRemoved(true)
          else setSaid(w.removeFailed)
        }}
      >
        {w.remove}
      </Button>
    </div>
  )
}
