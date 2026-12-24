import type { SiteLocale } from '@/components/site/links'
import { inLanguage, type InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { YearVersion } from '@/lib/destiny/twoReports/types'
import { dateWords, monthShort } from '@/lib/destiny/twoReports/words'
import { Part } from './Part'
import css from './report.module.css'

type YearPage = InLanguage<YearVersion['calendar']>
type Marked = YearPage['days'][number]

const isoDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)

function Month({
  year,
  month,
  days,
  locale,
}: {
  year: number
  month: number
  days: readonly Marked[]
  locale: SiteLocale
}) {
  const before = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return (
    <div>
      <b>{monthShort(month)[locale]}</b>
      <div>
        {Array.from({ length }, (_, at) => {
          const date = isoDay(year, month, at + 1)
          const mark = days.find((day) => date >= day.date && date <= (day.to ?? day.date))
          return (
            <span
              key={date}
              data-tone={mark?.tone}
              style={at ? undefined : { gridColumnStart: before + 1 }}
            >
              {at + 1}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/** Twelve small months on one page, with the days of the twelve orders marked. The list says the same in words. */
export function YearGrid({
  page,
  year,
  locale,
}: {
  page: YearPage
  year: number
  locale: SiteLocale
}) {
  const titles = [...new Set(page.days.map(({ title }) => title))]
  const when = ({ date, to }: Marked) =>
    inLanguage(
      to && to !== date ? dateWords.range({ from: date, to }) : dateWords.plain(date),
      locale
    )
  return (
    <Part title={page.title} lead={page.lead}>
      <div className={css.year} aria-hidden="true" data-print-keep="">
        {Array.from({ length: 12 }, (_, at) => (
          <Month key={at} year={year} month={at + 1} days={page.days} locale={locale} />
        ))}
      </div>
      <ul className={css.key}>
        {titles.map((title) => {
          const days = page.days.filter((day) => day.title === title)
          return (
            <li key={title}>
              <i data-tone={days[0].tone} aria-hidden="true" data-print-keep="" />
              <span>
                <strong>{title}</strong> {days.map(when).join(locale === 'ko' ? ', ' : '; ')}
              </span>
            </li>
          )
        })}
      </ul>
    </Part>
  )
}
