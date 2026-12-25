import type { SiteLocale } from '@/components/site/links'
import type { SavedTarotReading } from './historyClientUtils'

const TAG: Record<SiteLocale, string> = { en: 'en-US', ko: 'ko-KR' }

const written = (timestamp: number, locale: SiteLocale, parts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(TAG[locale], parts).format(timestamp)

/** Days between two moments as the visitor's calendar counts them: 11 pm and 1 am are a day apart. */
function daysApart(earlier: Date, later: Date): number {
  const midnight = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((midnight(later) - midnight(earlier)) / 86_400_000)
}

/** 'Today', 'Yesterday' or 'Dec 4'. The month above the row says the year. */
export function shortDay(timestamp: number, locale: SiteLocale, now: Date = new Date()): string {
  const apart = daysApart(new Date(timestamp), now)
  if (apart === 0) return locale === 'ko' ? '오늘' : 'Today'
  if (apart === 1) return locale === 'ko' ? '어제' : 'Yesterday'
  return written(timestamp, locale, { month: 'short', day: 'numeric' })
}

/** 'December 4, 2026' */
export function fullDay(timestamp: number, locale: SiteLocale): string {
  return written(timestamp, locale, { year: 'numeric', month: 'long', day: 'numeric' })
}

export interface Month {
  /** 'December 2026' */
  title: string
  readings: SavedTarotReading[]
}

/** The readings in the order they come in, one group for each month. */
export function byMonth(readings: readonly SavedTarotReading[], locale: SiteLocale): Month[] {
  const months: Month[] = []
  for (const reading of readings) {
    const title = written(reading.timestamp, locale, { year: 'numeric', month: 'long' })
    const last = months.at(-1)
    if (last?.title === title) last.readings.push(reading)
    else months.push({ title, readings: [reading] })
  }
  return months
}
