// src/lib/social/toon/pipeline/config.ts
//
// The one switch of the automatic comics, read from the environment (nothing else, no clock).
//
//   SOCIAL_TOONS=hold (default)  comics are made every day; the starter pack goes out, new ones wait for the owner's
//                                tap or for a yes of the AI that looked at the pictures (LOOK_PROVEN)
//   SOCIAL_TOONS=auto            the same: nothing goes out that nobody has looked at
//   SOCIAL_TOONS=off             the old posts, nothing of the comics runs
//   SOCIAL_TOON_LOOK=off         the AI's look at the pictures releases nothing (lookReleases)
//   SOCIAL_TOONS_FIRST_DAY       YYYY-MM-DD in US Eastern time, instead of FIRST_DAY below. Until day 1 the old
//                                posts go on.

export type ToonMode = 'hold' | 'auto'

export interface ToonDay {
  mode: ToonMode
  /** 1 on the first day */
  day: number
}

/**
 * Was the AI's look at the pictures tried on comics with planted faults, and was it good enough? Yes, on 2 January 2027,
 * with exactly the words and the picture size of look.ts: 20 of 20 planted faults found, 1 of 21 good comics refused
 * (needed: 18, and at most 2). Whoever changes LOOK_INSTRUCTION or LOOK_SIZE sets this to false until it was tried
 * again; then it only writes what it sees, and every new comic waits for the tap.
 */
const LOOK_PROVEN = true

const isOff = (name: string): boolean =>
  ['off', 'false', '0'].includes((process.env[name] || '').trim().toLowerCase())

/** Does the AI's yes release a comic? SOCIAL_TOON_LOOK=off: no, every new comic waits for the tap. */
export const lookReleases = (): boolean => LOOK_PROVEN && !isOff('SOCIAL_TOON_LOOK')

/**
 * The switch of the example card and of the written post. Asked when one is made and once more before it goes out, so
 * switching off also stops what was made the day before.
 */
export const extraSwitchedOff = (kind: 'product' | 'text'): boolean =>
  isOff(kind === 'product' ? 'SOCIAL_PRODUCT_POST' : 'SOCIAL_REACH_TEXT')

/** A comic goes to Instagram on day D and to Threads this many days later. */
export const THREADS_DELAY_DAYS = 2

/** Day 1 of the comics, US Eastern. */
const FIRST_DAY = '2027-01-02'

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

/** The switch. Not set = 'hold'; any other word than 'hold' and 'auto' is off. */
export function toonMode(): ToonMode | null {
  const v = (process.env.SOCIAL_TOONS || '').trim().toLowerCase() || 'hold'
  return v === 'hold' || v === 'auto' ? v : null
}

/** The first day. Something that is not a date does not move it. */
export function toonStart(): string {
  const v = (process.env.SOCIAL_TOONS_FIRST_DAY || '').trim()
  return dayNumber(v) === null ? FIRST_DAY : v
}

/** Is this social day (US Eastern) a comics day, and which one? null = the old posts. */
export function toonDay(date: string): ToonDay | null {
  const mode = toonMode()
  if (!mode) return null
  const today = dayNumber(date)
  const first = dayNumber(toonStart())
  if (today === null || first === null || today < first) return null
  return { mode, day: today - first + 1 }
}
