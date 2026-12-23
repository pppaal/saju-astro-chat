import type { ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import { leafText } from '@/lib/zodiacYear/format'
import type { Day } from '@/lib/zodiacYear/types'
import styles from './zodiacYear.module.css'

export interface Leaf {
  day: Day
  /** Under the leaf: "Dog day". */
  note: ReactNode
  /** Without the red edge. */
  easy?: boolean
}

/** Days as leaves of a tear-off calendar, side by side. */
export function Leaves({ leaves, locale }: { leaves: readonly Leaf[]; locale: SiteLocale }) {
  return (
    <ol className={styles.leaves} data-count={leaves.length}>
      {leaves.map(({ day, note, easy }) => {
        const { month, date, weekday } = leafText(day, locale)
        return (
          <li key={day} data-mark={easy ? 'easy' : undefined}>
            <time dateTime={day}>
              <span>{month} </span>
              <b>{date} </b>
              <span>{weekday}</span>
            </time>
            <p>{note}</p>
          </li>
        )
      })}
    </ol>
  )
}
