'use client'

import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { SmartLink } from '@/components/site/SmartLink'
import { CHAT_I18N } from '@/components/destiny-map/chat-i18n'
import styles from './chat.module.css'

/** Help for somebody in need. Whether it opens is decided in chat-i18n.ts, and so are its words. */
export function CrisisWindow({ locale, onClose }: { locale: SiteLocale; onClose: () => void }) {
  const w = CHAT_I18N[locale]
  return (
    <Dialog
      title={w.crisisTitle}
      text={w.crisisMessage}
      onClose={onClose}
      actions={<Button onClick={onClose}>{w.crisisClose}</Button>}
    >
      <p>
        {w.crisisHotline}:{' '}
        <SmartLink href={`tel:${w.crisisHotlineNumber.split(' ')[0]}`} className={styles.hotline}>
          {w.crisisHotlineNumber}
        </SmartLink>
      </p>
      <p>{w.groundingTip}</p>
    </Dialog>
  )
}
