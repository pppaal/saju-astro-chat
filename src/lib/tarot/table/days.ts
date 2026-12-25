// src/lib/tarot/table/days.ts
//
// 그 사람이 있는 곳의 오늘과 그 둘레의 명절. 리더에게는 달력이 없다. 순수 함수.

import { holidaysAround } from './holidays'
import type { TableLang } from './types'

export interface AroundToday {
  /** 요일과 해까지. */
  readonly today: string
  /** 앞뒤 엿새의 명절과 기념일(holidays.ts). 없으면 빈 목록. */
  readonly holidays: readonly string[]
}

/** date 는 그 사람이 있는 곳의 오늘(YYYY-MM-DD). 날짜가 아니면 null. */
export function aroundToday(date: string, lang: TableLang): AroundToday | null {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN
  if (Number.isNaN(at)) return null
  const today = new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(at)
  return { today, holidays: holidaysAround(date, lang) }
}
