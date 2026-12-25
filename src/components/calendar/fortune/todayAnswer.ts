/**
 * What the main screen says about today: the same day, the same mark, the same name, picture and things as
 * the calendar (TodayCard.tsx and DayFace.tsx), short enough for one band. Pure: the month comes from
 * loadPlainMonth(), the date from the caller.
 *
 * A month stored before the thirteen kinds has the name of the mark and one sentence (dayAnswer).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { DayActs, KindId, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { dayAnswer } from '@/lib/calendar-engine/plain/dayAnswer'
import { drawnState, say, shortDate } from '@/lib/calendar-engine/plain/plainWords'
import { dayTitle } from './calendarView'

export interface TodayAnswer {
  /** 'YYYY-MM-DD' */
  date: string
  /** The mark the calendar draws on this day. 'plain' is a day without one. */
  kind: 'best' | 'good' | 'easy' | 'plain'
  title: string
  line: string
  /** What the day is about: its picture. Missing in a day stored before the thirteen kinds. */
  about?: KindId | 'any'
  /** Under 19: the picture of school instead of work. */
  young?: true
}

/** Two rows of the band. */
const ROOM = 48

/** The things of the day, as many as the band has room for. A sun day without one kind has its line. */
function thingsOf(acts: DayActs): string {
  const words = acts.words ?? []
  const all = words.join(' · ')
  if (!all) return acts.do?.text ?? acts.leave?.text ?? ''
  return all.length <= ROOM ? all : words.slice(0, 2).join(' · ')
}

const TITLES: Record<TodayAnswer['kind'], Record<AppLocale, string>> = {
  best: { en: 'Best this month', ko: '이번 달 최고의 날' },
  good: { en: 'A good day', ko: '좋은 날' },
  easy: { en: 'Take it easy', ko: '쉬어 가는 날' },
  plain: { en: 'In-between day', ko: '중간인 날' },
}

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
  if (day.acts?.kind) {
    const { kind: about, young } = day.acts
    const line = thingsOf(day.acts)
    return { date, kind, title: dayTitle(day, locale), line, about, ...(young && { young }) }
  }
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
      : dayAnswer(day, locale, { isToday: true, lunarYearAnimal }).line,
  }
}
