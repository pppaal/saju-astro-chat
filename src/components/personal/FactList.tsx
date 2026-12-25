import type { ReactNode } from 'react'
import styles from './factList.module.css'

export interface Fact {
  label: string
  value: ReactNode
}

/** What is known, a label and its value in each row: birth details, counts, places in a chart. */
export function FactList({ items, busy = false }: { items: readonly Fact[]; busy?: boolean }) {
  return (
    <dl className={styles.facts} aria-busy={busy || undefined}>
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          {/* The row keeps its height while the value is on its way. */}
          <dd>{busy ? '\u00a0' : value}</dd>
        </div>
      ))}
    </dl>
  )
}
