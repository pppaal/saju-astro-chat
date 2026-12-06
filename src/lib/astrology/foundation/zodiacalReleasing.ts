// astrology/foundation/zodiacalReleasing.ts
// Zodiacal Releasing (ZR) — Hellenistic 시간 chronology 기법.
// 시작점 = Lot of Spirit (행적·진로용) 또는 Lot of Fortune (체질·외형·외적 사건용).
// 시작 sign 의 ruler 의 행성년수만큼 1차 period 진행 → 황도 순서로 다음 sign 으로 transition.
//
// 행성년수 (Hellenistic 표준, minor years):
//   Sun 19, Moon 25, Mercury 20, Venus 8, Mars 15, Jupiter 12, Saturn 30
// ※ ZR period 길이는 *별자리* 단위다. Saturn 이 지배하는 두 별자리 중
//   Capricorn 만 27년(Valens 예외), Aquarius 는 30년이다 — 예전엔 ruler(Saturn)
//   기준으로 둘 다 27 로 처리해 Aquarius L1 이후 전 챕터 경계가 3년씩 당겨졌다.
//   periodYearsForSign() 이 이 예외를 캡슐화한다.
//
// 본 모듈:
//  - L1 period (years)
//  - L2 sub-period (months — 같은 숫자값을 month 단위로)
//  - L3 sub-sub-period (행성년 1 = 2.5일 — 층마다 1/12, OD-11)
//  - L4 sub-sub-sub-period (행성년 1 = 5시간)
//  - Peak / Loosing-of-Bond 이벤트 (L1 sign 기준 angular / 7th sign 진입)

import type { ZodiacKo } from './types'
import type { AstroPlanetName } from '../interpretations'
import { SIGN_RULERS_BY_SIGN } from './dignities'

const ZODIAC_ORDER: ZodiacKo[] = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
]

// 별자리 지배 행성은 dignities.ts(SSOT)에서 파생. 로컬 복제 금지.
const SIGN_RULERS = SIGN_RULERS_BY_SIGN as Record<ZodiacKo, AstroPlanetName>

const PLANET_YEARS: Record<AstroPlanetName, number> = {
  Sun: 19,
  Moon: 25,
  Mercury: 20,
  Venus: 8,
  Mars: 15,
  Jupiter: 12,
  Saturn: 30,
  // 외행성은 ZR에 사용 안 함 — 0 으로 처리해 skip.
  Uranus: 0,
  Neptune: 0,
  Pluto: 0,
  Ascendant: 0,
}

/**
 * ZR L1 period 길이(년) — 별자리 단위. 기본은 지배 행성의 minor years 지만,
 * Capricorn 만 Valens 예외로 27년(같은 Saturn 지배인 Aquarius 는 30년).
 */
function periodYearsForSign(sign: ZodiacKo): number {
  if (sign === 'Capricorn') return 27
  return PLANET_YEARS[SIGN_RULERS[sign]]
}

/** ZR period level. L1=year, L2=month, L3=2.5-day unit, L4=5-hour unit. */
type ZRLevel = 1 | 2 | 3 | 4

/** ZR period 시작점 — Spirit (영혼·진로) 또는 Fortune (물질·몸). */
export type ZRStartLot = 'Spirit' | 'Fortune'

export interface ZRPeriod {
  level: 1
  index: number // 0-based
  sign: ZodiacKo
  ruler: AstroPlanetName
  startYear: number
  endYear: number
  durationYears: number
}

/**
 * Sub-period (L2/L3/L4) — L1 안에서 같은 비율 (시간 단위만 다름, 층마다 1/12).
 *  - L2: month (행성년 1 = 1/12 년)
 *  - L3: 2.5 days (행성년 1 = 30일/12)
 *  - L4: 5 hours (L3/12)
 * start/end 는 본명 출생 기준 연 단위 (실수) 로 저장 — calendar 매핑은 birth + years.
 */
export interface ZRSubPeriod {
  level: ZRLevel // 2 | 3 | 4
  parentLevel: ZRLevel // 1 | 2 | 3
  index: number // 0-based within parent
  sign: ZodiacKo
  ruler: AstroPlanetName
  startYear: number
  endYear: number
  durationYears: number
  /** 부모 sign — L1 기준 angular / loosing 검사용. */
  parentSign: ZodiacKo
  /** angular(1/4/7/10) from parent sign — peak indicator. */
  isPeak: boolean
  /** 7th from parent sign — loosing of the bond marker. */
  isLoosingOfTheBond: boolean
}

