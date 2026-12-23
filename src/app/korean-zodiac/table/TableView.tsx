import type { SiteLocale } from '@/components/site/links'
import { NextStep } from '@/components/site/NextStep'
import type { Seats } from '@/lib/zodiacYear/table'
import { yearFor } from '@/lib/zodiacYear/yearFor'
import { TableScreen } from './TableScreen'

/** The server's half: which year the lines are about, and the last birth year that makes sense. */
export function TableView({ seats, locale, now }: { seats: Seats; locale: SiteLocale; now: Date }) {
  return (
    <TableScreen
      seats={seats}
      locale={locale}
      year={yearFor(now).year}
      lastYear={now.getUTCFullYear()}
      after={<NextStep topic="calendar" locale={locale} />}
    />
  )
}
