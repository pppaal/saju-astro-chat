// GET /api/calendar/today: what the main screen says about the visitor's own day.
//
// The same way as /api/calendar/month (loadPlainMonth, so the month is worked out and kept once for both),
// cut down to one day: the date, its mark and the finished sentence. Nothing about the birth goes back.
//
// Asks for:
//   · the birth fields of /calendar (date, time, tu, lat, lng, tz, gender), checked the same way. Without
//     them the account counts.
//   · vtz: the visitor's time zone. A visitor who chose to count days where they were born (dp_basis) gets
//     that day, as on /calendar.
//
// Its own counter against abuse, so a day on the main screen never uses up the calendar's. Off together
// with the calendar (404).
import { NextResponse, type NextRequest } from 'next/server'
import { routeDayZoneInput } from '@/app/calendar/dayBasisRequest'
import { deferToAfter } from '@/app/calendar/deferWrite'
import {
  loadSessionBirth,
  parseBirthOverrideQuery,
  type BirthInput,
} from '@/app/calendar/loadTierData'
import { loadPlainMonth, natalLoader } from '@/app/calendar/plainMonthServer'
import { todayAnswer } from '@/components/calendar/fortune/todayAnswer'
import { detectServerLocale } from '@/i18n/server'
import {
  apiError,
  apiSuccess,
  createSimpleGuard,
  ErrorCodes,
  withApiMiddleware,
} from '@/lib/api/middleware'
import { lunarYearAnimal } from '@/lib/calendar-engine/plain/lunarYearAnimal'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { requestedDayZone, resolveDayZone } from '@/lib/datetime/dayBasis'
import { formatDateString, getNowInTimezone } from '@/lib/datetime/timezone'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const answer = withApiMiddleware(
  async (req: NextRequest) => {
    if (!calendarV2Enabled()) return apiError(ErrorCodes.NOT_FOUND, 'not_found')
    const sp = Object.fromEntries(req.nextUrl.searchParams.entries())
    const vtz = typeof sp.vtz === 'string' ? requestedDayZone(sp.vtz) : null
    if (sp.vtz !== undefined && !vtz) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_time_zone')
    }

    let birth: BirthInput
    let timeUnknown: boolean
    const parsed = parseBirthOverrideQuery(sp)
    if (parsed.kind === 'invalid') {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_birth_override')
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
      const account = await loadSessionBirth()
      if (account.kind === 'anonymous') return apiError(ErrorCodes.UNAUTHORIZED, 'login_required')
      if (account.kind === 'no-birth') {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'birth_profile_incomplete')
      }
      birth = account.birth
      timeUnknown = account.timeUnknown
    }

    const now = new Date()
    const viewer = routeDayZoneInput(req)
    const dayZone = resolveDayZone({
      ...viewer,
      cookieZone: vtz ?? viewer.cookieZone,
      birthZone: birth.timeZone,
    }).timeZone
    const t = getNowInTimezone(dayZone, now)
    const date = formatDateString(t.year, t.month, t.day)
    const locale = plainLocale(await detectServerLocale())
    const month = await loadPlainMonth({
      birth,
      natal: natalLoader(birth, now, deferToAfter),
      ym: date.slice(0, 7),
      locale,
      timeUnknown,
      now,
      deferWrite: deferToAfter,
      dayZone,
    })
    const today = todayAnswer(month, date, locale, lunarYearAnimal(birth.birthDate) ?? undefined)
    if (!today) return apiError(ErrorCodes.INTERNAL_ERROR, 'no_day')
    return apiSuccess({ today })
  },
  createSimpleGuard({ route: '/api/calendar/today', limit: 20, windowSeconds: 60 })
)

/** One person's day: no shared cache and no browser may keep it. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const res = await answer(req)
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}
