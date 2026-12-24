import type { SiteLocale } from '@/components/site/links'
import type { TextDay } from '@/lib/destiny/twoReports/ai/types'
import { inLanguage, type InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { YearVersion } from '@/lib/destiny/twoReports/types'
import { dateWords, monthShort } from '@/lib/destiny/twoReports/words'
import { Part } from './Part'
import css from './report.module.css'

type YearPage = InLanguage<YearVersion['calendar']>
/** The days that only the longer text names say what they are for: they share the colour of the asks. */
type Marked = YearPage['days'][number] & { kind?: TextDay['kind'] }
type Behind = YearPage['marks'][number]

const WEEK: Record<SiteLocale, string> = { en: 'SMTWTFS', ko: '일월화수목금토' }

const isoDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)

function Month({
  year,
  month,
  days,
  marks,
  locale,
}: {
  year: number
  month: number
  days: readonly Marked[]
  marks: readonly Behind[]
  locale: SiteLocale
}) {
  const before = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return (
    <div>
      <b>{monthShort(month)[locale]}</b>
      <div>
        {[...WEEK[locale]].map((letter, at) => (
          <i key={at}>{letter}</i>
        ))}
        {Array.from({ length }, (_, at) => {
          const date = isoDay(year, month, at + 1)
          const here = days.filter((day) => date >= day.date && date <= (day.to ?? day.date))
          // The one evening in the middle of four weeks for asking keeps its own colour.
          const mark = here.find(({ to }) => !to) ?? here[0]
          const behind = marks.filter(({ from, to }) => from <= date && date <= to)
          return (
            <span
              key={date}
              data-tone={mark?.tone}
              data-day={mark?.kind}
              data-in={behind.map(({ tone }) => tone).join(' ') || undefined}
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

type Look = Partial<Record<'data-tone' | 'data-day' | 'data-in', string>>

/**
 * Twelve small months on one page, with the days of the twelve orders on the stretches to know about. The
 * list above them names the colours, and the date of a single day. The dates of the stretches are for a
 * screen reader and for the printed sheet: on the screen the months say them already.
 */
export function YearGrid({
  page,
  year,
  locale,
}: {
  page: Omit<YearPage, 'days'> & { days: readonly Marked[] }
  year: number
  locale: SiteLocale
}) {
  const when = (from: string, to: string | null) =>
    inLanguage(to && to !== from ? dateWords.range({ from, to }) : dateWords.plain(from), locale)
  // One line for each name, the days with something to do first, and the dates of a line in their order.
  const key = new Map<string, { look: Look; when: Map<string, string>; single: boolean }>()
  const add = (title: string, look: Look, from: string, to: string | null) => {
    const row = key.get(title) ?? { look, when: new Map<string, string>(), single: true }
    row.when.set(from, when(from, to))
    row.single &&= !to || to === from
    key.set(title, row)
  }
  for (const { title, tone, kind, date, to } of page.days)
    add(title, { 'data-tone': tone, 'data-day': kind }, date, to)
  for (const { title, tone, from, to } of page.marks) add(title, { 'data-in': tone }, from, to)
  const inOrder = (dates: ReadonlyMap<string, string>) =>
    [...dates.keys()]
      .sort()
      .map((from) => dates.get(from))
      .join(locale === 'ko' ? ', ' : '; ')
  return (
    <Part title={page.title}>
      <ul className={css.key}>
        {[...key].map(([title, row]) => (
          <li key={title}>
            <i {...row.look} aria-hidden="true" data-print-keep="" />
            <span>
              <strong>{title}</strong>{' '}
              <span data-shown={row.single ? '' : undefined}>{inOrder(row.when)}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className={css.year} aria-hidden="true" data-print-keep="">
        {Array.from({ length: 12 }, (_, at) => (
          <Month
            key={at}
            year={year}
            month={at + 1}
            days={page.days}
            marks={page.marks}
            locale={locale}
          />
        ))}
      </div>
    </Part>
  )
}
