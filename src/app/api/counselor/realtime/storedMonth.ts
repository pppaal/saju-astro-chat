/**
 * 상담 답에 실을 달력의 한 달 — 달력 페이지가 이미 만들어 저장해 둔 것만 읽는다.
 *
 * 달을 새로 만드는 일은 무겁다. 답이 그 일을 기다리면 안 되므로, 저장된 행이 없으면 만들지도 쓰지도 않고
 * null 이다(그 턴에는 고른 날의 줄이 빠진다). 읽기도 짧은 한도 안에서만 기다린다.
 *
 * 사람과 존은 달력 페이지와 같은 값이어야 같은 행을 찾는다: 출생 입력은 정규화된 LifeMapPerson, 하루를 세는
 * 존은 페이지와 같은 해석(resolveDayZone)이다.
 */
import type { NextRequest } from 'next/server'
import { routeDayZoneInput } from '@/app/calendar/dayBasisRequest'
import { loadPlainMonth, validPlainYm } from '@/app/calendar/plainMonthServer'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { resolveDayZone } from '@/lib/datetime/dayBasis'
import { ymdInTz } from '@/lib/destiny/fullDate'
import type { LifeMapPerson } from '@/lib/destiny/lifeMap'

export const STORED_MONTH_LIMIT_MS = 400
const NOT_STORED = new Error('calendar month is not stored')

export async function storedCalendarMonth(
  req: NextRequest,
  person: LifeMapPerson,
  ym: string,
  locale: 'ko' | 'en',
  now: Date
): Promise<PlainMonth | null> {
  if (!calendarV2Enabled()) return null
  const dayZone = resolveDayZone({
    ...routeDayZoneInput(req),
    birthZone: person.timeZone,
  }).timeZone
  if (!validPlainYm(ym, ymdInTz(now, dayZone))) return null
  const read = loadPlainMonth({
    birth: { ...person },
    // 저장된 행이 없을 때만 불린다 — 여기서 멈추면 셀도 읽지 않고 아무것도 쓰지 않는다.
    natal: () => {
      throw NOT_STORED
    },
    ym,
    locale,
    timeUnknown: !!person.birthTimeUnknown,
    now,
    dayZone,
  }).catch((err: unknown) => {
    if (err === NOT_STORED) return null
    throw err
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), STORED_MONTH_LIMIT_MS)
  })
  // 한도가 먼저 차면 늦게 온 실패가 처리되지 않은 거절로 남지 않게.
  read.catch(() => {})
  try {
    return await Promise.race([read, limit])
  } finally {
    clearTimeout(timer)
  }
}
