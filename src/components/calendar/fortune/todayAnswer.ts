/**
 * What the main screen says about today: the same day, the same mark and the same sentence as the Today card
 * of the calendar (TodayCard.tsx), short enough for one band. Only the names of the three marked days are
 * the main screen's own. Pure: the month comes from loadPlainMonth(), the date from the caller.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { drawnState, gloss, say, shortDate } from '@/lib/calendar-engine/plain/plainWords'

export interface TodayAnswer {
  /** 'YYYY-MM-DD' */
  date: string
  /** The mark the calendar draws on this day. 'plain' is a day without one. */
  kind: 'best' | 'good' | 'easy' | 'plain'
  title: string
  line: string
}

const TITLES: Record<TodayAnswer['kind'], Record<AppLocale, string>> = {
  best: { en: 'Best this month', ko: '이번 달 최고의 날' },
  good: { en: 'A good day', ko: '좋은 날' },
  easy: { en: 'Take it easy', ko: '쉬어 가는 날' },
  plain: { en: 'In-between day', ko: '중간인 날' },
}

/** The calendar's own sentence for a day, as its Today card writes it. */
export const dayLine = (day: PlainDay, locale: AppLocale, lunarYearAnimal?: string): string =>
  gloss(day.lineParts?.rest ?? day.line, locale, { lunarYearAnimal })

/** null when the month does not hold that date. */
export function todayAnswer(
  month: PlainMonth,
  date: string,
  locale: AppLocale,
  lunarYearAnimal?: string
): TodayAnswer | null {
  const day = month.days.find((d) => d.iso === date)
  if (!day) return null
  const mark = drawnState(day.k)
  const kind = mark === 'none' ? 'plain' : mark
  const next =
    kind === 'plain'
      ? month.days.find((d) => d.iso > date && ['good', 'best'].includes(drawnState(d.k)))?.iso
      : undefined
  return {
    date,
    kind,
    title: TITLES[kind][locale],
    line: next
      ? `${say.nextGoodLead(locale)} ${shortDate(next, locale)}${locale === 'en' ? '.' : ''}`
      : dayLine(day, locale, lunarYearAnimal),
  }
}
