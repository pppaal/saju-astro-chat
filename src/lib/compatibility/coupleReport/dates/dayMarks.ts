/**
 * The marks our own calendar gives to every day of one person: good, ordinary, uneven or take it
 * easy. The same calculation as /calendar, without its texts and without storing anything.
 *
 * The calendar knows whether somebody is a man or a woman (it turns the ten-year cycles around), and
 * this form never asks. So we calculate both and a day counts only when it holds either way. Then
 * nobody finds another mark for the same day on /calendar.
 */
import { reconcileCellOneLine } from '@/components/calendar/adapters/toDay'
import { cellLocationFor } from '@/lib/calendar-engine/cellLocation'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { deriveLayeredScores } from '@/lib/calendar-engine/derivers/layeredScore'
import { buildCalendar } from '@/lib/calendar-engine/index'
import type { PersonFacts } from '../facts/person'
import type { IsoDate } from '../types'

/** `best` of the calendar is the best of the good ones. Here it is simply good. */
export type DayMark = 'good' | 'ordinary' | 'mixed' | 'easy'
type Marks = Map<IsoDate, { mark: DayMark; score: number }>

export interface DayFor {
  /** Marked good either way. */
  good: boolean
  /** Marked good or ordinary either way. */
  usable: boolean
  /** Marked uneven or take it easy either way. */
  uneasy: boolean
  /** Marked take it easy either way. */
  easy: boolean
  /** The lower of the two scores, 0 to 100. Only for sorting, never printed. */
  score: number
}

/** The calendar compares the days of one month with each other, so it is always built whole. */
const lastDayOf = (yearMonth: string) => {
  const [year, month] = yearMonth.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
}

export const monthsBetween = (from: IsoDate, to: IsoDate): string[] => {
  const months: string[] = []
  let [year, month] = from.split('-').map(Number)
  for (;;) {
    const name = `${year}-${String(month).padStart(2, '0')}`
    if (name > to.slice(0, 7)) return months
    months.push(name)
    month += 1
    if (month > 12) [year, month] = [year + 1, 1]
  }
}

/** Everything here is pure arithmetic. In between, the server answers whoever else is waiting. */
const letOthersThrough = () => new Promise<void>((resolve) => setImmediate(resolve))

async function marksAs(
  gender: 'female' | 'male',
  person: PersonFacts,
  months: string[],
  options: { now: Date; timeZone: string }
): Promise<Marks> {
  const natal = await buildNatalContext({
    birthDate: person.birthDate,
    birthTime: person.birthTime ?? '12:00',
    birthTimeUnknown: !person.timeKnown,
    birthCityUnknown: !person.placeKnown,
    gender,
    latitude: person.latitude,
    longitude: person.longitude,
    timeZone: person.zone,
    now: options.now,
  })
  const cellLocation = cellLocationFor(person.zone, options.timeZone)
  const marks: Marks = new Map()
  for (const month of months) {
    await letOthersThrough()
    const cells = await buildCalendar(
      natal,
      { start: `${month}-01`, end: lastDayOf(month), granularity: 'day' },
      { includeEvidence: false, ...(cellLocation ? { cellLocation } : {}) }
    )
    await letOthersThrough()
    const { daily } = deriveLayeredScores(cells)
    for (const cell of cells) {
      const date = cell.datetime.slice(0, 10)
      const { dayTone, score } = reconcileCellOneLine(cell, daily.get(date)?.score)
      const mark: DayMark =
        dayTone.tone === 'positive'
          ? 'good'
          : dayTone.tone === 'caution'
            ? 'easy'
            : dayTone.flavor === 'volatile'
              ? 'mixed'
              : 'ordinary'
      marks.set(date, { mark, score })
    }
  }
  return marks
}

/** Every day from `from` to `to` for one person, true whatever the person's calendar was told. */
export async function markDays(
  person: PersonFacts,
  options: { from: IsoDate; to: IsoDate; now: Date; timeZone: string }
): Promise<Map<IsoDate, DayFor>> {
  const months = monthsBetween(options.from, options.to)
  const one = await marksAs('female', person, months, options)
  const other = await marksAs('male', person, months, options)
  const days = new Map<IsoDate, DayFor>()
  for (const [date, x] of one) {
    if (date < options.from || date > options.to) continue
    const y = other.get(date)!
    const both = (...marks: DayMark[]) => marks.includes(x.mark) && marks.includes(y.mark)
    days.set(date, {
      good: both('good'),
      usable: both('good', 'ordinary'),
      uneasy: both('mixed', 'easy'),
      easy: both('easy'),
      score: Math.min(x.score, y.score),
    })
  }
  return days
}
