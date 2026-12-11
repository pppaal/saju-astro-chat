/**
 * 셀 → DayCross 연결부. 월 셀(dayFacts 가 실린 일 단위 빌드)과 그날 판정(톤·점수)을 받아
 * plain/dayCross.ts 규칙을 부른다. 상위 기여 신호는 점수와 같은 모집단(LayeredScores.rates)으로
 * 고른다 — 월 그리드 점수와 같은 목록을 본다.
 */
import type { NatalContext } from '../context/types'
import type { CalendarCell } from '../types'
import { topDayContributors } from '../derivers/layeredScore'
import type { BaseRateTable } from '../derivers/surprise'
import { buildDayCross, type DayCross, type DayCrossNatal, type DayTone } from './dayCross'

/** 본명에서 DayCross 가 쓰는 것만. */
export function dayCrossNatalOf(natal: NatalContext): DayCrossNatal {
  const timeUnknown = natal.saju.timeUnknown === true || !natal.saju.pillars.time
  const y = natal.saju.yongsin
  return {
    dayMasterStem: natal.saju.dayMaster.name,
    dayMasterElement: natal.saju.dayMaster.element,
    yongsin: {
      primary: y.primary,
      ...(y.secondary ? { secondary: y.secondary } : {}),
      avoid: y.avoid ?? [],
    },
    housesKnown: !timeUnknown && natal.astro.placeUnreliable !== true,
    natalBranches: [natal.saju.pillars.year, natal.saju.pillars.month, natal.saju.pillars.day]
      .concat(natal.saju.pillars.time ? [natal.saju.pillars.time] : [])
      .map((x) => x.earthlyBranch.name),
  }
}

/** 그날 DayCross — 셀에 dayFacts 가 없으면(옛 캐시·시 단위 빌드) null. */
export function dayCrossOfCell(
  cell: CalendarCell,
  natal: DayCrossNatal,
  rates: BaseRateTable,
  tone: DayTone,
  score: number
): DayCross | null {
  if (!cell.dayFacts) return null
  return buildDayCross({
    facts: cell.dayFacts,
    natal,
    tone,
    score,
    drivers: topDayContributors(cell.signals, rates, 8),
  })
}
