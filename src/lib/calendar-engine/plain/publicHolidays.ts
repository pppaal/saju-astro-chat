/**
 * 공휴일 — 공개된 달력 날짜(읽기가 아니다). EN 화면은 US 연방 공휴일(규칙으로 계산),
 * KO 화면은 한국 양력 고정 공휴일만(음력 명절은 계산하지 않는다).
 *
 * 순수 함수. 날짜는 그레고리력 연 · 월 · 일 — 시간대와 무관하다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'

export interface PublicHoliday {
  /** 'YYYY-MM-DD'. */
  iso: string
  /** plainCalendar.HOLIDAY_WORDS 의 키. */
  key: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

/** 그 달의 n번째 요일(0 = 일요일). n = -1 이면 마지막. */
export function nthWeekday(y: number, m: number, weekday: number, n: number): number {
  if (n > 0) {
    const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
    return 1 + ((weekday - firstDow + 7) % 7) + 7 * (n - 1)
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lastDow = new Date(Date.UTC(y, m - 1, last)).getUTCDay()
  return last - ((lastDow - weekday + 7) % 7)
}

export function usFederalHolidays(y: number): PublicHoliday[] {
  return [
    { iso: iso(y, 1, 1), key: 'newYear' },
    { iso: iso(y, 1, nthWeekday(y, 1, 1, 3)), key: 'mlk' },
    { iso: iso(y, 2, nthWeekday(y, 2, 1, 3)), key: 'presidents' },
    { iso: iso(y, 5, nthWeekday(y, 5, 1, -1)), key: 'memorial' },
    { iso: iso(y, 6, 19), key: 'juneteenth' },
    { iso: iso(y, 7, 4), key: 'independence' },
    { iso: iso(y, 9, nthWeekday(y, 9, 1, 1)), key: 'labor' },
    { iso: iso(y, 10, nthWeekday(y, 10, 1, 2)), key: 'columbus' },
    { iso: iso(y, 11, 11), key: 'veterans' },
    { iso: iso(y, 11, nthWeekday(y, 11, 4, 4)), key: 'thanksgiving' },
    { iso: iso(y, 12, 25), key: 'christmas' },
  ]
}

export function koreanFixedHolidays(y: number): PublicHoliday[] {
  return [
    { iso: iso(y, 1, 1), key: 'newYear' },
    { iso: iso(y, 3, 1), key: 'krSamil' },
    { iso: iso(y, 5, 5), key: 'krChildren' },
    { iso: iso(y, 6, 6), key: 'krMemorial' },
    { iso: iso(y, 8, 15), key: 'krLiberation' },
    { iso: iso(y, 10, 3), key: 'krFoundation' },
    { iso: iso(y, 10, 9), key: 'krHangul' },
    { iso: iso(y, 12, 25), key: 'christmas' },
  ]
}

/**
 * Dates everybody knows that are no days off. Shown by name next to the day, never as a public holiday,
 * and never counted anywhere: marks, scores and lines do not read this list.
 */
export function knownDays(y: number, locale: AppLocale): PublicHoliday[] {
  const everywhere = [
    { iso: iso(y, 2, 14), key: 'valentine' },
    { iso: iso(y, 12, 24), key: 'christmasEve' },
    { iso: iso(y, 12, 31), key: 'newYearsEve' },
  ]
  if (locale === 'ko') return [...everywhere, { iso: iso(y, 5, 8), key: 'krParents' }]
  return [
    ...everywhere,
    { iso: iso(y, 5, nthWeekday(y, 5, 0, 2)), key: 'mothersDay' },
    { iso: iso(y, 6, nthWeekday(y, 6, 0, 3)), key: 'fathersDay' },
    { iso: iso(y, 10, 31), key: 'halloween' },
  ]
}

export function knownDaysInMonth(y: number, m: number, locale: AppLocale): PublicHoliday[] {
  const prefix = `${y}-${pad(m)}-`
  return knownDays(y, locale).filter((h) => h.iso.startsWith(prefix))
}

/** 그 달의 공휴일 — 화면 로케일이 고른다(EN = US, KO = 한국). */
export function holidaysInMonth(y: number, m: number, locale: AppLocale): PublicHoliday[] {
  const all = locale === 'ko' ? koreanFixedHolidays(y) : usFederalHolidays(y)
  const prefix = `${y}-${pad(m)}-`
  return all.filter((h) => h.iso.startsWith(prefix))
}
