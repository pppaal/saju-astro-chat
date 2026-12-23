'use client'

import { useContext } from 'react'
import { ToastListContext } from '@/components/ui/Toast'
import { IconButton } from './Button'
import { CloseMark } from './icons'
import type { SiteLocale } from './links'
import styles from './site.module.css'

/** In a component: const toast = useToast(); toast.success('Saved') */
export { useToast } from '@/components/ui/Toast'

/**
 * Draws the open messages, at the top, where neither a keyboard nor the consent banner covers them.
 * SitePage has it already, and the root layout has it for the old pages; a page never needs to add it.
 */
export function Toasts({ locale }: { locale: SiteLocale }) {
  const { toasts, close } = useContext(ToastListContext)
  const ko = locale === 'ko'
  return (
    <div
      role="region"
      aria-live="polite"
      aria-label={ko ? '알림' : 'Messages'}
      className={styles.toasts}
    >
      {toasts.map(({ id, message, type }) => (
        <div key={id} role={type === 'error' ? 'alert' : undefined} className={styles.toast}>
          <p>{message}</p>
          <IconButton label={ko ? '알림 닫기' : 'Close message'} onClick={() => close(id)}>
            <CloseMark />
          </IconButton>
        </div>
      ))}
    </div>
  )
}
