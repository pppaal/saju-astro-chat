import type { ReactNode } from 'react'
import styles from './life.module.css'

export interface Step {
  key: string
  /** Small, over the number: 'Age 35'. */
  over?: string
  /** Large, at the left: '2027', '31–40'. */
  when: string
  /** Small, under the number: 'to 2047'. */
  under?: string
  title?: string
  /** 'You are here' */
  here?: string
  /** Beside the words on a wide screen, under the title on a phone. */
  aside?: ReactNode
  children?: ReactNode
}

/** Times of a life from top to bottom: when at the left, what it is about beside it. */
export function Timeline({ steps }: { steps: readonly Step[] }) {
  return (
    <ol className={styles.timeline}>
      {steps.map(({ key, over, when, under, title, here, aside, children }) => (
        <li key={key} data-here={here ? true : undefined}>
          <div className={styles.when}>
            {over && <span>{over}</span>}
            <b>{when}</b>
            {under && <span>{under}</span>}
          </div>
          <div className={styles.what}>
            {here && <p className={styles.here}>{here}</p>}
            {title && <p className={styles.name}>{title}</p>}
            {aside && <p className={styles.beside}>{aside}</p>}
            {children}
          </div>
        </li>
      ))}
    </ol>
  )
}
