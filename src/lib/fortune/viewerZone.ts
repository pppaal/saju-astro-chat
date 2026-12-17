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
