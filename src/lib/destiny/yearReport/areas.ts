/**
 * 신년 리포트 v2 — 다섯 삶의 영역(사주 · 점성 공용 어휘). 데이터 표 한 곳.
 *
 * 두 체계를 "무엇이냐"가 아니라 "어디에 닿느냐"로 비교하는 제품 규약이다 — 두 체계가 같다고
 * 주장하지 않는다. 엔진(crossTimeline) · 모델 브리프(format) · 화면 범례 · 테스트가 이 표 하나를
 * 읽는다. 표를 바꾸면 tests/lib/destiny/yearReport.areas.test.ts 의 고정 표도 같이 바꾼다.
 *
 * 각 닻의 근거(전통 읽기):
 *  - 사주 궁위: 일간 = 나, 일지 = 가까운 짝(성별 무관 — 배우자성 규칙 대신), 월주 = 사회·일의 자리,
 *    연주 = 뿌리·집안, 시주 = 내게서 자라는 것(결과물·미래).
 *  - 십성 결: 비겁 = 나, 재성·관성 = 일과 돈, 인성 = 뿌리, 식상 = 만들기. "사랑과 사람"에는 십성을
 *    일부러 두지 않는다(성별 규칙이 끼어들기 때문). 십성은 수렴을 정하지 않고 결만 칠한다.
 *  - 점성 점: 태양·상승점·화성 = 나, 금성·하강점 = 사람, MC·본명 토성 = 일, 달·IC = 뿌리,
 *    수성·본명 목성 = 생각과 만들기. 하강점·IC 는 ASC·MC 와 정반대 각(opposition)으로 닿을 때.
 *  - 하우스: 전부 홀사인(whole-sign) — 프로펙션·목성/토성 하우스·식 하우스에만 쓴다.
 */
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'

export type Area = 'you' | 'people' | 'work' | 'home' | 'making'

/** 화면·브리프가 도는 순서(동점일 때의 순서이기도 하다). */
export const AREAS: readonly Area[] = ['you', 'people', 'work', 'home', 'making'] as const

export type TenGodKey =
  | 'companion'
  | 'robWealth'
  | 'eatingGod'
  | 'hurtingOfficer'
  | 'indirectWealth'
  | 'directWealth'
  | 'sevenKillings'
  | 'directOfficer'
  | 'indirectResource'
  | 'directResource'

/** 운 × 본명 관계가 닿는 본명 자리 — 일주는 천간(일간)과 지지(일지)를 나눈다. */
export type Palace = 'year' | 'month' | 'dayStem' | 'dayBranch' | 'hour'

export interface AreaRow {
  ko: string
  en: string
  /** 사주: 관계가 닿는 자리. */
  palace: Palace
  /** 사주: 이 영역에 결을 칠하는 십성(수렴 판단에는 쓰지 않는다). */
  tenGods: readonly TenGodKey[]
  /** 점성: 이 영역으로 읽는 본명 점(엔진 이름). DSC/IC 는 각 규칙으로 따로. */
  skyPoints: readonly string[]
  /** 점성: 홀사인 하우스 번호. */
  houses: readonly number[]
}

export const AREA_TABLE: Readonly<Record<Area, AreaRow>> = {
  you: {
    ko: '나',
    en: 'You',
    palace: 'dayStem',
    tenGods: ['companion', 'robWealth'],
    skyPoints: ['Sun', 'Ascendant', 'Mars'],
    houses: [1],
  },
  people: {
    ko: '사랑과 사람',
    en: 'Love & people',
    palace: 'dayBranch',
    tenGods: [],
    skyPoints: ['Venus'],
    houses: [7, 11],
  },
  work: {
    ko: '일과 돈',
    en: 'Work & money',
    palace: 'month',
    tenGods: ['indirectWealth', 'directWealth', 'sevenKillings', 'directOfficer'],
    skyPoints: ['MC', 'Saturn'],
    houses: [2, 6, 10],
  },
  home: {
    ko: '집과 뿌리',
    en: 'Home & roots',
    palace: 'year',
    tenGods: ['indirectResource', 'directResource'],
    skyPoints: ['Moon'],
    houses: [4, 8, 12],
  },
  making: {
    ko: '생각과 만들기',
    // 캘린더(dayCrossWords AREA_WORD)와 같은 이름 — 'making' 은 동사로도 읽혀 캘린더에서 바꿨다.
    en: 'Ideas & creative work',
    palace: 'hour',
    tenGods: ['eatingGod', 'hurtingOfficer'],
    skyPoints: ['Mercury', 'Jupiter'],
    houses: [3, 5, 9],
  },
}

