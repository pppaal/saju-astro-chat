/**
 * 상담사 컨텍스트의 날짜 규칙 — 한 곳(A1).
 *
 *  - 모든 날짜는 'YYYY-MM-DD' 전체(연도 없는 'MM-DD' 는 모델이 해를 잘못 읽는다).
 *  - 기간은 포함 끝(~2027-08-31)을 쓰지 않는다: 'from <시작>' 과 'next X from <다음 시작>'.
 *  - 순간(절입·ZR 경계·솔라 리턴·정확·정지·일식·오브 이탈)은 그 줄의 시계(tz)의 민용 날짜.
 *  - 생일 경계(대운·프로펙션)는 순간이 아니라 민용 생일(평년의 2/29 생은 3/1 — currentManAge 와 같다).
 *
 * 순수 — 시계를 읽지 않는다.
 */
import { getDateComponentsInTimezone } from '@/lib/datetime'
import { resolveBirthInstant } from '@/lib/datetime/resolveBirthInstant'

type Locale = 'ko' | 'en'

const DAY_MS = 86_400_000
const pad2 = (n: number) => String(n).padStart(2, '0')

/** 순간의 timeZone 민용 날짜 'YYYY-MM-DD'. */
export function ymdInTz(instant: Date | number | string, timeZone: string): string {
  const at = instant instanceof Date ? instant : new Date(instant)
  const p = getDateComponentsInTimezone(at, timeZone)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`
}

/** 'YYYY-MM-DD' + n일 (UTC 산술 — 존 무관). */
export function addDaysYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10)
}

const WEEKDAY: Record<Locale, readonly string[]> = {
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
}

/** 그 날짜의 요일 — 'Fri' / '금' (UTC 산술 — 존 무관). */
export function weekdayOf(ymd: string, locale: Locale): string {
  return WEEKDAY[locale][new Date(`${ymd}T00:00:00.000Z`).getUTCDay()]
}

const WEEKDAY_WORD: Record<Locale, readonly string[]> = {
  ko: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
}
const MONTH_WORD =
  'January February March April May June July August September October November December'.split(' ')

/** 답에 그대로 옮길 날짜 — '12월 29일 화요일' / 'Tuesday, December 29'. 해는 withYear 일 때만. */
export function dayInWords(ymd: string, locale: Locale, withYear = false): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const day = WEEKDAY_WORD[locale][new Date(`${ymd}T00:00:00.000Z`).getUTCDay()]
  return locale === 'ko'
    ? `${withYear ? `${y}년 ` : ''}${m}월 ${d}일 ${day}`
    : `${day}, ${MONTH_WORD[m - 1]} ${d}${withYear ? `, ${y}` : ''}`
}

/** 그 민용 날짜가 timeZone 에서 시작하는 순간(UTC ms) — 창 '[오늘 0시, n일 뒤 0시)' 용. */
export function dayStartUtcMs(ymd: string, timeZone: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return resolveBirthInstant(
    { year: y, month: m, day: d, hour: 0, minute: 0 },
    timeZone
  ).utc.getTime()
}

/** ' from 2026-12-07' / ' 2026-12-07부터'. */
export function fromTag(ymd: string, locale: Locale): string {
  return locale === 'ko' ? ` ${ymd}부터` : ` from ${ymd}`
}

/** ' · next 癸巳 from 2031-12-31' / ' · 다음 癸巳 2031-12-31부터'. */
export function nextTag(label: string, ymd: string, locale: Locale): string {
  return locale === 'ko' ? ` · 다음 ${label} ${ymd}부터` : ` · next ${label} from ${ymd}`
}

/** 그 해의 민용 생일 — 평년의 2/29 생은 3/1(만 나이가 오르는 날, currentManAge 와 같은 규칙). */
export function civilBirthdayIn(year: number, birthMonth: number, birthDay: number): string {
  return new Date(Date.UTC(year, birthMonth - 1, birthDay)).toISOString().slice(0, 10)
}

/**
 * 오늘 기준 마지막 생일(≤ 오늘)과 다음 생일(> 오늘) — 출생 tz 민용 날짜. 프로펙션·나이가 바뀌는 날.
 * birthDate 'YYYY-MM-DD', todayYmd 'YYYY-MM-DD'(같은 tz 의 날짜).
 */
export function lastAndNextCivilBirthday(
  birthDate: string,
  todayYmd: string
): { last: string; next: string } {
  const [, bm, bd] = birthDate.split('-').map(Number)
  const ty = Number(todayYmd.slice(0, 4))
  const thisYear = civilBirthdayIn(ty, bm, bd)
  return thisYear <= todayYmd
    ? { last: thisYear, next: civilBirthdayIn(ty + 1, bm, bd) }
    : { last: civilBirthdayIn(ty - 1, bm, bd), next: thisYear }
}
