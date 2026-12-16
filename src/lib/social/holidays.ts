// src/lib/social/holidays.ts
//
// 미국 공휴일·기념일 + 한국 설날 (소셜 하루 = America/New_York 날짜, 순수 — 시계 없음).
//
// 쓰임: 시리즈 "다음 7일"의 조심할 날은 공휴일을 고르지 않는다(크리스마스·밸런타인을 "조심할 날"로
// 부르면 불운·이별·이동 위험처럼 읽힌다). 초안 브리프에는 그날이 공휴일이면 "그날을 나쁜 날로
// 쓰지 말 것" 한 줄이 붙고, 심사(draftJudge) user 프롬프트에도 날짜·공휴일 한 줄이 붙는다(심사의
// "공휴일을 나쁜 날로" 0점이 실제로 날짜를 보고 매겨지게). 정규 띠운세는 공휴일에 조심할 띠를
// 빼고(generateDrafts.zodiacSubject), 타로는 무거운 카드를 다시 뽑는다(tarotSubject).
// 그 모든 쓰임은 holidayNameEn(미국 공휴일 + 한국 설날)을 본다. 움직이는 공휴일(MLK·대통령의 날·
// 메모리얼·노동절·추수감사절·어머니·아버지의 날)과 부활절(그레고리력 computus)은 날짜 계산으로,
// 한국 설날은 엔진 음력 변환(lunarToSolar 음력 1/1)으로 — 2027 은 미국 음력 설(2/6) 다음 날 2/7.

import { lunarToSolar } from '@/lib/saju/lunarDate'

/** 고정 날짜 (MM-DD) */
const FIXED: Readonly<Record<string, string>> = {
  '01-01': "New Year's Day",
  '02-14': "Valentine's Day",
  '07-04': 'Independence Day',
  '10-31': 'Halloween',
  '12-24': 'Christmas Eve',
  '12-25': 'Christmas Day',
  '12-31': "New Year's Eve",
}

/**
 * 음력 설 (미국·중국 달력 날짜) — 해마다 다르다. series.ts 와 같은 표. 2028 도 미국(1/26)과 한국
 * 설날(1/27, koreanSeollal)이 하루 어긋난다 — 시리즈가 끝나도 정규 슬롯은 계속 돈다.
 */
export const LUNAR_NEW_YEAR_US: Readonly<Record<number, string>> = {
  2027: '2027-02-06',
  2028: '2028-01-26',
}

function nthWeekday(year: number, month: number, weekday: number, n: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1, 12)).getUTCDay()
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7
}

/** 그 달의 마지막 weekday (메모리얼 데이 = 5월 마지막 월요일). */
function lastWeekday(year: number, month: number, weekday: number): number {
  const lastDay = new Date(Date.UTC(year, month, 0, 12))
  return lastDay.getUTCDate() - ((lastDay.getUTCDay() - weekday + 7) % 7)
}

/** 부활절 (그레고리력, Anonymous Gregorian computus) — 'YYYY-MM-DD'. */
export function easterDate(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** date(YYYY-MM-DD) 가 미국 공휴일·기념일이면 영어 이름, 아니면 null. */
export function usHolidayName(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const [y, m, d] = date.split('-').map(Number)
  const fixed = FIXED[date.slice(5)]
  if (fixed) return fixed
  if (LUNAR_NEW_YEAR_US[y] === date) return 'Lunar New Year'
  if (m === 1 && d === nthWeekday(y, 1, 1, 3)) return 'Martin Luther King Jr. Day'
  if (m === 2 && d === nthWeekday(y, 2, 1, 3)) return "Presidents' Day"
  if (easterDate(y) === date) return 'Easter'
  if (m === 5 && d === nthWeekday(y, 5, 0, 2)) return "Mother's Day"
  if (m === 5 && d === lastWeekday(y, 5, 1)) return 'Memorial Day'
  if (m === 6 && d === nthWeekday(y, 6, 0, 3)) return "Father's Day"
  if (m === 9 && d === nthWeekday(y, 9, 1, 1)) return 'Labor Day'
  if (m === 11 && d === nthWeekday(y, 11, 4, 4)) return 'Thanksgiving'
  return null
}

/** 한국 설날 (엔진 한국 음력 1/1 → 양력) — 'YYYY-MM-DD', 변환 범위 밖이면 null. */
const seollalCache = new Map<number, string | null>()
export function koreanSeollal(year: number): string | null {
  const hit = seollalCache.get(year)
  if (hit !== undefined) return hit
  const r = lunarToSolar(year, 1, 1)
  const out = r.ok
    ? `${r.solar.year}-${String(r.solar.month).padStart(2, '0')}-${String(r.solar.day).padStart(2, '0')}`
    : null
  seollalCache.set(year, out)
  return out
}

/**
 * 쓰임 전부(조심할 날 제외·띠운세 조심할 띠·타로 다시 뽑기·브리프·심사 메모)가 보는 공휴일 이름 —
 * 미국 공휴일·기념일, 또는 한국 설날(미국 음력 설과 다른 날일 때). 아니면 null.
 */
export function holidayNameEn(date: string): string | null {
  const us = usHolidayName(date)
  if (us) return us
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  if (koreanSeollal(Number(date.slice(0, 4))) === date) return 'Seollal (Korean Lunar New Year)'
  return null
}

/**
 * 다음 7일 시리즈 소재의 디테일 한 줄 접두 — 글이 나가는 첫날이 공휴일이면 series.ts 가
 * "The week starts on a holiday: Thu Dec 24 is Christmas Eve" 를 넣고, 심사(draftJudge)의 "today"
 * 검사는 이 줄이 있을 때만 그 공휴일 인사 문장의 "today" 를 받아 준다.
 */
export const WEEK_HOLIDAY_START_PREFIX = 'The week starts on a holiday: '

/** 공휴일 이름 + 어디의 날인가 — "Christmas Day in the US" / "Seollal (Korean Lunar New Year) in Korea". */
function holidayWhereEn(date: string): string | null {
  const us = usHolidayName(date)
  if (us) return `${us} in the US`
  const kr = holidayNameEn(date)
  return kr ? `${kr} in Korea` : null
}

/**
 * 초안 브리프 한 줄 — 그날이 공휴일(holidayNameEn)이면 "나쁜 날로 쓰지 말 것", 아니면 null.
 * 공휴일이 아닌 날은 브리프 바이트가 그대로다.
 */
export function holidayBriefLineEn(date: string): string | null {
  const where = holidayWhereEn(date)
  if (!where) return null
  return `Date note: today is ${where}. Keep the post kind to the day: never call it a bad, careful or unlucky day, and never suggest a breakup, a closure or a risk on it.`
}

/**
 * 심사 user 프롬프트 한 줄 — 그날이 공휴일(holidayNameEn)이면 날짜·공휴일과 "나쁜 날로 쓴 글은
 * 0점", 아니면 null (공휴일이 아닌 날의 심사 프롬프트는 바이트가 그대로다).
 */
export function holidayJudgeLineEn(date: string): string | null {
  const where = holidayWhereEn(date)
  if (!where) return null
  return `Date note: these drafts go out on ${date}, ${where}. A platform text that calls the day bad, careful or unlucky for anyone, or suggests a breakup, a closure or a risk on it, is a holiday framed as a bad day: hard zero.`
}
