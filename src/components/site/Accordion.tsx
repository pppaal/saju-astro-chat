import type { ReactNode } from 'react'
import { RowButton } from './Button'
import { PlusMark } from './icons'
import { InkArt, type InkArtName } from './InkArt'
import styles from './site.module.css'

export interface AccordionItem {
  /** For links that open one answer, for example /faq#refunds. */
  id?: string
  title: string
  /** A small drawing before the title, for lists people scan by eye. */
  art?: InkArtName
  body: ReactNode
  open?: boolean
}

/** Questions that fold open. The browser's own <details>, so it needs no script and find-in-page works. */
export function Accordion({ items }: { items: readonly AccordionItem[] }) {
  return (
    <div className={styles.accordion}>
      {items.map(({ id, title, art, body, open }) => (
        <details key={id ?? title} id={id} open={open}>
          <summary>
            {art && <InkArt name={art} height={36} />}
            <h3>{title}</h3>
            <PlusMark />
          </summary>
          <div className={styles.accordionBody}>{body}</div>
        </details>
      ))}
    </div>
  )
}

export interface AccordionRowProps {
  id: string
  answerId: string
  title: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}

/** The same row for a page that itself remembers which one is open. Put them in <AccordionRows>. */
export function AccordionRow({ id, answerId, title, open, onToggle, children }: AccordionRowProps) {
  return (
    <div>
      <h3>
        <RowButton id={id} aria-expanded={open} aria-controls={answerId} onClick={onToggle}>
          {title}
        </RowButton>
      </h3>
      <div
        id={answerId}
        role="region"
        aria-labelledby={id}
        hidden={!open}
        className={styles.accordionBody}
      >
        {children}
      </div>
    </div>
  )
}

export function AccordionRows({ children }: { children: ReactNode }) {
  return <div className={styles.accordion}>{children}</div>
}