/**
 * Level-1 ZR period 시퀀스 산출.
 * @param startSign  시작 sign (Lot of Spirit / Lot of Fortune 의 sign)
 * @param yearsToProject  몇 년치 산출 (default 90)
 */
export function calculateZodiacalReleasing(
  startSign: ZodiacKo,
  yearsToProject: number = 90
): ZRPeriod[] {
  const periods: ZRPeriod[] = []
  let currentSignIdx = ZODIAC_ORDER.indexOf(startSign)
  let elapsedYears = 0
  let i = 0
  while (elapsedYears < yearsToProject) {
    const sign = ZODIAC_ORDER[currentSignIdx]
    const ruler = SIGN_RULERS[sign]
    const duration = periodYearsForSign(sign)
    if (duration <= 0) {
      // 외행성 ruler (modern)이면 skip — 다음 sign 으로
      currentSignIdx = (currentSignIdx + 1) % 12
      continue
    }
    periods.push({
      level: 1,
      index: i,
      sign,
      ruler,
      startYear: elapsedYears,
      endYear: elapsedYears + duration,
      durationYears: duration,
    })
    elapsedYears += duration
    currentSignIdx = (currentSignIdx + 1) % 12
    i += 1
  }
  return periods
}

const SIGN_CHAPTER_THEME: Record<ZodiacKo, string> = {
  Aries: '시작·개척·자기 발견의 챕터',
  Taurus: '안정·축적·뿌리 내림의 챕터',
  Gemini: '연결·학습·소통의 챕터',
  Cancer: '가정·정서·돌봄의 챕터',
  Leo: '자기 표현·창조·드러냄의 챕터',
  Virgo: '정밀·실무·다듬음의 챕터',
  Libra: '관계·균형·조율의 챕터',
  Scorpio: '심층 변환·위기 통과의 챕터',
  Sagittarius: '확장·진리·먼 길의 챕터',
  Capricorn: '구조·책임·성취의 챕터',
  Aquarius: '혁신·집단·새 질서의 챕터',
  Pisces: '용해·연민·해체의 챕터',
}

// [engine-split adapter] live LifetimeTier reads getZRChapterTheme.
const SIGN_CHAPTER_THEME_EN: Record<ZodiacKo, string> = {
  Aries: 'a chapter of beginnings, initiative, and self-discovery',
  Taurus: 'a chapter of stability, building, and putting down roots',
  Gemini: 'a chapter of connection, learning, and communication',
  Cancer: 'a chapter of home, feeling, and care',
  Leo: 'a chapter of self-expression, creativity, and shining',
  Virgo: 'a chapter of precision, craft, and refinement',
  Libra: 'a chapter of relationship, balance, and harmony',
  Scorpio: 'a chapter of deep change and passing through crisis',
  Sagittarius: 'a chapter of expansion, meaning, and the long road',
  Capricorn: 'a chapter of structure, responsibility, and achievement',
  Aquarius: 'a chapter of innovation, community, and new order',
  Pisces: 'a chapter of dissolving, compassion, and letting go',
}

/**
 * ZR 챕터의 *평이* 테마 한 줄 — novice 표면용(별자리 라틴어 없이 의미만).
 * 예: Cancer → '가정·정서·돌봄의 챕터' / 'a chapter of home, feeling, and care'.
 */
export function getZRChapterTheme(sign: ZodiacKo, lang: 'ko' | 'en' = 'ko'): string {
  return (lang === 'en' ? SIGN_CHAPTER_THEME_EN[sign] : SIGN_CHAPTER_THEME[sign]) ?? ''
}

/**
 * ZR period 해석 — 사주 대운(decadal)과 cross 가능한 시기 의미.
 */
export function getZRPeriodInterpretation(period: ZRPeriod): string {
  return `Years ${period.startYear}-${period.endYear} (${period.durationYears}년): ${period.sign} 챕터, ${period.ruler} 다스림. ${SIGN_CHAPTER_THEME[period.sign]}.`
}

/**
 * 특정 나이의 활성 ZR period 찾기.
 */
export function getActiveZRPeriod(periods: ZRPeriod[], age: number): ZRPeriod | undefined {
  return periods.find((p) => age >= p.startYear && age < p.endYear)
}

// ===========================================================================
// L2 / L3 / L4 sub-period
// ===========================================================================

