import type { ReactNode } from 'react'
import { PlusMark } from './icons'
import styles from './site.module.css'

export interface AccordionItem {
  /** For links that open one answer, for example /faq#refunds. */
  id?: string
  title: string
  body: ReactNode
  open?: boolean
}

/** Questions that fold open. The browser's own <details>, so it needs no script and find-in-page works. */
export function Accordion({ items }: { items: readonly AccordionItem[] }) {
  return (
    <div className={styles.accordion}>
      {items.map(({ id, title, body, open }) => (
        <details key={id ?? title} id={id} open={open}>
          <summary>
            <h3>{title}</h3>
            <PlusMark />
          </summary>
          <div className={styles.accordionBody}>{body}</div>
        </details>
      ))}
    </div>
  )
}
