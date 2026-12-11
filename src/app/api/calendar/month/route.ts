// src/app/api/calendar/month/route.ts
//
// 쉬운 달력(CALENDAR_V2) — 다른 달로 이동할 때 그 달의 PlainMonth.
//
// 서버 렌더와 같은 경로(loadPlainMonth: 쉬운 달력 캐시 행 우선 → 그 달 셀 → 월 티어 →
// buildPlainMonth)라 첫 화면의 달과 이동한 달의 글 · 표시가 같은 규칙에서 나온다. 캐시 행이
// 있으면 본명 · 월 셀도 읽지 않는다. 캐시 쓰기는 응답 뒤(after()).
//
// GET 이라 CSRF 검사 대상이 아니다(withApiMiddleware 는 상태를 바꾸는 메서드만 검사한다) —
// 이 라우트는 아무것도 바꾸지 않고, 계정 데이터는 세션 쿠키로만 읽는다.
//
// 입력:
//   · ym=YYYY-MM (필수) — 출생지 존 기준 오늘이 든 달 ±12달만(캐시 행 증식 · 무한 풀빌드 방지).
//   · 생일 override(date/time/lat/lng/tz/gender) — /calendar 페이지 · /api/calendar/day 와 같은
//     규약 · 같은 zod 검사(parseBirthOverrideQuery). 검사에 걸리면 422. 없으면 세션 본명.
// 응답에 출생 정보는 담지 않는다(달력 문장 · 날짜만).
//
// CALENDAR_V2 가 꺼져 있으면(기본) 404 — 아무도 볼 수 없는 화면을 위해 공개 계산 · 캐시 쓰기
// 엔드포인트를 열어 두지 않는다(review F4).

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createSimpleGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
} from '@/lib/api/middleware'
import { detectServerLocale } from '@/i18n/server'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'
import {
  parseBirthOverrideQuery,
  loadSessionBirth,
  type BirthInput,
} from '@/app/calendar/loadTierData'
import { loadPlainMonth, natalLoader, validPlainYm } from '@/app/calendar/plainMonthServer'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { deferToAfter } from '@/app/calendar/deferWrite'
import { calendarV2Enabled } from '@/lib/config/calendarV2'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const GET = withApiMiddleware(
  async (req: NextRequest) => {
    if (!calendarV2Enabled()) return apiError(ErrorCodes.NOT_FOUND, 'not_found')
    const sp = Object.fromEntries(req.nextUrl.searchParams.entries())
    const ym = typeof sp.ym === 'string' ? sp.ym : ''
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_month')
    }

    let birth: BirthInput
    let timeUnknown: boolean
    const parsed = parseBirthOverrideQuery(sp)
    if (parsed.kind === 'invalid') {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_birth_override', parsed.issues)
    }
    if (parsed.kind === 'ok') {
      const o = parsed.override
      birth = {
        birthDate: o.birthDate,
        birthTime: o.birthTime,
        gender: o.gender,
        latitude: o.latitude,
        longitude: o.longitude,
        timeZone: o.timeZone,
        birthTimeUnknown: o.timeUnknown,
        birthCityUnknown: o.cityUnknown,
      }
      timeUnknown = o.timeUnknown
    } else {
      const resolved = await loadSessionBirth()
      if (resolved.kind === 'anonymous') {
        return apiError(ErrorCodes.UNAUTHORIZED, 'login_required')
      }
      if (resolved.kind === 'no-birth') {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'birth_profile_incomplete')
      }
      birth = resolved.birth
      timeUnknown = resolved.timeUnknown
    }

    // 오늘 — 출생지 존(페이지와 같은 기준). 범위는 그 달 ±12달.
    const now = new Date()
    const t = getNowInTimezone(birth.timeZone, now)
    const todayIso = formatDateString(t.year, t.month, t.day)
    if (!validPlainYm(ym, todayIso)) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'month_out_of_range')
    }

    const locale = plainLocale(await detectServerLocale())
    const month = await loadPlainMonth({
      birth,
      natal: natalLoader(birth, now, deferToAfter),
      ym,
      locale,
      timeUnknown,
      now,
      deferWrite: deferToAfter,
    })
    return apiSuccess({ month })
  },
  // 페이지 override 한도(IP 당 20/분) · /api/calendar/day 와 같은 결. 클라이언트는 받은 달을
  // 기억해 같은 달을 다시 묻지 않는다.
  createSimpleGuard({ route: '/api/calendar/month', limit: 20, windowSeconds: 60 })
)