/**
 * 한 L1 period (또는 sub-period) 의 시작 sign 부터, 황도 순서로 하위 period 를 펼침.
 * 단위는 unitYears (L2 = 1/12 년, L3 = 2.5일, L4 = 5시간 — 층마다 1/12) 로 곱해진다.
 *
 * 부모 sign 기준 angular(1/4/7/10) 위치 → peak.
 *
 * Loosing of the bond (결 풀림, Valens 정통 규칙 — 감사 A-1): 하위 시퀀스가 12궁을
 * 한 바퀴 돌아 *부모 sign 으로 되돌아오려는 순간*, 부모 sign 을 반복하지 않고
 * **반대편(7th) sign 으로 점프**해 거기서부터 황도 순서를 잇는다. 점프로 진입한
 * 그 하위 period 가 LB 이벤트다. (한 바퀴 = 행성년수 합 211단위 ≈ 17.6년이므로
 * L1 이 그보다 긴 챕터 — Leo 19 · Gemini/Virgo 20 · Cancer 25 · Capricorn 27 ·
 * Aquarius 30 — 에서만 발생. 예전 구현은 점프 없이 부모 sign 을 반복하고 LB 를
 * "부모 기준 7번째 sign"으로 오정의해, 긴 챕터 후반 하위 sign 이 전부 틀렸다.)
 */
function expandSubPeriods(args: {
  parentSign: ZodiacKo
  parentStartYear: number
  parentDurationYears: number
  level: ZRLevel
  parentLevel: ZRLevel
  unitYears: number // L2: 1/12 년, L3: 2.5일, L4: 5시간
}): ZRSubPeriod[] {
  const { parentSign, parentStartYear, parentDurationYears, level, parentLevel, unitYears } = args
  const out: ZRSubPeriod[] = []
  const parentIdx = ZODIAC_ORDER.indexOf(parentSign)
  if (parentIdx < 0) return out
  let currentSignIdx = parentIdx
  let cursorYears = 0
  let i = 0
  let safety = 2000
  while (cursorYears < parentDurationYears && safety-- > 0) {
    // 시퀀스가 부모 sign 으로 *되돌아오면*(첫 period 제외) 반대편 sign 으로 점프.
    let loosing = false
    if (i > 0 && currentSignIdx === parentIdx) {
      currentSignIdx = (parentIdx + 6) % 12
      loosing = true
    }
    const sign = ZODIAC_ORDER[currentSignIdx]
    const ruler = SIGN_RULERS[sign]
    const durationUnits = periodYearsForSign(sign)
    if (durationUnits <= 0) {
      currentSignIdx = (currentSignIdx + 1) % 12
      continue
    }
    const durationYears = durationUnits * unitYears
    const segmentStart = cursorYears
    const segmentEnd = Math.min(cursorYears + durationYears, parentDurationYears)
    const offset = ((currentSignIdx - parentIdx + 12) % 12) + 1
    out.push({
      level,
      parentLevel,
      index: i,
      sign,
      ruler,
      startYear: parentStartYear + segmentStart,
      endYear: parentStartYear + segmentEnd,
      durationYears: segmentEnd - segmentStart,
      parentSign,
      isPeak: [1, 4, 7, 10].includes(offset),
      isLoosingOfTheBond: loosing,
    })
    cursorYears += durationYears
    currentSignIdx = (currentSignIdx + 1) % 12
    i += 1
  }
  return out
}

/**
 * 하위 단위 — 각 층은 위 층의 1/12 (Valens, Anthology IV; Brennan 2017 ch.17, OD-11).
 *  - L2: 행성년 1 = 1/12 년(평균 달 ≈ 30.44일).
 *  - L3: 행성년 1 = Valens 의 30일 달 / 12 = 2.5일 (예: 화성 15 → 37.5일, 염소 27 → 67.5일).
 *  - L4: L3 / 12 = 5시간.
 * 예전엔 L3 = 1일·L4 = 1시간이라 L2→L3 비율이 30.44, L3→L4 가 24 로 자기유사가 아니었고,
 * 한 바퀴(211단위)가 211일이라 거의 모든 L2 안에서 L3 결 풀림(LB)이 났다(엔진 감사 ASTRO-6,
 * 60년 576/576 L2). 이제 L3 한 바퀴 = 211 × 2.5일 ≈ 17.33개월이라, 그보다 긴 L2(사자·쌍둥이·
 * 처녀·게·염소·물병)에서만 L3 LB 가 난다.
 */
