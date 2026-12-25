// src/lib/tarot/table/holidays.ts
//
// 오늘 둘레의 명절과 기념일. 크리스마스 다음 날 온 사람에게는 그 날이 이미 이야기의 일부다. 순수 함수.
// 요일만 불러도 하루뿐이게 앞뒤 엿새까지만 본다. 영어는 미국의 날, 한국어는 한국의 날이다.

import { lunarToSolar } from '@/lib/saju/lunarDate'
import { usHolidayName } from '@/lib/social/holidays'
import type { TableLang } from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const REACH = 6

const KOREAN: Readonly<Record<string, string>> = {
  '01-01': '새해 첫날',
  '03-01': '삼일절',
  '05-05': '어린이날',
  '05-08': '어버이날',
  '12-24': '크리스마스이브',
  '12-25': '크리스마스',
  '12-31': '한 해의 마지막 날',
}

const isLunar = (iso: string, month: number, day: number): boolean => {
  const found = lunarToSolar(Number(iso.slice(0, 4)), month, day)
  if (!found.ok) return false
  const { year, month: m, day: d } = found.solar
  return iso === new Date(Date.UTC(year, m - 1, d)).toISOString().slice(0, 10)
}

function koreanName(iso: string): string | null {
  if (isLunar(iso, 1, 1)) return '설날'
  if (isLunar(iso, 8, 15)) return '추석'
  return KOREAN[iso.slice(5)] ?? null
}

function whenIs(away: number, at: Date, lang: TableLang): string {
  const ko = lang === 'ko'
  if (away === 0) return ko ? '오늘' : 'today'
  if (away === -1) return ko ? '어제' : 'yesterday'
  if (away === 1) return ko ? '내일' : 'tomorrow'
  const weekday = new Intl.DateTimeFormat(ko ? 'ko-KR' : 'en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(at)
  if (away > 0) return ko ? `오는 ${weekday}` : `this coming ${weekday}`
  return ko ? `지난 ${weekday}` : `this past ${weekday}`
}

/** "Christmas Day (yesterday)" 처럼, 지난 것부터 차례로. date 는 그 사람이 있는 곳의 오늘(YYYY-MM-DD). */
export function holidaysAround(date: string, lang: TableLang): string[] {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN
  if (Number.isNaN(start)) return []
  const found: string[] = []
  for (let away = -REACH; away <= REACH; away++) {
    const at = new Date(start + away * DAY_MS)
    const iso = at.toISOString().slice(0, 10)
    const name = lang === 'ko' ? koreanName(iso) : usHolidayName(iso)
    if (name) found.push(`${name} (${whenIs(away, at, lang)})`)
  }
  return found
}
