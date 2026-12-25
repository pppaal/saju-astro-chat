import { ArrowMark } from './icons'
import { SmartLink } from './SmartLink'
import styles from './site.module.css'

export interface LinkListItem {
  href: string
  label: string
  note?: string
  newTab?: boolean
}

/** Rows that lead somewhere, one tap each. Two columns on a wide screen. */
export function LinkList({ items }: { items: readonly LinkListItem[] }) {
  return (
    <ul className={styles.linkList}>
      {items.map(({ href, label, note, newTab }) => (
        <li key={`${href} ${label}`}>
          <SmartLink href={href} newTab={newTab} className={styles.linkRow}>
            <span>
              <span className={styles.linkLabel}>{label}</span>
              {note && <span className={styles.linkNote}>{note}</span>}
            </span>
            <ArrowMark />
          </SmartLink>
        </li>
      ))}
    </ul>
  )
}