const UNIT_YEARS_L2 = 1 / 12
const VALENS_MONTH_DAYS = 30
const UNIT_YEARS_L3 = VALENS_MONTH_DAYS / 12 / 365.25 // 2.5일
const UNIT_YEARS_L4 = UNIT_YEARS_L3 / 12 // 5시간

/**
 * L1 period 한 개를 받아 L2 sub-period 12개 펼침 (월 단위).
 */
export function calculateZRSubPeriods(parent: ZRPeriod): ZRSubPeriod[] {
  return expandSubPeriods({
    parentSign: parent.sign,
    parentStartYear: parent.startYear,
    parentDurationYears: parent.durationYears,
    level: 2,
    parentLevel: 1,
    unitYears: UNIT_YEARS_L2,
  })
}

/**
 * L2 sub-period 한 개를 받아 L3 펼침 (행성년 1 = 2.5일).
 */
export function calculateZRSubPeriodsL3(parent: ZRSubPeriod): ZRSubPeriod[] {
  return expandSubPeriods({
    parentSign: parent.sign,
    parentStartYear: parent.startYear,
    parentDurationYears: parent.durationYears,
    level: 3,
    parentLevel: 2,
    unitYears: UNIT_YEARS_L3,
  })
}

/**
 * L3 sub-period 한 개를 받아 L4 펼침 (행성년 1 = 5시간).
 */
export function calculateZRSubPeriodsL4(parent: ZRSubPeriod): ZRSubPeriod[] {
  return expandSubPeriods({
    parentSign: parent.sign,
    parentStartYear: parent.startYear,
    parentDurationYears: parent.durationYears,
    level: 4,
    parentLevel: 3,
    unitYears: UNIT_YEARS_L4,
  })
}

/**
 * 임의 시점(나이, 연 단위 실수)의 활성 L2/L3/L4 sub-period 를 찾는다.
 * L1 → L2 → L3 → L4 순서로 좁혀가며 캘린더 일자별 신호 매핑에 사용.
 */
export function getActiveZRSub(
  periods: ZRPeriod[],
  age: number
): {
  l1?: ZRPeriod
  l2?: ZRSubPeriod
  l3?: ZRSubPeriod
  l4?: ZRSubPeriod
} {
  const l1 = getActiveZRPeriod(periods, age)
  if (!l1) return {}
  const l2List = calculateZRSubPeriods(l1)
  const l2 = l2List.find((p) => age >= p.startYear && age < p.endYear)
  if (!l2) return { l1 }
  const l3List = calculateZRSubPeriodsL3(l2)
  const l3 = l3List.find((p) => age >= p.startYear && age < p.endYear)
  if (!l3) return { l1, l2 }
  const l4List = calculateZRSubPeriodsL4(l3)
  const l4 = l4List.find((p) => age >= p.startYear && age < p.endYear)
  return { l1, l2, l3, l4 }
}

// ===========================================================================
// L1 sign 기준 angular / loosing 검사 (L1 자체에 대한 마커)
// ===========================================================================

/**
 * Spirit/Fortune 시작 sign 대비 L1 sign 위치를 검사해 Peak 마커 부여.
 *  - Peak: 시작 sign 기준 1/4/7/10번째 (angular) — 고가시성 챕터.
 *  - LoosingOfBond: L1 에는 **없다**(항상 false). LB 는 "하위 시퀀스가 한 바퀴
 *    돌아 부모 sign 으로 돌아올 때의 반대편 점프" 사건(expandSubPeriods)이지,
 *    "시작 sign 기준 7번째 챕터"가 아니다 — 예전 오정의(감사 A-1)는 엉뚱한
 *    시기를 "결 풀림"으로 표시했다. 7번째 챕터는 angular peak 로만 남긴다.
 */
export function annotateZRMarkers(
  startSign: ZodiacKo,
  periods: ZRPeriod[]
): Array<ZRPeriod & { isPeak: boolean; isLoosingOfTheBond: boolean; offsetFromStart: number }> {
  const startIdx = ZODIAC_ORDER.indexOf(startSign)
  return periods.map((p) => {
    const offset = ((ZODIAC_ORDER.indexOf(p.sign) - startIdx + 12) % 12) + 1
    return {
      ...p,
      offsetFromStart: offset,
      isPeak: [1, 4, 7, 10].includes(offset),
      isLoosingOfTheBond: false,
    }
  })
}
