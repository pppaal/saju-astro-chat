import { SmartLink } from './SmartLink'
import styles from './reading.module.css'

export interface NameListItem {
  href: string
  label: string
  note?: string
}

/** Many short names, each a link: tarot cards, animals. As many columns as fit, two on a phone. */
export function NameList({ items }: { items: readonly NameListItem[] }) {
  return (
    <ul className={styles.nameList}>
      {items.map(({ href, label, note }) => (
        <li key={`${href} ${label}`}>
          <SmartLink href={href} prefetch={false}>
            {label} {note && <span>{note}</span>}
          </SmartLink>
        </li>
      ))}
    </ul>
  )
}
