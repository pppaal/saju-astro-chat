/** A line that folds open, with the pen cross of the site's Accordion. The browser's own <details>. */
import type { ReactNode, SyntheticEvent } from 'react'
import { PlusMark } from '@/components/site/icons'
import { cx } from './calendarView'
import styles from './FortuneCalendar.module.css'

export function Fold({
  title,
  className,
  open,
  onToggle,
  children,
}: {
  title: string
  className?: string
  /** Left out: the browser keeps it. Given: the caller does (`onToggle`). */
  open?: boolean
  onToggle?: (event: SyntheticEvent<HTMLDetailsElement>) => void
  children: ReactNode
}) {
  return (
    <details className={cx(styles.fold, className)} open={open} onToggle={onToggle}>
      <summary>
        {title}
        <PlusMark />
      </summary>
      {children}
    </details>
  )
}
