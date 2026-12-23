'use client'

import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useModalDismiss } from '@/hooks/useModalA11y'
import { siteFonts } from './fonts'
import styles from './site.module.css'

interface OverlayProps {
  /** Escape, or a tap beside the sheet. */
  onClose: () => void
  /** 'middle' for a question, 'side' for the menu. */
  place: 'middle' | 'side'
  label?: string
  labelledBy?: string
  describedBy?: string
  children: ReactNode
}

/**
 * The sheet that lies over a page. Dialog and SiteMenu are built on it; pages use those two.
 * Keeps the keyboard inside, holds the page still behind it and gives the focus back afterwards.
 * It hangs at the end of <body>, so no page can restyle or cut it. Render it only after a tap or a
 * key, never on the first render: there is no <body> on the server.
 */
export function Overlay({
  onClose,
  place,
  label,
  labelledBy,
  describedBy,
  children,
}: OverlayProps) {
  // The hooks below must see one stable function, or they would unlock and lock the page on every render.
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  const close = useCallback(() => latest.current(), [])
  const ref = useFocusTrap(true, { autoFocus: false })
  useModalDismiss(true, close)

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      tabIndex={-1}
      className={`${siteFonts} ${styles.ground} ${styles.overlay} ${styles[place]}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
      onKeyDown={(event) => {
        // The sheet itself has the focus right after opening. There is nothing before it to go to.
        if (event.key === 'Tab' && event.shiftKey && event.target === event.currentTarget) {
          event.preventDefault()
        }
      }}
    >
      <div className={styles.sheet}>{children}</div>
    </div>,
    document.body
  )
}
