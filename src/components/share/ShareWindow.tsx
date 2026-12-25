'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import styles from './share.module.css'
import { SHARE_WORDS } from './words'

export type LinkPhase = 'idle' | 'creating' | 'copied'

export interface ShareWindowProps {
  locale: SiteLocale
  title: string
  /** The picture that will be sent. */
  previewUrl: string
  /** A new picture is being made, because something was ticked. */
  drawing?: boolean
  link: LinkPhase
  error: string | null
  onLink: () => void
  /** Null where the browser cannot share a file: then there is only "Save image". */
  onPicture: (() => void) | null
  onSave: () => void
  onClose: () => void
  /** What to tick, and the picture for a story. */
  children?: ReactNode
}

/** The window for sending a result: the picture, what is on it, then a link or the file. */
export function ShareWindow({
  locale,
  title,
  previewUrl,
  drawing = false,
  link,
  error,
  onLink,
  onPicture,
  onSave,
  onClose,
  children,
}: ShareWindowProps) {
  const words = SHARE_WORDS[locale]
  return (
    <Dialog
      title={title}
      text={words.text}
      cross={words.close}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onLink} busy={link === 'creating'} busyLabel={words.linkBusy}>
            {link === 'copied' ? words.linkCopied : words.link}
          </Button>
          {onPicture && (
            <Button kind="second" onClick={onPicture} disabled={drawing}>
              {words.picture}
            </Button>
          )}
          <Button kind={onPicture ? 'quiet' : 'second'} onClick={onSave} disabled={drawing}>
            {words.save}
          </Button>
        </>
      }
    >
      <div className={styles.preview} aria-busy={drawing || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- made on this device a moment ago */}
        <img src={previewUrl} alt={words.preview} width={1080} height={1080} />
      </div>
      {children}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  )
}
