import { useId, type ReactNode } from 'react'
import css from './report.module.css'

/** One idea of the report: a small line in red, a headline, then the content. */
export function Part({
  label,
  title,
  lead,
  children,
}: {
  label?: string
  title: string
  lead?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={css.part}>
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
