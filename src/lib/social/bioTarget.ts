// src/lib/social/bioTarget.ts
//
// What the link in our social profiles opens. The owner sets one address per profile, once
// (destinypal.com/go/<place>); the page behind it changes here. The day is the social day (dayKey.ts,
// US Eastern), the day the posts and stories are written for, so "link in bio" in a post and the link
// itself always mean the same page.

import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'

type Env = Record<string, string | undefined>

/** The profiles that carry our link. The name is also the utm_source of the visit. */
export const BIO_PLACES = ['threads', 'instagram', 'tiktok', 'youtube'] as const

export interface BioTarget {
  path: string
  /** utm_campaign of the visit */
  campaign: string
  /** which last line the day stories print (cardImageUrl.ts, `kind`) */
  story: 'day' | 'y2027'
  /** what the reader gets there, for the writer's brief: only what the page really gives */
  gives: string
}

interface Season extends BioTarget {
  /** first and last social day, both included */
  from: string
  to: string
  /** a page with an off switch: while it is off the row does not count */
  open?: (env: Env) => boolean
}

const CALENDAR: BioTarget = {
  path: '/calendar',
  campaign: 'bio_cal',
  story: 'day',
  gives:
    "a free calendar of the reader's good and take-it-easy days this month, made from their birth date, no sign-in",
}

/** The first row that fits the day counts. On every other day the link opens the calendar. */
const SEASONS: readonly Season[] = [
  {
    from: '2026-12-26',
    to: '2027-02-06',
    path: '/2027',
    campaign: 'bio_y27',
    story: 'y2027',
    gives:
      "a free 2027 preview made from the reader's birth date (when their Korean new year starts, and their first key weeks), no sign-in",
    open: isYearReportEnabled,
  },
]

/** What the profile link opens on a social day ('YYYY-MM-DD', socialDayKey). */
export function bioTarget(date: string, env: Env = process.env): BioTarget {
  return SEASONS.find((s) => date >= s.from && date <= s.to && (s.open?.(env) ?? true)) ?? CALENDAR
}

/** The writer's brief, one line: the page behind "link in bio" on that social day, and nothing else. */
export function bioBriefLineEn(date: string, env: Env = process.env): string {
  return `Profile link (the only thing "link in bio" may mean today): ${bioTarget(date, env).gives}`
}

/**
 * Where /go/<place> leads on a social day: always a page of ours, with the marks of our own place names.
 * Any other name opens the calendar without marks, so no text from an address ever gets into the answer.
 */
export function bioLocation(place: string, date: string, env: Env = process.env): string {
  const source = BIO_PLACES.find((p) => p === place.toLowerCase())
  if (!source) return CALENDAR.path
  const { path, campaign } = bioTarget(date, env)
  return `${path}?utm_source=${source}&utm_medium=bio&utm_campaign=${campaign}`
}
