import { Fragment, type ReactNode } from 'react'
import styles from './reading.module.css'

export interface ArticleProps {
  /** Only for a very long text, a <Contents>: beside it on a wide screen, folded above it on a phone. */
  contents?: ReactNode
  /** The one next step, a <NextStep>: beside the text on a wide screen, after it on a phone. */
  next?: ReactNode
  /** What else there is to read, under both. */
  more?: ReactNode
  children: ReactNode
}

/** The inside of every page people come to read: the text, one next step, then what else there is. */
export function Article({ contents, next, more, children }: ArticleProps) {
  return (
    <>
      <div className={styles.article}>
        {contents}
        <article>{children}</article>
        {next && <div>{next}</div>}
      </div>
      {more}
    </>
  )
}

/** Small facts under a title: where it belongs, the date, how long it takes to read. */
export function Facts({ items }: { items: readonly ReactNode[] }) {
  return (
    <p className={`${styles.facts} ${styles.factRow}`}>
      {items.map((item, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className={styles.fact}>
            {i > 0 && <span className={styles.dot}>· </span>}
            {item}
          </span>
        </Fragment>
      ))}
    </p>
  )
}

/** The answer at the start of a reading: ink dots, then the word. The dots only repeat the word. */
export function Verdict({ children, ...meter }: MeterProps & { children: ReactNode }) {
  return (
    <p className={styles.verdict}>
      <Meter {...meter} /> {children}
    </p>
  )
}

interface MeterProps {
  value: number
  of?: number
}

/** Ink dots for how strong something is, next to the words that say it. */
export function Meter({ value, of = 5 }: MeterProps) {
  return (
    <span className={styles.meter} aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} data-full={i < value || undefined} />
      ))}
    </span>
  )
}
