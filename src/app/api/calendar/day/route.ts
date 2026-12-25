// src/app/api/calendar/day/route.ts
//
// 운흐름 캘린더 — 선택한 날짜의 일(日) 티어 데이터.
//
// 월 그리드에서 오늘이 아닌 날을 골라 줌인하면 클라이언트(PreviewClient)가
// 이 라우트로 그 날짜의 day 객체를 받아 DayTier 를 갈아끼운다. 어셈블은
// 서버 렌더와 *동일한* assembleDayTier 경로 — 월 그리드 점수(밴드 색)와
// 일 티어 점수가 같은 layered.daily 척도라 두 화면이 어긋나지 않는다.
//
// 입력:
//   · day=YYYY-MM-DD (필수) — 빌드할 날짜. 오늘 기준 ±370일로 제한(무한 풀빌드
//     방지 — 캘린더 UI 는 그 달만 보여주므로 충분).
//   · 생일 override(date/time/lat/lng/tz/gender) — /calendar 페이지와 동일
//     규약·동일 zod 검사(parseBirthOverrideQuery: 공용 date/lat/lng/tz 스키마). 검사에
//     걸리면 422 — 범위 밖 입력(1850년 · lat=999)이 엔진 RangeError 500 으로 새지 않는다.
//     없으면 세션 사용자의 저장된 본명.
//   · vtz=IANA (선택) — 하루를 세는 존(date basis). strictIanaZone 을 통과하지 못하면 422. 없으면
//     태어난 곳(예전 그대로): 이 라우트의 화면(예전 5-tier, CALENDAR_V2 킬 스위치)은 서버 렌더도
//     태어난 곳으로 세므로, 쿠키로 시계를 바꾸면 그리드와 고른 날이 어긋난다. 그래서 쿠키는 읽지
//     않고 명시한 vtz 만 따른다(쉬운 달력의 /api/calendar/month 와 같은 검사 · 같은 셀 위치 규칙).

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createSimpleGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
} from '@/lib/api/middleware'
import { detectServerLocale } from '@/i18n/server'
import {
  getOrBuildNatalContext,
  getOrBuildMonthCells,
  getFocusDayCell,
} from '@/lib/calendar-engine/persistence'
import { assembleDayTier } from '@/app/calendar/assembleDayTier'
import { deferToAfter } from '@/app/calendar/deferWrite'
import {
  parseBirthOverrideQuery,
  loadSessionBirth,
  type BirthInput,
} from '@/app/calendar/loadTierData'
import { cellLocationFor } from '@/lib/calendar-engine/cellLocation'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { requestedDayZone } from '@/lib/datetime/dayBasis'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_RANGE_DAYS = 370

/** 'YYYY-MM-DD' 가 실제 달력 날짜이며 오늘 ±370일 안인지. */
function validDayIso(iso: string): boolean {
  if (!DAY_RE.test(iso)) return false
  const [y, m, d] = iso.split('-').map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d))
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== m - 1 || utc.getUTCDate() !== d) {
    return false // 2월 31일 같은 비실재 날짜
  }
  const diffDays = Math.abs(utc.getTime() - Date.now()) / 86_400_000
  return diffDays <= MAX_RANGE_DAYS
}

export const GET = withApiMiddleware(
  async (req: NextRequest) => {
    const sp = Object.fromEntries(req.nextUrl.searchParams.entries())

    const dayIso = typeof sp.day === 'string' ? sp.day : ''
    if (!validDayIso(dayIso)) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_day')
    }
    const vtz = typeof sp.vtz === 'string' ? requestedDayZone(sp.vtz) : null
    if (sp.vtz !== undefined && !vtz) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_time_zone')
    }

    // 생일 — override 쿼리(익명 '다른 사람 보기') 우선, 없으면 세션 본명.
    let birth: BirthInput
    const parsed = parseBirthOverrideQuery(sp)
    if (parsed.kind === 'invalid') {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_birth_override', parsed.issues)
    }
    if (parsed.kind === 'ok') {
      const override = parsed.override
      birth = {
        birthDate: override.birthDate,
        birthTime: override.birthTime,
        gender: override.gender,
        latitude: override.latitude,
        longitude: override.longitude,
        timeZone: override.timeZone,
        // 시간·출생지 미상 — 삼주 판정 + ASC·MC·하우스 신호 제외(같은 birthKey 로 월 캐시 공유).
        birthTimeUnknown: override.timeUnknown,
        birthCityUnknown: override.cityUnknown,
      }
    } else {
      const resolved = await loadSessionBirth()
      if (resolved.kind === 'anonymous') {
        return apiError(ErrorCodes.UNAUTHORIZED, 'login_required')
      }
      if (resolved.kind === 'no-birth') {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'birth_profile_incomplete')
      }
      birth = resolved.birth
    }

    const lang = await detectServerLocale()
    const [y, m] = dayIso.split('-').map(Number)

    // 본명 캐시 읽기와 월 셀 행 읽기를 한 번에(행 키는 출생 입력만 필요). 캐시 쓰기는 응답 뒤.
    // 이 라우트는 예전 화면(킬 스위치 CALENDAR_V2=off)만 부른다 — 그 화면이 켜졌을 때만 행을 남긴다.
    const io = { deferWrite: deferToAfter, store: !calendarV2Enabled() }
    // 하루를 세는 곳 — vtz 가 태어난 곳과 다를 때만(같으면 예전 키 · 출력 그대로).
    const cell = cellLocationFor(birth.timeZone, vtz)
    const monthOpts = cell
      ? { includeEvidence: false, cellLocation: cell }
      : { includeEvidence: false }
    const natalP = getOrBuildNatalContext(birth, io)
    // 그 달 cells(점수 모집단 — 월 그리드와 동일) + 그 하루 evidence 셀.
    // 대상일+7일이 월을 넘으면 다음 달 cells 도 — "다가오는 7일" 월말 절단 방지
    // (감사 #13). 캐시 히트라 정상 사용에선 추가 빌드 없음.
    const d = Number(dayIso.slice(8, 10))
    const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const needNextMonth = d + 7 > lastDayOfMonth
    const [nmY, nmM] = m === 12 ? [y + 1, 1] : [y, m + 1]
    const [natal, cells, focusDayCell, nextMonthCells] = await Promise.all([
      natalP,
      getOrBuildMonthCells(birth, natalP, y, m, monthOpts, io),
      natalP.then((n) => getFocusDayCell(n, dayIso, cell)),
      needNextMonth
        ? getOrBuildMonthCells(birth, natalP, nmY, nmM, monthOpts, io)
        : Promise.resolve(undefined),
    ])

    const day = await assembleDayTier({
      natal,
      cells,
      lang,
      targetDayIso: dayIso,
      focusDayCell,
      nextMonthCells,
      ...(cell ? { cell } : {}),
    })

    return apiSuccess({ day })
  },
  // 서버 렌더의 override 한도(IP 당 20/분)와 동일 결. 날짜 탐색은 클라이언트
  // 캐시(같은 날짜 재요청 없음)가 있어 정상 사용은 분당 수 회.
  createSimpleGuard({ route: '/api/calendar/day', limit: 20, windowSeconds: 60 })
)
