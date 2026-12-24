import { useId, type ReactNode } from 'react'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { TopArt } from '@/lib/destiny/twoReports/types'
import { Drawing } from './Drawing'
import css from './report.module.css'

/** One idea of the report: a small line in red, a headline, then the content. */
export function Part({
  label,
  title,
  lead,
  art,
  children,
}: {
  label?: string
  title: string
  lead?: ReactNode
  art?: InLanguage<TopArt> | null
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={css.part}>
      {art && <Drawing art={art} small />}
      <div className={css.partTop}>
        {label && <p className={css.label}>{label}</p>}
        <h2 id={id}>{title}</h2>
        {lead && <p className={css.reason}>{lead}</p>}
      </div>
      <div className={css.partBody}>{children}</div>
    </section>
  )
}

/** Words to say out loud, in quotation marks already. Looks like a note, not like a button. */
export const Say = ({ children }: { children: ReactNode }) => <p className={css.say}>{children}</p>
