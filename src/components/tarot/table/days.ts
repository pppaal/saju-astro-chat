// src/components/tarot/table/days.ts
//
// 날짜 셈. 모두 이 기기의 날짜이고, 서머타임이 바뀌는 날에도 밀리지 않게 정오로 만든다.

import type { TableLang } from '@/lib/tarot/table/types'

/** YYYY-MM-DD */
export function ymdOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** YYYY-MM-DD 를 그날로. 없는 날이면 null. */
export function dayFrom(ymd: string): Date | null {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd) ?? []
  if (!y) return null
  const day = new Date(Number(y), Number(m) - 1, Number(d), 12)
  return ymdOf(day) === ymd ? day : null
}

export const daysAfter = (now: Date, days: number): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12)

/** 한 달 뒤 같은 날. 그 달에 그 날이 없으면 마지막 날(1월 31일 → 2월 28일). */
export function monthAfter(now: Date): Date {
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()]
  const last = new Date(y, m + 2, 0).getDate()
  return new Date(y, m + 1, Math.min(d, last), 12)
}

/** "December 23" · "12월 23일" */
export const dayWords = (
  date: Date,
  lang: TableLang,
  parts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }
): string => date.toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', parts)
