import type { ReactNode } from 'react'
import type { SiteLocale } from '@/components/site/links'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { MonthRow, YearVersion } from '@/lib/destiny/twoReports/types'
import { Part, Say } from './Part'
import css from './report.module.css'
import { Why } from './Why'

type Row = Pick<MonthRow, 'name' | 'order' | 'say' | 'detail' | 'why'> &
  Partial<Pick<MonthRow, 'tag'>>

/** One month: the order, and behind a tap the words to say and the reason. */
export function MonthFold({
  row: { name, order, tag, say, detail, why },
  locale,
  open,
}: {
  row: InLanguage<Row>
  locale: SiteLocale
  open?: boolean
}) {
  return (
    <details open={open}>
      <summary>
        <b>{name}</b>
        <span>{order}</span>
        {tag && <i data-tone={tag.tone}>{tag.text}</i>}
      </summary>
      <div>
        {say && <Say>{say}</Say>}
        <p>{detail}</p>
        <Why why={why} locale={locale} />
      </div>
    </details>
  )
}

/** Screen 3: one thing a month. A tap on a month opens the words to say and the reason. */
export function MonthPath({
  months,
  locale,
  button,
  note,
}: {
  months: InLanguage<YearVersion['months']>
  locale: SiteLocale
  button: ReactNode
  note: string
}) {
  return (
    <Part title={months.title} lead={months.lead}>
      <div className={css.months}>
        {months.rows.map((row) => (
          <MonthFold key={row.month} row={row} locale={locale} />
        ))}
      </div>
      <div className={css.mainButton} data-print-hide="">
        {button}
      </div>
      <p className={css.promise} data-print-hide="">
        {note}
      </p>
    </Part>
  )
}
