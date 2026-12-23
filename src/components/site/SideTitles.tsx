import type { ReactNode } from 'react'
import styles from './SideTitles.module.css'

/**
 * Put the sections of a page inside. On a wide screen their titles stand at the left and stay in view
 * while the text beside them scrolls. On a phone nothing changes.
 */
export function SideTitles({ children }: { children: ReactNode }) {
  return <div className={styles.sideTitles}>{children}</div>
}
