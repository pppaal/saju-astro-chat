/** The circled days of a report as entries of a calendar file. One entry each, all day, no birth data. */
import { icsDate, type IcsEvent } from '@/lib/destiny/yearReport/ics'
import type { TextDay } from './ai/types'
import type { CircledDay, YearVersion } from './types'
import { b } from './words'

const LAST_LINE = b('A reading, not a promise.', '약속이 아니라 풀이예요.')

const nextDay = (date: string): string => {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + 1)
  return day.toISOString().slice(0, 10)
}

/** The same id for the same day and order, so adding the file again changes nothing. */
const uidOf = (reportId: string, day: CircledDay | TextDay) =>
  `${reportId}-${icsDate(day.date)}-${'kind' in day ? day.kind : day.tone}@destinypal.com`

export function calendarEvents(
  reportId: string,
  version: Pick<YearVersion, 'calendar'>,
  locale: 'en' | 'ko',
  /** The days only the longer text names. */
  more: readonly TextDay[] = []
): IcsEvent[] {
  return [...version.calendar.days, ...more].map((day) => ({
    uid: uidOf(reportId, day),
    title: day.title[locale],
    desc: `${day.note[locale]}\n\n${LAST_LINE[locale]}`,
    allDay: true,
    start: icsDate(day.date),
    end: icsDate(nextDay(day.to ?? day.date)),
    file: `destinypal-${day.date}.ics`,
  }))
}
