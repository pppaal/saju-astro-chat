/**
 * 셀 → DayCross 연결부. 월 셀(dayFacts 가 실린 일 단위 빌드)과 그날 판정(톤·점수)을 받아
 * plain/dayCross.ts 규칙을 부른다. 상위 기여 신호는 점수와 같은 모집단(LayeredScores.rates)으로
 * 고른다 — 월 그리드 점수와 같은 목록을 본다.
 */
import type { NatalContext } from '../context/types'
import type { CalendarCell } from '../types'
import { topDayContributors, type DayContributor } from '../derivers/layeredScore'
import type { BaseRateTable } from '../derivers/surprise'
import { buildDayCross, type DayCross, type DayCrossNatal, type DayTone } from './dayCross'
import type { EvidenceNatal } from './dayEvidence'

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

/** 본명에서 'Why this mark' 카드(dayEvidence)가 쓰는 것만. */
export function evidenceNatalOf(natal: NatalContext): EvidenceNatal {
  const c = dayCrossNatalOf(natal)
  const p = natal.saju.pillars
  return {
    dayMasterElement: c.dayMasterElement,
    yongsin: c.yongsin,
    branches: {
      year: p.year.earthlyBranch.name,
      month: p.month.earthlyBranch.name,
      day: p.day.earthlyBranch.name,
      ...(p.time ? { time: p.time.earthlyBranch.name } : {}),
    },
    timeUnknown: natal.saju.timeUnknown === true || !p.time,
    housesKnown: c.housesKnown,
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
  return dayCrossWithDrivers(cell, natal, rates, tone, score).cross
}

/**
 * DayCross 와 그날 점수 상위 8(drivers)을 한 번의 topDayContributors 로 — 쉬운 달력의 'Why this
 * mark' 카드(plain/dayEvidence.ts)가 같은 8 을 묶어 보인다. drivers 는 어셈블된 월 셀에만 싣고
 * (티어 타입) 저장하지 않는다 — 같은 셀 · 같은 rates 면 같은 값이라 엔진 버전과 무관하다.
 */
export function dayCrossWithDrivers(
  cell: CalendarCell,
  natal: DayCrossNatal,
  rates: BaseRateTable,
  tone: DayTone,
  score: number
): { cross: DayCross | null; drivers: DayContributor[] } {
  const drivers = topDayContributors(cell.signals, rates, 8)
  if (!cell.dayFacts) return { cross: null, drivers }
  return {
    cross: buildDayCross({ facts: cell.dayFacts, natal, tone, score, drivers }),
    drivers,
  }
}
