'use client'

import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import type { Trouble } from './api'
import { HandOver } from './HandOver'
import { COUPLE_WORDS } from './words'

export interface SendWindowProps {
  locale: SiteLocale
  message: string
  /** Null while the link is on its way. */
  url: string | null
  trouble: Trouble | null
  onRetry: () => void
  onRemove: () => Promise<boolean>
  onClose: () => void
}

/** Opens with a press on "Send this to Ethan": the link is made then, not before. */
export function SendWindow({
  locale,
  message,
  url,
  trouble,
  onRetry,
  onRemove,
  onClose,
}: SendWindowProps) {
  const w = COUPLE_WORDS[locale]
  return (
    <Dialog
      title={url ? w.send.title : w.send.making}
      onClose={onClose}
      actions={
        <>
          {trouble && (
            <Button wide onClick={onRetry}>
              {w.failed.again}
            </Button>
          )}
          <Button kind="second" wide onClick={onClose}>
            {url ? w.send.close : w.send.cancel}
          </Button>
        </>
      }
    >
      {url ? (
        <HandOver locale={locale} message={message} url={url} onRemove={onRemove} />
      ) : trouble ? (
        <p role="alert">{trouble === 'offline' ? w.failed.offline : w.send.failed}</p>
      ) : (
        <Loading locale={locale} label={w.send.wait} />
      )}
    </Dialog>
  )
}
