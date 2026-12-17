// 띠 운세의 '오늘'을 셀 존 — 보는 사람의 존. 순수 함수(요청 · 시계를 읽지 않는다).
//
//   dp_tz 쿠키(브라우저 Intl) → x-vercel-ip-timezone(IP 추정) → 기본 존.
//   기본 존: 영어 = America/New_York(미국 손님 기본), 한국어 = Asia/Seoul.
//
// 쿠키 · 헤더는 보는 사람이 바꿀 수 있는 값이라 달력과 같은 strictIanaZone 으로 거른다
// (정식 IANA 이름만, UTC · Etc/* 는 버림). 달력의 하루 기준(dayBasis.ts)과 같은 쿠키를 쓴다.

import { strictIanaZone } from '@/lib/datetime/dayBasis'

export const FORTUNE_DEFAULT_ZONE: Record<'ko' | 'en', string> = {
  en: 'America/New_York',
  ko: 'Asia/Seoul',
}

export interface FortuneZoneInput {
  cookieZone?: string | null
  headerZone?: string | null
}

export interface FortuneZone {
  timeZone: string
  source: 'cookie' | 'header' | 'default'
}

export function resolveFortuneZone(input: FortuneZoneInput, locale: 'ko' | 'en'): FortuneZone {
  const fromCookie = strictIanaZone(input.cookieZone)
  if (fromCookie) return { timeZone: fromCookie, source: 'cookie' }
  const fromHeader = strictIanaZone(input.headerZone)
  if (fromHeader) return { timeZone: fromHeader, source: 'header' }
  return { timeZone: FORTUNE_DEFAULT_ZONE[locale], source: 'default' }
}

/** 'America/New_York' → 'New York' — 화면의 "어느 시계 기준인지" 한 줄용. */
export function zoneCityLabel(timeZone: string): string {
  const last = timeZone.split('/').pop() ?? timeZone
  return last.replace(/_/g, ' ')
}

/** 그 존의 달력일 'YYYY-MM-DD' — 모르는 존이면 null. now 는 주입한다(시계를 직접 읽지 않는다). */
export function zoneDate(timeZone: string, now: Date): string | null {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now)
  } catch {
    return null
  }
}

// 'Europe/London' · 'America/Argentina/Buenos_Aires' 처럼 도시 이름이 있는 존만 — 'UTC' · 'Etc/GMT+5' 는
// 도시가 아니라 라벨로 쓰지 않는다(서버의 strictIanaZone 도 버린다).
const CITY_ZONE = /^[A-Za-z]+\/[A-Za-z0-9_+/-]+$/

/**
 * "Dates follow ___ time" 라벨의 존. 서버는 dp_tz 쿠키 → IP 존 → 기본 존으로 날짜를 세서, 첫 방문자는
 * IP 로 짐작한 도시(예: Chicago)가 붙는다. 화면이 보여 주는 날짜가 기기의 오늘과 같으면 그 날짜는 기기
 * 시간으로도 맞으니 기기 존의 도시로 부른다(런던 방문자 → 'London'). 날짜가 다르면 서버 존 그대로 —
 * 그때는 FortuneZoneSync 가 한 번 새로 받아 날짜와 라벨을 함께 바꾼다.
 */
export function labelZone(
  serverZone: string,
  serverDate: string,
  deviceZone: string | null,
  now: Date
): string {
  if (!deviceZone || deviceZone === serverZone) return serverZone
  if (!CITY_ZONE.test(deviceZone) || deviceZone.startsWith('Etc/')) return serverZone
  return zoneDate(deviceZone, now) === serverDate ? deviceZone : serverZone
}
