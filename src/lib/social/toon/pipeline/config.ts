// src/lib/social/toon/pipeline/config.ts
//
// The one switch of the automatic comics, read from the environment (nothing else, no clock).
//
//   SOCIAL_TOONS=off (default)  today's posts, nothing of the comics runs
//   SOCIAL_TOONS=hold           comics are made every day and wait for the owner's tap in the admin
//   SOCIAL_TOONS=auto           comics are made and posted
//   SOCIAL_TOONS_START          YYYY-MM-DD in US Eastern time: day 1. Until that day, and as long as the date
//                               is missing or wrong, the old posts go on.

import { logger } from '@/lib/logger'

export type ToonMode = 'hold' | 'auto'

export interface ToonDay {
  mode: ToonMode
  /** 1 on SOCIAL_TOONS_START */
  day: number
}

/** A comic goes to Instagram on day D and to Threads this many days later. */
export const THREADS_DELAY_DAYS = 2

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000

function dayNumber(date: string): number | null {
  if (!DATE_RE.test(date)) return null
  const [y, m, d] = date.split('-').map(Number)
  const ms = Date.UTC(y, m - 1, d)
  return new Date(ms).toISOString().slice(0, 10) === date ? ms / DAY_MS : null
}

/** date + n calendar days (n may be negative). */
export function shiftDate(date: string, n: number): string {
  const base = dayNumber(date)
  if (base === null) return date
  return new Date((base + n) * DAY_MS).toISOString().slice(0, 10)
}

/** The moment the pictures of a day are drawn for (it decides which address stands under the last one). */
export const noonOf = (date: string): Date => new Date(`${date}T12:00:00Z`)

/** The switch. Anything but 'hold' and 'auto' is off. */
export function toonMode(): ToonMode | null {
  const v = (process.env.SOCIAL_TOONS || '').trim().toLowerCase()
  return v === 'hold' || v === 'auto' ? v : null
}

/** The first day, or null when it is missing or not a date. */
export function toonStart(): string | null {
  const v = (process.env.SOCIAL_TOONS_START || '').trim()
  return dayNumber(v) === null ? null : v
}

let startWarned = false

/** Test only: let the missing start date warn again. */
export function resetToonWarningsForTests(): void {
  startWarned = false
}

/** Is this social day (US Eastern) a comics day, and which one? null = the old posts. */
export function toonDay(date: string): ToonDay | null {
  const mode = toonMode()
  if (!mode) return null
  const start = toonStart()
  if (!start) {
    if (!startWarned) {
      startWarned = true
      logger.warn(
        '[social/toon] SOCIAL_TOONS is on but SOCIAL_TOONS_START is missing: old posts go on'
      )
    }
    return null
  }
  const today = dayNumber(date)
  const first = dayNumber(start)
  if (today === null || first === null || today < first) return null
  return { mode, day: today - first + 1 }
}
