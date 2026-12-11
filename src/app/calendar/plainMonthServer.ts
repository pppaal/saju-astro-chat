/* ============================================================
   쉬운 달력(CALENDAR_V2) 서버 glue — 엔진 월 티어 → PlainMonth.
   ───────────────────────────────────────────────────────────
   판단은 전부 엔진(assembleTiers · day cross v2)이 한다. 여기선
   (1) 그 달의 정확한 달 위상 경계를 출생지 존으로 구하고(Swiss Ephemeris),
   (2) 순수 빌더 buildPlainMonth 에 넘긴다.

   페이지(/calendar · /calendar/preview)는 이미 어셈블한 그 달을 넘기고,
   /api/calendar/month(다른 달 이동)는 loadPlainMonth 로 그 달을 처음부터 만든다.
   `now` 주입점 — 기본 new Date(). 시계는 한 번만 읽는다.
   ============================================================ */

import { assembleTiers } from './assembleTiers'
import { getOrBuildMonthCells } from '@/lib/calendar-engine/persistence'
import { phaseBoundaries } from '@/lib/calendar-engine/lunations'
import { buildPlainMonth } from '@/lib/calendar-engine/plain/buildPlainMonth'
import { addMonths } from '@/lib/calendar-engine/plain/plainWords'
import { zoneCity } from '@/lib/calendar-engine/plain/dayCrossWords'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import type { CalendarCell } from '@/lib/calendar-engine/types'
import type { DestinyMonth } from '@/types/calendar'
import type { PlainCalendarModel, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import type { BirthInput } from './loadTierData'

/** 달력이 이동할 수 있는 범위 — 오늘이 든 달 ±12달. */
export const PLAIN_MONTH_RANGE = 12

/** 그 달의 삭 · 망(정확한 순간) — 존 차이를 덮게 앞뒤 2일 여유. */
function lunationsFor(ym: string, timeZone: string) {
  const [y, m] = ym.split('-').map(Number)
  return phaseBoundaries(
    Date.UTC(y, m - 1, 1) - 2 * 86_400_000,
    Date.UTC(y, m, 1) + 2 * 86_400_000,
    timeZone
  )
}

/** 이미 어셈블한 월 티어(+ 그 달 셀) → PlainMonth. */
export function plainMonthFromAssembled(args: {
  locale: AppLocale
  month: DestinyMonth
  cells: readonly CalendarCell[]
  dayMasterStem: string
  timeZone: string
  timeUnknown: boolean
}): PlainMonth {
  return buildPlainMonth({
    locale: args.locale,
    month: args.month,
    cells: args.cells,
    dayMasterStem: args.dayMasterStem,
    timeZone: args.timeZone,
    timeUnknown: args.timeUnknown,
    lunations: lunationsFor(args.month.ym, args.timeZone),
  })
}

/** 다른 달 — 그 달 셀(DB 캐시 우선) + 월 티어 어셈블 + PlainMonth. */
export async function loadPlainMonth(args: {
  birth: BirthInput
  natal: NatalContext
  ym: string
  locale: AppLocale
  todayIso: string
  timeUnknown: boolean
  now?: Date
}): Promise<PlainMonth> {
  const now = args.now ?? new Date()
  const [y, m] = args.ym.split('-').map(Number)
  const cells = await getOrBuildMonthCells(args.birth, args.natal, y, m, { includeEvidence: false })
  // 펼침 기준일 — 오늘이 든 달이면 오늘, 아니면 1일(월 판정 · 표시 하나도 바뀌지 않는다:
  // 셀 톤 · 마크 · cross 는 날짜마다 정해지고, 여기서 쓰는 bestDay 는 펼침일과 무관하다).
  const day = args.todayIso.startsWith(args.ym) ? Number(args.todayIso.slice(8, 10)) : 1
  const assembled = await assembleTiers({
    natal: args.natal,
    cells,
    lang: args.locale,
    birthYear: Number(args.birth.birthDate.slice(0, 4)),
    targetYear: y,
    targetMonth: m,
    targetDay: day,
    targetDayIso: `${args.ym}-${String(day).padStart(2, '0')}`,
    sex: args.birth.gender === 'female' ? '여' : '남',
    birthDisplay: '',
    whoBirthLine: '',
    place: '',
    focusDayCell: null,
    now,
    scope: 'month',
  })
  return plainMonthFromAssembled({
    locale: args.locale,
    month: assembled.month,
    cells,
    dayMasterStem: assembled.user.ilgan.hanja,
    timeZone: args.birth.timeZone,
    timeUnknown: args.timeUnknown,
  })
}

/** 화면 모델 — 첫 달 하나와 이동 범위. */
export function plainCalendarModel(args: {
  locale: AppLocale
  todayIso: string
  timeZone: string
  timeUnknown: boolean
  sample: boolean
  who: string
  months: PlainMonth[]
}): PlainCalendarModel {
  const todayYm = args.todayIso.slice(0, 7)
  return {
    locale: args.locale,
    todayIso: args.todayIso,
    zone: zoneCity(args.timeZone, args.locale),
    timeUnknown: args.timeUnknown,
    sample: args.sample,
    who: args.who,
    months: args.months,
    minYm: addMonths(todayYm, -PLAIN_MONTH_RANGE),
    maxYm: addMonths(todayYm, PLAIN_MONTH_RANGE),
  }
}

/** 'YYYY-MM' 이 오늘이 든 달 ±12달 안의 실제 달인가. */
export function validPlainYm(ym: string, todayIso: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return false
  const todayYm = todayIso.slice(0, 7)
  return ym >= addMonths(todayYm, -PLAIN_MONTH_RANGE) && ym <= addMonths(todayYm, PLAIN_MONTH_RANGE)
}
