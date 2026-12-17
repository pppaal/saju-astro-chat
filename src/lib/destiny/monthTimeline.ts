/**
 * 월운 타임라인(A4) — 오늘부터 N일 안의 월주 창(節 순간의 tz 민용 날짜가 시작일)과 그 달의
 * 본명 관계. 운명상담사 ## MONTHS AHEAD(D8, 첫 줄 = 다음 월운 D5)와 궁합 Timing(C4·C7)이 같이
 * 쓴다. 창은 캘린더 셀과 같은 헬퍼(monthWindows — 같은 절입 목록, 같은 tz 날짜)에서 온다.
 * 순수 — 시계를 읽지 않는다(오늘은 호출자가 넘긴다).
 */
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import {
  detectLuckRelationsAll,
  type LuckRelation,
  type NatalStemBranchPillars,
} from '@/lib/saju/currentUnse'
import { addDaysYmd } from '@/lib/destiny/fullDate'

export interface MonthTimelineWindow {
  /** 節 순간의 tz 민용 날짜 — 이 월주의 첫날. */
  startDate: string
  /** 이 월주의 마지막 tz 민용 날짜(다음 節 전날). */
  endDate: string
  stem: string
  branch: string
  /** 오늘이 든 월. */
  isCurrent: boolean
  /** 오늘 다음 월(현재 월 다음 첫 창). */
  isNext: boolean
}

/**
 * 오늘이 든 월부터, 시작일이 [오늘, 오늘+days) 안인 월까지 — 시작일 순.
 * 첫 원소는 현재 월(isCurrent), 그 다음이 다음 월(isNext).
 */
export function monthTimelineWindows(
  today: string,
  timeZone: string,
  days = 365
): MonthTimelineWindow[] {
  const until = addDaysYmd(today, days)
  const ws = monthWindows({ start: today, end: until }, timeZone)
    .filter((w) => w.endDate >= today && w.startDate < until)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  let seenCurrent = false
  return ws.map((w, i) => {
    const isCurrent = w.startDate <= today && today <= w.endDate
    if (isCurrent) seenCurrent = true
    const prev = ws[i - 1]
    const isNext = !isCurrent && seenCurrent && !!prev && prev.startDate <= today
    return {
      startDate: w.startDate,
      endDate: w.endDate,
      stem: w.stem,
      branch: w.branch,
      isCurrent,
      isNext,
    }
  })
}

/** 그 월주 × 본명 관계(표 조회) — DAILY 행과 같은 detectLuckRelationsAll. */
export function monthRelations(
  natal: NatalStemBranchPillars,
  w: { stem: string; branch: string },
  opts: { includeHour: boolean; voidBranches: string[] }
): LuckRelation[] {
  return detectLuckRelationsAll(natal, w.stem, w.branch, {
    includeHour: opts.includeHour,
    voidBranches: opts.voidBranches,
  })
}