export function areaLabel(a: Area, locale: 'ko' | 'en'): string {
  return AREA_TABLE[a][locale]
}

/** 한국어 십성 이름 → 키. */
export const TEN_GOD_KEY: Readonly<Record<string, TenGodKey>> = {
  비견: 'companion',
  겁재: 'robWealth',
  식신: 'eatingGod',
  상관: 'hurtingOfficer',
  편재: 'indirectWealth',
  정재: 'directWealth',
  편관: 'sevenKillings',
  정관: 'directOfficer',
  편인: 'indirectResource',
  정인: 'directResource',
}

/** 십성 키 → 영역(people 에는 십성이 없다). */
export function areaOfTenGod(k: TenGodKey): Area {
  for (const a of AREAS) if (AREA_TABLE[a].tenGods.includes(k)) return a
  // 표가 열 십성을 모두 덮는다(테스트가 확인) — 여기는 오지 않는다.
  throw new Error(`ten god without an area: ${k}`)
}

/** 협력(세는 관계) — 합·육합·반합·삼합. signals.ts 와 같은 집합. */
export const COOPERATIVE_KINDS: ReadonlySet<LuckRelationKind> = new Set<LuckRelationKind>([
  '천간합',
  '지지육합',
  '반합',
  '지지삼합',
])
/** 마찰(세는 관계) — 충·형·파·해·원진·반음. signals.ts 와 같은 집합. */
export const FRICTION_KINDS: ReadonlySet<LuckRelationKind> = new Set<LuckRelationKind>([
  '천간충',
  '지지충',
  '지지형',
  '지지파',
  '지지해',
  '원진',
  '반음',
])
const STEM_RELATIONS: ReadonlySet<LuckRelationKind> = new Set<LuckRelationKind>([
  '천간합',
  '천간충',
])

/** 관계가 닿는 본명 자리 — 일주는 천간 관계면 일간, 그 밖이면 일지. */
export function palaceOf(r: Pick<LuckRelation, 'kind' | 'natalPillar'>): Palace {
  if (r.natalPillar === 'day') return STEM_RELATIONS.has(r.kind) ? 'dayStem' : 'dayBranch'
  if (r.natalPillar === 'time') return 'hour'
  return r.natalPillar
}

export function areaOfPalace(p: Palace): Area {
  for (const a of AREAS) if (AREA_TABLE[a].palace === p) return a
  throw new Error(`palace without an area: ${p}`)
}

/** 운 × 본명 관계 → 영역. */
export function areaOfRelation(r: Pick<LuckRelation, 'kind' | 'natalPillar'>): Area {
  return areaOfPalace(palaceOf(r))
}

/**
 * 하늘 접촉 → 영역. ASC 정반대 = 하강점(사람), MC 정반대 = IC(뿌리). 표에 없는 점은 null.
 */
export function areaOfPoint(target: string, aspect: string): Area | null {
  if (target === 'Ascendant' && aspect === 'opposition') return 'people'
  if (target === 'MC' && aspect === 'opposition') return 'home'
  for (const a of AREAS) if (AREA_TABLE[a].skyPoints.includes(target)) return a
  return null
}

/** 홀사인 하우스(1–12) → 영역. */
export function areaOfHouse(h: number): Area {
  for (const a of AREAS) if (AREA_TABLE[a].houses.includes(h)) return a
  throw new Error(`house out of range: ${h}`)
}
