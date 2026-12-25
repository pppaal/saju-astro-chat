import type { ReactNode } from 'react'
import styles from './site.module.css'

/** Long text made of plain h2, h3, p, ul, ol, table and a: a policy, a blog post, a long answer. */
export function Prose({ children }: { children: ReactNode }) {
  return <div className={styles.prose}>{children}</div>
}
