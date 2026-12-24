/** Marks of eight weeks for one person, made up: the real ones take seconds a pair. */
import type { DayFor } from '@/lib/compatibility/coupleReport/dates/dayMarks'
import { plusDays, type DaysOf } from '@/lib/compatibility/coupleReport/dates/pickDays'

type Kind = Omit<DayFor, 'score'>
const NONE: Kind = { good: false, usable: false, uneasy: false, easy: false }
/** Good, good or ordinary, uneven, take it easy, and one the calendar isn't sure of. */
const KINDS: readonly Kind[] = [
  { ...NONE, good: true, usable: true },
  { ...NONE, usable: true },
  { ...NONE, uneasy: true },
  { ...NONE, uneasy: true, easy: true },
  { ...NONE, uneasy: true, easy: true },
  { ...NONE, good: true, usable: true },
  { ...NONE, usable: true },
  { ...NONE, uneasy: true },
  NONE,
]

/** Every day of a stretch. */
export function daysFrom({ from, to }: { from: string; to: string }): string[] {
  const days = [from]
  while (days[days.length - 1] < to) days.push(plusDays(days[days.length - 1], 1))
  return days
}

export function madeUpMarks(next: () => number, from: string, to: string): DaysOf {
  const days = new Map<string, DayFor>()
  for (const date of daysFrom({ from, to })) {
    const kind = KINDS[Math.floor(next() * KINDS.length)]
    days.set(date, { ...kind, score: Math.round(next() * 100) })
  }
  return days
}
