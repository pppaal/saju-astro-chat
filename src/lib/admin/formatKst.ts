/**
 * 어드민 화면의 날짜·시각 표기 — 항상 한국시간(KST, UTC+9).
 *
 * `toLocaleString('ko-KR')` 만 쓰면 보는 사람의 브라우저 시간대로 찍힌다. 서버 집계
 * (오늘·최근 N일·일별 버킷)는 전부 KST 라, 해외에 있는 운영자에겐 KST 00:30 가입이
 * 전날로 보였다. 화면에 찍는 날짜는 이 함수를 거친다.
 *
 * Intl/ICU 를 쓰지 않고 직접 조립한다. `toLocaleString('ko-KR', { timeZone })` 의
 * 결과는 런타임의 ICU 데이터에 따라 달라서, 같은 시각이 어떤 Node·브라우저에선
 * '오전 12:30:00', 다른 곳에선 'AM 12:30:00' 으로 찍혔다(CI 러너에서 실제로 갈림).
 * 한국은 1988년 이후 서머타임이 없어 KST 는 고정 +9시간이고, 집계 경계
 * (`businessDay.ts`)도 같은 오프셋을 쓴다.
 */

import { KST_OFFSET_MS } from '@/lib/admin/businessDay'

type DateInput = string | number | Date

/** 날짜로 읽을 수 없는 값의 표기. */
const INVALID = '—'

/** 입력을 KST 벽시계 시각으로 옮긴 Date(UTC getter 로 읽는다). 못 읽으면 null. */
function toKstWallClock(value: DateInput): Date | null {
  const t = new Date(value).getTime()
  return Number.isNaN(t) ? null : new Date(t + KST_OFFSET_MS)
}

function datePart(kst: Date): string {
  return `${kst.getUTCFullYear()}. ${kst.getUTCMonth() + 1}. ${kst.getUTCDate()}.`
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** 'YYYY. M. D. 오전 h:mm:ss' (KST, 12시간제 — 자정은 '오전 12', 정오는 '오후 12'). */
export function formatKstDateTime(value: DateInput): string {
  const kst = toKstWallClock(value)
  if (!kst) return INVALID
  const h = kst.getUTCHours()
  const period = h < 12 ? '오전' : '오후'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${datePart(kst)} ${period} ${h12}:${pad2(kst.getUTCMinutes())}:${pad2(kst.getUTCSeconds())}`
}

/** 'YYYY. M. D.' (KST). */
export function formatKstDate(value: DateInput): string {
  const kst = toKstWallClock(value)
  return kst ? datePart(kst) : INVALID
}

/** 'M월 D일' (KST) — 문장 속 가까운 날짜. */
export function formatKstMonthDay(value: DateInput): string {
  const kst = toKstWallClock(value)
  return kst ? `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일` : INVALID
}

/** 'M월 D일 HH:mm' (KST) — 문장 속 가까운 시각. */
export function formatKstMonthDayTime(value: DateInput): string {
  const kst = toKstWallClock(value)
  if (!kst) return INVALID
  return `${formatKstMonthDay(value)} ${pad2(kst.getUTCHours())}:${pad2(kst.getUTCMinutes())}`
}
