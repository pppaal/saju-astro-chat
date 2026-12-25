import site from '@/components/site/site.module.css'
import styles from '../reading.module.css'

interface StageTopProps {
  title: string
  lead?: string
  /** What the visitor asked, with the words that say so. */
  asked?: { label: string; question: string }
}

/** The title of a step of the reading. The page around it stays the same from step to step. */
export function StageTop({ title, lead, asked }: StageTopProps) {
  return (
    <div className={styles.top}>
      {asked?.question && (
        <p className={styles.asked}>
          <span>{asked.label}</span>
          {asked.question}
        </p>
      )}
      <h1 className={title.length > 40 ? `${site.h1} ${site.h1Long}` : site.h1}>{title}</h1>
      {lead && <p className={site.lead}>{lead}</p>}
    </div>
  )
}
