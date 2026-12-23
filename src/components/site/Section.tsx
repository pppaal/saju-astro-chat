import { useId, type ReactNode } from 'react'
import styles from './site.module.css'

export interface SectionProps {
  /** The h2. */
  title: string
  /** One or two sentences under the title. */
  lead?: string
  /** For links that point at this section, for example /faq#refunds. */
  id?: string
  children: ReactNode
}

/** One part of a page: a headline, maybe a lead, then the content. */
export function Section({ title, lead, id, children }: SectionProps) {
  const headingId = useId()
  return (
    <section id={id} aria-labelledby={headingId} className={styles.section}>
      <h2 id={headingId} className={styles.h2}>
        {title}
      </h2>
      {lead && <p className={styles.sectionLead}>{lead}</p>}
      <div className={styles.sectionBody}>{children}</div>
    </section>
  )
}
