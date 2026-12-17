// /fortune · /fortune/[animal] 공용 — 이 요청의 '오늘'(보는 사람의 존)을 한 번만 정한다.
//
// 시계는 여기서 한 번만 읽고(now) 엔진에는 날짜를 넘긴다(결정론 컨벤션: 계산 깊은 곳에서 시계를
// 읽지 않는다). generateMetadata 와 페이지가 같은 요청 안에서 같은 값을 쓰도록 React cache 로 묶는다 —
// 제목 · og:title 의 날짜와 본문 날짜가 갈라지지 않게.

import { cache } from 'react'
import { getServerLocale } from '@/components/seo/SEO'
import { pageDayZoneInput } from '@/app/calendar/dayBasisRequest'
import { resolveFortuneZone, type FortuneZone } from '@/lib/fortune/viewerZone'
import { zonedDateParts } from '@/lib/fortune/zodiacDaily'

export interface FortuneToday {
  now: Date
  locale: 'ko' | 'en'
  zone: FortuneZone
  ymd: { y: number; m: number; d: number }
}

export const fortuneToday = cache(async (): Promise<FortuneToday> => {
  const now = new Date()
  const locale = (await getServerLocale()) === 'ko' ? 'ko' : 'en'
  const { cookieZone, headerZone } = await pageDayZoneInput()
  const zone = resolveFortuneZone({ cookieZone, headerZone }, locale)
  return { now, locale, zone, ymd: zonedDateParts(now, zone.timeZone) }
})
