/**
 * 어드민 화면의 날짜·시각 표기 — 항상 한국시간(BUSINESS_TIME_ZONE).
 *
 * `toLocaleString('ko-KR')` 만 쓰면 보는 사람의 브라우저 시간대로 찍힌다. 서버 집계
 * (오늘·최근 N일·일별 버킷)는 전부 KST 라, 해외에 있는 운영자에겐 KST 00:30 가입이
 * 전날로 보였다. 화면에 찍는 날짜는 이 함수를 거친다.
 */

import { BUSINESS_TIME_ZONE } from '@/lib/admin/businessDay'

type DateInput = string | number | Date

/** 'YYYY. M. D. 오전 h:mm:ss' (KST). */
export function formatKstDateTime(value: DateInput): string {
  return new Date(value).toLocaleString('ko-KR', { timeZone: BUSINESS_TIME_ZONE })
}

/** 'YYYY. M. D.' (KST). */
export function formatKstDate(value: DateInput): string {
  return new Date(value).toLocaleDateString('ko-KR', { timeZone: BUSINESS_TIME_ZONE })
}
