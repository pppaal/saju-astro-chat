import type { ComponentProps, ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { MonthRow } from '@/lib/destiny/twoReports/types'
import { Part, Say } from './Part'
import css from './report.module.css'
import { Why } from './Why'

type Row = Pick<MonthRow, 'name' | 'order' | 'say' | 'detail' | 'why'> &
  Partial<Pick<MonthRow, 'tag'>>

/** One month: its order is open to see, the rest waits behind a tap. */
export function MonthLine({
  row: { name, order, tag },
  open,
  children,
}: {
  row: Pick<InLanguage<Row>, 'name' | 'order' | 'tag'>
  open?: boolean
  children: ReactNode
}) {
  return (
    <details open={open}>
      <summary>
        <b>{name}</b>
        <span>{order}</span>
        {tag && <i data-tone={tag.tone}>{tag.text}</i>}
      </summary>
      <div>{children}</div>
    </details>
  )
}

/** One month of the table report: behind the tap are the words to say and the reason. */
export function MonthFold({
  row,
  locale,
  open,
}: {
  row: InLanguage<Row>
  locale: SiteLocale
  open?: boolean
}) {
  return (
    <MonthLine row={row} open={open}>
      {row.say && <Say>{row.say}</Say>}
      <p>{row.detail}</p>
      <Why why={row.why} locale={locale} />
    </MonthLine>
  )
}

/** Screen 3: one thing a month. A tap on a month opens it. */
export function MonthPath({
  title,
  lead,
  art,
  button,
  note,
  children,
}: Pick<ComponentProps<typeof Part>, 'title' | 'lead' | 'art' | 'children'> & {
  button: ReactNode
  note: string
}) {
  return (
    <Part title={title} lead={lead} art={art}>
      <div className={css.months}>{children}</div>
      <div className={css.mainButton} data-print-hide="">
        {button}
      </div>
      <p className={css.promise} data-print-hide="">
        {note}
      </p>
    </Part>
  )
}
