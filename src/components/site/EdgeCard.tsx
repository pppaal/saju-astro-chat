'use client'

import { Children, useRef, type ReactNode } from 'react'
import { useBottomOverlay } from '@/hooks/useBottomOverlay'
import own from './EdgeCard.module.css'
import styles from './site.module.css'

export interface EdgeCardProps {
  /** Which card it is. globals.css shows one at a time, consent first, and none beside an open window. */
  'data-bottom-card': 'consent' | 'install' | 'push'
  /** The title gets `${id}-title`, the text `${id}-desc`. */
  id: string
  title: string
  text: ReactNode
  /** The answers: one or two <Button compact>, all drawn in the same size, or none. */
  children?: ReactNode
  /** An <IconButton> with a cross, where the card may simply go away. */
  cross?: ReactNode
}

/**
 * A card at the lower edge that asks for something without stopping anybody: there is no shade behind
 * it and it takes no focus. Render it only while it is open. While it is, `--bottom-overlay-h` on
 * <html> tells the question boxes how high they have to stand.
 */
export function EdgeCard({ id, title, text, children, cross, ...card }: EdgeCardProps) {
  const ref = useRef<HTMLDivElement>(null)
  useBottomOverlay(ref, true)
  return (
    <div
      {...card}
      ref={ref}
      role="dialog"
      aria-live="polite"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-desc`}
      className={`${styles.ground} ${own.card}`}
    >
      <div>
        <strong id={`${id}-title`}>{title}</strong> <p id={`${id}-desc`}>{text}</p>
      </div>
      {Children.toArray(children).length > 0 && <div className={own.answers}>{children}</div>}
      {cross}
    </div>
  )
}
