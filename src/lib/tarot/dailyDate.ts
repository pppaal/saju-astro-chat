// 오늘의 타로 — "하루"는 보는 사람의 시계로 센다. 순수 함수(요청 · 시계를 읽지 않는다).
//
// 예전엔 한국 날짜로 세어 뉴욕에선 오전 10시에 카드가 바뀌었다.
//
//   존: 브라우저가 보낸 존(x-dp-tz) → dp_tz 쿠키 → IP 존 → 기본 존(띠 운세와 같은 기본값).
//
// 모두 보는 사람이 바꿀 수 있는 값이라 정식 IANA 이름만 받고(strictIanaZone), 나온 날짜는 UTC
// 날짜에서 하루 안쪽일 때만 쓴다. 존을 바꿔 보내도 한 사람은 하루에 한 장이다(openDate).

import { strictIanaZone } from '@/lib/datetime/dayBasis'
import { resolveFortuneZone, zoneDate } from '@/lib/fortune/viewerZone'

const DAY_MS = 24 * 60 * 60 * 1000

export interface DailyZoneInput {
  /** x-dp-tz 헤더(브라우저 Intl). 검사 전 날것. */
  browserZone?: string | null
  /** dp_tz 쿠키. 검사 전 날것. */
  cookieZone?: string | null
  /** x-vercel-ip-timezone 헤더(IP 추정). 검사 전 날것. */
  ipZone?: string | null
}

/** 이 사람의 하루를 셀 존. */
export function dailyZone(input: DailyZoneInput, locale: 'ko' | 'en'): string {
  return (
    strictIanaZone(input.browserZone) ??
    resolveFortuneZone({ cookieZone: input.cookieZone, headerZone: input.ipZone }, locale).timeZone
  )
}

/** 그 존의 오늘(YYYY-MM-DD). UTC 날짜에서 하루 넘게 벗어난 값은 버리고 UTC 날짜를 쓴다. */
export function dailyDate(zone: string, now: Date): string {
  const utc = now.toISOString().slice(0, 10)
  const local = zoneDate(zone, now)
  return local && Math.abs(Date.parse(local) - Date.parse(utc)) <= DAY_MS ? local : utc
}

/** 이 사람이 마지막으로 연 카드 — 그 카드의 날짜와, 그때 하루를 센 존. */
export interface LastDraw {
  date: string
  zone: string
}

/**
 * 지금 열 수 있는 카드의 날짜 — 하루 한 장. 마지막 카드를 연 곳과 지금 있는 곳 *둘 다* 자정이
 * 지나야 새 카드가 열린다. 그 전엔 마지막 카드 그대로라, 존만 바꿔서 내일 카드를 미리 열거나 날짜를
 * 거꾸로 돌릴 수 없다.
 */
export function openDate(zone: string, now: Date, last: LastDraw | null | undefined): string {
  const here = dailyDate(zone, now)
  if (!last?.date || !last.zone) return here
  return here > last.date && dailyDate(last.zone, now) > last.date ? here : last.date
}

/** 그 날짜가 지구 어디서나 끝날 때(UTC-12 의 자정)까지 남은 초 — 캐시 수명. 최소 60초. */
export function secondsUntilDateIsOver(date: string, now: Date): number {
  const over = Date.parse(date) + DAY_MS + 12 * 60 * 60 * 1000
  return Math.max(60, Math.round((over - now.getTime()) / 1000))
}
