/* ============================================================
   캘린더 셀 위치 — "하루를 어디 시계로 세나" (date basis, 오너 옵션 D)
   ───────────────────────────────────────────────────────────
   본명(사주 기둥 · 점성 차트 · 회귀 · 진행 · 프로펙션 · ZR · 대운 생일)은 언제나 출생지 ·
   출생 순간이다. 하루 운(일진 · 트랜짓 · 시진 · 달 위상 · 정확한 접촉의 날짜와 시각)은 지금
   있는 곳의 시계로 센다. 그 "하루를 세는 곳"이 셀 위치다.

   - buildCalendar(natal, range, { cellLocation }) 로 넘긴다. 없으면 출생지(예전 그대로) —
     출생 존에서 보는 사람의 출력은 바이트 단위로 같다(캐시 키도 같다).
   - 추출기는 ctx.cell 을 cellLocationOf / cellTimeZoneOf 로만 읽는다. ctx.cell 이 없으면
     각 추출기가 예전에 읽던 값(natal.astro.location · calendarTimeZone(natal))을 그대로 쓴다.
   - 순수 입력이다(now 처럼). 같은 입력 → 같은 출력.
   ============================================================ */

import type { NatalContext } from './context/types'
import { calendarTimeZone } from './periodPillars'
import { normalizeTimeZone } from '@/lib/datetime/timezone'
import { zoneReferencePoint } from '@/lib/saju/timezone'
import { CALCULATION_STANDARDS } from '@/lib/config/calculationStandards'
import { sameZone, strictIanaZone } from '@/lib/datetime/dayBasis'

/** 하루를 세는 곳 — IANA 존 + 그 존의 좌표(시진의 평균태양시 · 행성시 · 트랜짓 차트). */
export interface CellLocation {
  timeZone: string
  latitude: number
  longitude: number
}

/** 출생지 셀 위치 — 옵션이 없을 때의 기본(예전 동작). */
export function birthCellLocation(natal: Pick<NatalContext, 'astro'>): CellLocation {
  return natal.astro.location
}

/**
 * 존만 아는 보는 사람(기기 존 · IP 존)의 셀 위치 — 좌표는 그 존의 대표 도시(tzdata zone1970.tab).
 * 넓은 존에서는 시진 경계가 최대 ~40분 어긋날 수 있다(시트는 '대략' 시각만 말한다).
 */
export function zoneCellLocation(timeZone: string): CellLocation {
  const p = zoneReferencePoint(timeZone)
  return { timeZone, latitude: p.latitude, longitude: p.longitude }
}

/** 추출기용 — 셀 위치(옵션이 없으면 출생지 natal.astro.location). */
export function cellLocationOf(ctx: { natal: NatalContext; cell?: CellLocation }): CellLocation {
  return ctx.cell ?? ctx.natal.astro.location
}

/** 추출기용 — 셀 존(사주 기둥 창 · 기간 창). 옵션이 없으면 calendarTimeZone(natal)(예전 그대로). */
export function cellTimeZoneOf(ctx: { natal: NatalContext; cell?: CellLocation }): string {
  return ctx.cell
    ? normalizeTimeZone(ctx.cell.timeZone, CALCULATION_STANDARDS.saju.baseTimezone)
    : calendarTimeZone(ctx.natal)
}

/** 캐시 키 조각 — 셀 위치를 4자리(≈11 m)로 라운딩. 옵션이 없으면 키에 넣지 않는다. */
export function cellLocationKey(cell: CellLocation): string {
  return `${cell.timeZone}|${cell.latitude.toFixed(4)}|${cell.longitude.toFixed(4)}`
}

/**
 * 하루를 세는 존(보는 사람 쪽, 날것이어도 된다) → 엔진 셀 위치. 태어난 곳과 같거나(링크 포함)
 * strictIanaZone 검사에 걸리면 undefined — 엔진은 예전처럼 출생지를 읽는다(출력 · 캐시 키 바이트 동일).
 */
export function cellLocationFor(
  birthZone: string,
  dayZone: string | null | undefined
): CellLocation | undefined {
  if (!dayZone) return undefined
  const zone = strictIanaZone(dayZone)
  if (!zone || sameZone(zone, birthZone)) return undefined
  return zoneCellLocation(zone)
}
