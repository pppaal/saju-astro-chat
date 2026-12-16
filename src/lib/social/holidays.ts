// src/lib/social/holidays.ts
//
// 미국 공휴일·기념일 (소셜 하루 = America/New_York 날짜, 순수 — 시계 없음).
//
// 쓰임: 시리즈 "다음 7일"의 조심할 날은 공휴일을 고르지 않는다(크리스마스·밸런타인을 "조심할 날"로
// 부르면 불운·이별·이동 위험처럼 읽힌다). 초안 브리프에는 그날이 공휴일이면 "그날을 나쁜 날로
// 쓰지 말 것" 한 줄이 붙고, 심사(draftJudge) user 프롬프트에도 날짜·공휴일 한 줄이 붙는다(심사의
// "공휴일을 나쁜 날로" 0점이 실제로 날짜를 보고 매겨지게). 정규 띠운세는 공휴일에 조심할 띠를
// 빼고(generateDrafts.zodiacSubject), 타로는 무거운 카드를 다시 뽑는다(tarotSubject).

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

/** 음력 설 (미국·중국 달력 날짜) — 해마다 다르다. series.ts 와 같은 표. */
export const LUNAR_NEW_YEAR_US: Readonly<Record<number, string>> = {
  2027: '2027-02-06',
}

function nthWeekday(year: number, month: number, weekday: number, n: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1, 12)).getUTCDay()
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7
}

/** date(YYYY-MM-DD) 가 미국 공휴일·기념일이면 영어 이름, 아니면 null. */
export function usHolidayName(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const [y, m, d] = date.split('-').map(Number)
  const fixed = FIXED[date.slice(5)]
  if (fixed) return fixed
  if (LUNAR_NEW_YEAR_US[y] === date) return 'Lunar New Year'
  if (m === 11 && d === nthWeekday(y, 11, 4, 4)) return 'Thanksgiving'
  if (m === 5 && d === nthWeekday(y, 5, 0, 2)) return "Mother's Day"
  if (m === 6 && d === nthWeekday(y, 6, 0, 3)) return "Father's Day"
  return null
}

/**
 * 초안 브리프 한 줄 — 그날이 미국 공휴일이면 "나쁜 날로 쓰지 말 것", 아니면 null.
 * 공휴일이 아닌 날은 브리프 바이트가 그대로다.
 */
export function holidayBriefLineEn(date: string): string | null {
  const name = usHolidayName(date)
  if (!name) return null
  return `Date note: today is ${name} in the US. Keep the post kind to the day: never call it a bad, careful or unlucky day, and never suggest a breakup, a closure or a risk on it.`
}

/**
 * 심사 user 프롬프트 한 줄 — 그날이 미국 공휴일이면 날짜·공휴일과 "나쁜 날로 쓴 글은 0점",
 * 아니면 null (공휴일이 아닌 날의 심사 프롬프트는 바이트가 그대로다).
 */
export function holidayJudgeLineEn(date: string): string | null {
  const name = usHolidayName(date)
  if (!name) return null
  return `Date note: these drafts go out on ${date}, ${name} in the US. A platform text that calls the day bad, careful or unlucky for anyone, or suggests a breakup, a closure or a risk on it, is a holiday framed as a bad day: hard zero.`
}
