/**
 * 요청 → 하루 기준(date basis)의 날것 값. 검사 · 해석은 순수 함수 resolveDayZone(dayBasis.ts)이 한다.
 *
 *  - dp_tz 쿠키: 브라우저가 Intl 로 읽어 쓴 기기 타임존
 *  - dp_basis 쿠키: 보는 사람이 고른 시계('birth' 만 의미가 있다)
 *  - x-vercel-ip-timezone: Vercel 이 IP 로 추정한 존(쿠키가 없는 첫 방문)
 *
 * 값은 모두 보는 사람이 바꿀 수 있다 — 여기서는 읽기만 하고, 캐시 키 · 엔진에는 strictIanaZone 을
 * 통과한 정식 이름만 들어간다.
 */
import { cookies, headers } from 'next/headers'
import type { NextRequest } from 'next/server'
import {
  DAY_BASIS_COOKIE,
  VIEWER_TZ_COOKIE,
  type DayZoneInput,
} from '@/lib/datetime/dayBasis'

export const IP_TIMEZONE_HEADER = 'x-vercel-ip-timezone'

export type RequestDayZoneInput = Omit<DayZoneInput, 'birthZone'>

/** 서버 컴포넌트(페이지)용 — next/headers. */
export async function pageDayZoneInput(): Promise<RequestDayZoneInput> {
  const [c, h] = await Promise.all([cookies(), headers()])
  return {
    cookieZone: c.get(VIEWER_TZ_COOKIE)?.value ?? null,
    headerZone: h.get(IP_TIMEZONE_HEADER),
    basisCookie: c.get(DAY_BASIS_COOKIE)?.value ?? null,
  }
}

/** 라우트 핸들러용 — NextRequest 의 쿠키 · 헤더. */
export function routeDayZoneInput(req: NextRequest): RequestDayZoneInput {
  return {
    cookieZone: req.cookies.get(VIEWER_TZ_COOKIE)?.value ?? null,
    headerZone: req.headers.get(IP_TIMEZONE_HEADER),
    basisCookie: req.cookies.get(DAY_BASIS_COOKIE)?.value ?? null,
  }
}
