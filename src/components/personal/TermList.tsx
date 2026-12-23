import type { ReactNode } from 'react'
import styles from './termList.module.css'

export interface Term {
  key?: string
  term: ReactNode
  /** A short fact beside the word: where it stands, how strong it is. */
  note?: ReactNode
  text?: ReactNode
}

/** Words with what they mean. One look for characters, planets, houses and the glossary. */
export function TermList({ items }: { items: readonly Term[] }) {
  return (
    <dl className={styles.terms}>
      {items.map(({ key, term, note, text }, i) => (
        <div key={key ?? i}>
          <dt>{term}</dt>
          {note && <dd className={styles.note}>{note}</dd>}
          {text && <dd>{text}</dd>}
        </div>
      ))}
    </dl>
  )
}
