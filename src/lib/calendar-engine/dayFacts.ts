/**
 * 하루의 사실(day facts) — day cross v2 의 입력. 그날 일어난 일만 담는다.
 *
 *  - 그날 일주와 본명 기둥의 관계 — 신년 리포트와 같은 호출(detectLuckRelationsAll). 세는 관계
 *    (합·충·형·파·해·원진 — areas.ts COOPERATIVE_KINDS / FRICTION_KINDS)만 남긴다. 공망·방합·
 *    같은 글자 반복은 세지 않는다(리포트와 같은 규칙).
 *  - 그날 천간의 십성(일간 기준)과, 엔진의 그날 일주 십성 줄(pillar-sibsin, 용신 반영) 부호.
 *  - 빠른 천체가 본명 점과 *그 현지 날짜 안에서* 정확히 맞는 접촉(exactContacts) — 분 단위 시각.
 *
 * buildCalendar 가 일 단위 빌드의 셀마다 붙인다(cell.dayFacts — 월 셀 캐시에 실리므로 모양을 바꾸면
 * CALENDAR_ENGINE_VERSION 을 올린다). 해석(어느 쪽을 보여 줄지)은 여기서 하지 않는다 —
 * plain/dayCross.ts 가 그날 톤·점수·상위 기여 신호와 함께 고른다.
 */
import { detectLuckRelationsAll, type LuckRelation } from '@/lib/saju/currentUnse'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { COOPERATIVE_KINDS, FRICTION_KINDS } from '@/lib/destiny/yearReport/areas'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { STEMS, BRANCHES } from '@/lib/saju/constants'
import { exactFastContacts, dayScaleNatalPoints, type ExactContact } from './exactContacts'
import type { CalendarCell } from './types'
import type { NatalContext } from './context/types'
import type { CellLocation } from './cellLocation'

export interface DayFacts {
  /** 그날 일주(현지 민용일). */
  pillar: { stem: string; branch: string }
  /** 그날 일주 × 본명 기둥 — 세는 관계만(협력·마찰). */
  relations: LuckRelation[]
  /** 그날 천간의 십성(일간 기준, 한국어 '정인' 등). */
  tenGod: string
  /** 엔진의 그날 일주 십성 줄 polarity(용신 반영, −3…+3). 줄이 없으면 0. */
  tenGodPolarity: number
  /** 그 현지 날짜 안에서 정확한 빠른 천체 접촉(시각 순). */
  contacts: ExactContact[]
}

/** 본명 기둥(간지 글자만) — 시각 미상이면 time 없음. */
function natalStemBranches(natal: NatalContext) {
  const p = natal.saju.pillars
  const sb = (x: { heavenlyStem: { name: string }; earthlyBranch: { name: string } }) => ({
    stem: x.heavenlyStem.name,
    branch: x.earthlyBranch.name,
  })
  return {
    year: sb(p.year),
    month: sb(p.month),
    day: sb(p.day),
    time: p.time ? sb(p.time) : null,
  }
}

/** 'YYYY-MM-DD' 의 일주 — 엔진 추출기와 같은 JDN 60갑자. */
export function dayPillarOf(dateIso: string): { stem: string; branch: string } {
  const [y, m, d] = dateIso.split('-').map(Number)
  const { stemIndex, branchIndex } = computeDayPillarIndices(y, m, d)
  return { stem: STEMS[stemIndex]?.name ?? '', branch: BRANCHES[branchIndex]?.name ?? '' }
}

/**
 * 일 단위 셀 묶음에 dayFacts 를 붙인다(제자리 수정). 천체력 호출은 묶음 전체에 한 번.
 * longitudeAt 은 테스트 주입점(기본 Swiss Ephemeris).
 */
export function attachDayFacts(
  natal: NatalContext,
  cells: CalendarCell[],
  opts: {
    longitudeAt?: (body: ExactContact['body'], utcMs: number) => number
    /** 하루를 세는 곳 — 접촉의 현지 날짜 · 시각. 없으면 출생지(예전 그대로). */
    cell?: CellLocation
  } = {}
): void {
  if (cells.length === 0) return
  const dates = cells.map((c) => c.datetime.slice(0, 10)).sort()
  const timeUnknown = natal.saju.timeUnknown === true || !natal.saju.pillars.time
  const anglesKnown = !natal.astro.placeUnreliable && !timeUnknown
  const chart = natal.astro.chart
  const points = dayScaleNatalPoints({
    planets: chart.planets,
    ascendant: chart.ascendant,
    mc: chart.mc,
    anglesKnown,
    moonKnown: !timeUnknown,
  })
  let contacts: ExactContact[] = []
  try {
    contacts = exactFastContacts({
      points,
      ascLongitude: anglesKnown && chart.ascendant ? chart.ascendant.longitude : null,
      timeZone: (opts.cell ?? natal.astro.location).timeZone,
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
      longitudeAt: opts.longitudeAt,
    })
  } catch {
    // 천체력 실패 — 하늘 쪽 사실 없이 사주 쪽만 싣는다(라인은 사주만 가리킨다).
    contacts = []
  }
  const byDate = new Map<string, ExactContact[]>()
  for (const c of contacts) {
    const arr = byDate.get(c.date) ?? []
    arr.push(c)
    byDate.set(c.date, arr)
  }

  const natalSB = natalStemBranches(natal)
  const dayStem = natalSB.day.stem
  for (const cell of cells) {
    const date = cell.datetime.slice(0, 10)
    const pillar = dayPillarOf(date)
    const relations = detectLuckRelationsAll(natalSB, pillar.stem, pillar.branch, {
      includeHour: !timeUnknown,
    }).filter((r) => COOPERATIVE_KINDS.has(r.kind) || FRICTION_KINDS.has(r.kind))
    const tenGod = sibsinOf(dayStem, pillar.stem)
    const line = cell.signals.find(
      (s) =>
        s.kind === 'pillar-sibsin' &&
        s.layer === 'daily' &&
        s.name === `${pillar.stem}${pillar.branch} (${tenGod})`
    )
    cell.dayFacts = {
      pillar,
      relations,
      tenGod,
      tenGodPolarity: line ? line.polarity : 0,
      contacts: byDate.get(date) ?? [],
    }
  }
}
