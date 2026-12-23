import type { ReactNode } from 'react'
import { ButtonLink } from './Button'
import styles from './reading.module.css'

/** For the top of a page: its one main button, and beside it what that costs or how long it takes. */
export function StartHere({
  href,
  note,
  children,
}: {
  href: string
  note: string
  children: ReactNode
}) {
  return (
    <div className={styles.startHere}>
      <ButtonLink href={href}>{children}</ButtonLink>
      <p>{note}</p>
    </div>
  )
}
