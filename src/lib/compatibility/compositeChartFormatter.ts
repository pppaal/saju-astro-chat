/**
 * Composite Chart 시너스트리.
 *
 * 두 사람의 natal chart 를 받아 *관계 자체의 차트* (composite) 를 계산하고
 * 그 안의 내부 aspect 를 추출한다. 점성 정통의 "두 사람이 함께 만드는
 * 하나의 entity" 관점.
 *
 * Composite 계산: 각 행성·앵글의 longitude 를 두 차트의 cyclic midpoint
 * (최단호) 로. (350°, 10°) 의 midpoint 는 0° (180° 아님).
 *
 * 출력: synastry (cross aspect) 와 다른 각도 — composite 의 Sun-Venus,
 * Sun-Moon, Mars-Venus 같은 *관계 entity 자체* 의 톤을 보여줌.
 */

import type { AspectType, Chart, PlanetBase, ZodiacKo } from '@/lib/astrology/foundation/types'
import { findNatalAspects } from '@/lib/astrology/foundation/aspects'
import { PLANET_KO } from '@/lib/calendar-engine/data/planetNames'
import { isPlaceUnreliable } from '@/lib/astrology/foundation/placeMask'
import { variesOverBirthDay, type MoonDayRange } from '@/lib/destiny/natalMoonRange'

// 관계 해석에 핵심인 점들만 composite — 외행성(목성~명왕성·노드) 은
// generational 라 두 사람만의 신호로 약함. 루미너리 + 개인 행성 + ASC/MC.
const COMPOSITE_POINTS = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant', 'MC'])

// 한글 행성명 — 캘린더 엔진 공용 정본(PLANET_KO) 재사용. composite 는 루미너리+
// 개인 행성+ASC/MC 만 인덱싱하지만 superset 표를 그대로 써도 안전.

// aspect 라벨 (synastry formatter 와 동일).
// 기호 대신 한국어 뜻 직접 노출 — 깨진 □ 박스 + LLM 디코드 오역 방지
// (synastry formatter 와 동일 정책). 키는 findNatalAspects 가 내는 소문자 AspectType —
// 예전엔 'Conjunction' 처럼 대문자 키라 한 번도 매칭되지 않아, EN 은 범례 없는 맨
// 영어('conjunction'), KO 는 영어 'sextile' 이 그대로 새었다(재감사 CS-6).
const ASP_SYM: Partial<Record<AspectType, string>> = {
  conjunction: '[결합]',
  opposition: '[대립]',
  trine: '[조화]',
  square: '[긴장]',
  sextile: '[협력]',
}
// EN locale — 한국어 관계어가 영어 응답에 새지 않게.
const ASP_EN: Partial<Record<AspectType, string>> = {
  conjunction: '[conjunction]',
  opposition: '[opposition]',
  trine: '[trine]',
  square: '[square]',
  sextile: '[sextile]',
}

// ZodiacKo 타입은 영어 12 zodiac (Aries..Pisces). 한글 노출용 별도 매핑.
const ZODIAC_EN: ZodiacKo[] = [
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
const ZODIAC_KO_LABEL: Record<ZodiacKo, string> = {
  Aries: '양',
  Taurus: '황소',
  Gemini: '쌍둥이',
  Cancer: '게',
  Leo: '사자',
  Virgo: '처녀',
  Libra: '천칭',
  Scorpio: '전갈',
  Sagittarius: '사수',
  Capricorn: '염소',
  Aquarius: '물병',
  Pisces: '물고기',
}

interface CompositeInput {
  chartA: Chart
  chartB: Chart
  nameA?: string | null
  nameB?: string | null
  /**
   * 출생 시각 미상 플래그. 어느 한 쪽이라도 미상이면 그 사람 ASC/MC 가 정오 앵커의
   * 날조값이라, 두 ASC/MC 의 midpoint(=composite ASC/MC)도 무의미 → 제외한다.
   */
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /** 출생 도시 미상(좌표 = 타임존 기준점) — 시간 미상과 같은 이유로 composite ASC/MC 제외(재감사 CS-2). */
  cityUnknownA?: boolean
  cityUnknownB?: boolean
  /**
   * 출생시각 미상 쪽 달의 출생일 하루 범위(compatAstroFacts). 주어지면 composite 달(두 달의
   * 중점)은 범위로('Moon~ Taurus 22°–28°'), 달이 낀 [C] 줄은 orb 구간으로 싣는다(critic gap 4).
   */
  moonRangeA?: MoonDayRange | null
  moonRangeB?: MoonDayRange | null
  /** 출력 언어. 'en' 이면 한국어 라벨이 영어 응답에 새지 않게 영어로 렌더. 기본 'ko'. */
  lang?: 'ko' | 'en'
  /** 연인으로 읽지 않는 두 사람(친구 · 가족 · 동료, 만 18세가 안 된 사람이 있는 두 사람) — 해·달 중점을 '결혼점'이라 부르지 않는다. */
  friends?: boolean
}

/** composite 내부 aspect 의 범위 줄용 — 메이저 5각. */
const RANGE_ASPECTS: ReadonlyArray<readonly [AspectType, number]> = [
  ['conjunction', 0],
  ['sextile', 60],
  ['square', 90],
  ['trine', 120],
  ['opposition', 180],
]

/** 펼친 [lo, hi] 황경 구간 — 출생일 하루 범위. */
function moonSpanOf(r: MoonDayRange): [number, number] {
  const lo = r.start.longitude
  return [lo, lo + ((((r.end.longitude - lo) % 360) + 360) % 360)]
}

/** 중점 구간 — 두 끝(펼친 값)이 같은 쪽 최단호에 있을 때 단조 증가. 끝 사이에서 180° 뒤집히면 null. */
function midpointSpan(a: [number, number], b: [number, number]): [number, number] | null {
  const lo = cyclicMidpoint(a[0], b[0])
  const N = 24
  let prev = lo
  let acc = lo
  for (let i = 1; i <= N; i++) {
    const t = i / N
    const m = cyclicMidpoint(a[0] + (a[1] - a[0]) * t, b[0] + (b[1] - b[0]) * t)
    const step = ((((m - prev) % 360) + 540) % 360) - 180
    if (Math.abs(step) > 45) return null
    acc += step
    prev = m
  }
  return [lo, acc]
}

/**
 * 두 longitude 의 cyclic midpoint (0-360 도, 최단호 기준).
 *   midpoint(350, 10) = 0 (NOT 180)
 *   midpoint(0, 180) = 90 또는 270 — 동일거리, 작은 쪽 채택.
 */
function cyclicMidpoint(a: number, b: number): number {
  const A = ((a % 360) + 360) % 360
  const B = ((b % 360) + 360) % 360
  let diff = B - A
  if (diff > 180) diff -= 360
  else if (diff < -180) diff += 360
  return (((A + diff / 2) % 360) + 360) % 360
}

function signFromLongitude(lon: number): { sign: ZodiacKo; degree: number; minute: number } {
  const norm = ((lon % 360) + 360) % 360
  const signIdx = Math.floor(norm / 30)
  const inSign = norm - signIdx * 30
  return {
    sign: ZODIAC_EN[signIdx] ?? 'Aries',
    degree: Math.floor(inSign),
    minute: Math.floor((inSign - Math.floor(inSign)) * 60),
  }
}

/**
 * 두 차트의 composite (midpoint) chart 를 만든 후 내부 aspect 를 찾아
 * 사람이 읽기 쉬운 라인 list 로 반환. 결과 0 줄이면 빈 string.
 */
export function formatCompositeChart(input: CompositeInput): string {
  const { chartA, chartB } = input
  if (!chartA?.planets || !chartB?.planets) return ''

  const byNameA = new Map(chartA.planets.map((p) => [p.name, p]))
  const byNameB = new Map(chartB.planets.map((p) => [p.name, p]))

  // 한 쪽이라도 시간·도시 미상이면 ASC/MC midpoint 는 날조 → composite 에서 제외(placeMask).
  const angleUnknown =
    isPlaceUnreliable({ timeUnknown: input.timeUnknownA, cityUnknown: input.cityUnknownA }) ||
    isPlaceUnreliable({ timeUnknown: input.timeUnknownB, cityUnknown: input.cityUnknownB })
  const compPlanets: PlanetBase[] = []
  for (const name of COMPOSITE_POINTS) {
    if (angleUnknown && (name === 'Ascendant' || name === 'MC')) continue
    let aPt: PlanetBase | undefined
    let bPt: PlanetBase | undefined
    if (name === 'Ascendant') {
      aPt = chartA.ascendant
      bPt = chartB.ascendant
    } else if (name === 'MC') {
      aPt = chartA.mc
      bPt = chartB.mc
    } else {
      aPt = byNameA.get(name)
      bPt = byNameB.get(name)
    }
    if (!aPt || !bPt) continue
    const lon = cyclicMidpoint(aPt.longitude, bPt.longitude)
    const { sign, degree, minute } = signFromLongitude(lon)
    compPlanets.push({
      name,
      longitude: lon,
      sign,
      degree,
      minute,
      formatted: `${ZODIAC_KO_LABEL[sign]} ${degree}°${minute}'`,
      house: 0, // composite house 는 정통상 별도 계산 필요 — 미사용으로 0.
    })
  }
  if (compPlanets.length < 3) return ''

  // 시간 미상 쪽 달 → composite 달은 하루 범위의 중점 구간. 빠른 점(하루 ≥0.5°)은 '~'(정오 근사).
  const unknownA = !!input.timeUnknownA
  const unknownB = !!input.timeUnknownB
  const spanA = unknownA && input.moonRangeA ? moonSpanOf(input.moonRangeA) : null
  const spanB = unknownB && input.moonRangeB ? moonSpanOf(input.moonRangeB) : null
  const moonA = byNameA.get('Moon')
  const moonB = byNameB.get('Moon')
  const compMoonSpan =
    (spanA || spanB) && moonA && moonB
      ? midpointSpan(
          spanA ?? [moonA.longitude, moonA.longitude],
          spanB ?? [moonB.longitude, moonB.longitude]
        )
      : null
  const moonVaries = !!(spanA || spanB)
  const compSpeed = (name: string) =>
    (unknownA ? Math.abs(byNameA.get(name)?.speed ?? 0) / 2 : 0) +
    (unknownB ? Math.abs(byNameB.get(name)?.speed ?? 0) / 2 : 0)
  const tildeOf = (name: string) =>
    (unknownA || unknownB) && name !== 'Moon' && variesOverBirthDay(name, compSpeed(name))
      ? '~'
      : ''

  // composite chart 를 Chart 모양으로 감싸 findNatalAspects 재활용.
  // ascendant/mc 는 위 compPlanets 에 이미 들어있어 dummy 로 채움.
  const composite: Chart = {
    planets: compPlanets,
    ascendant:
      compPlanets.find((p) => p.name === 'Ascendant') ??
      ({
        name: 'Ascendant',
        longitude: 0,
        sign: 'Aries',
        degree: 0,
        minute: 0,
        formatted: '',
        house: 1,
      } satisfies PlanetBase),
    mc:
      compPlanets.find((p) => p.name === 'MC') ??
      ({
        name: 'MC',
        longitude: 0,
        sign: 'Aries',
        degree: 0,
        minute: 0,
        formatted: '',
        house: 10,
      } satisfies PlanetBase),
    houses: [],
  }

  // tight orb 만 — composite 은 entity 톤이라 노이즈 cut. ≤3° = critical, ≤5° = important.
  const hits = findNatalAspects(composite, { maxResults: 30 })

  const nmA = (input.nameA || '').trim()
  const nmB = (input.nameB || '').trim()
  const pairLabel = nmA && nmB ? `${nmA}·${nmB}` : nmA || nmB || 'A·B'

  // EN 렌더 헬퍼 — lang==='en' 이면 한국어 라벨을 영어로. KO 출력은 byte 동일.
  const en = input.lang === 'en'
  const L = (ko: string, e: string) => (en ? e : ko)
  const pk = (n: string) => (en ? n : (PLANET_KO[n] ?? n))
  const zk = (sg: ZodiacKo) => (en ? sg : ZODIAC_KO_LABEL[sg])
  const aspD = (t: string) => {
    const k = t.toLowerCase() as AspectType
    return en ? (ASP_EN[k] ?? t) : (ASP_SYM[k] ?? t)
  }

  const critical: Array<{ orb: number; line: string }> = []
  const important: Array<{ orb: number; line: string }> = []
  // 각 줄을 [C] prefix 로 시작 — composite 은 entity 의 내부 aspect 라
  // synastry (A·B cross) 와 *완전히 다른 종류* 의 신호. 줄만 떼어보면
  // "달 ☍ 수성" 이 A·B synastry 처럼 보여 LLM 이 잘못 인용할 위험.
  const nameOf = (n: string) => (n === 'Moon' && moonVaries ? `~${pk(n)}` : `${tildeOf(n)}${pk(n)}`)
  const lineOf = (h: (typeof hits)[number]): string =>
    `[C] ${nameOf(h.from.name)} ${aspD(h.type)} ${nameOf(h.to.name)} ${h.orb.toFixed(1)}°`

  for (const h of hits) {
    // 달 범위가 있으면 달 줄은 아래 범위 줄이 대신한다(정오 앵커 orb 는 시각 따라 크게 다르다).
    if (moonVaries && (h.from.name === 'Moon' || h.to.name === 'Moon')) continue
    if (h.orb <= 3) critical.push({ orb: h.orb, line: lineOf(h) })
    else if (h.orb <= 5) important.push({ orb: h.orb, line: lineOf(h) })
  }
  // composite 달 범위 × 다른 composite 점 — 하루 중 최소 orb ≤5° 면 'min–max°'.
  if (compMoonSpan) {
    for (const p of compPlanets) {
      if (p.name === 'Moon') continue
      for (const [type, angle] of RANGE_ASPECTS) {
        let min = Infinity
        let max = -Infinity
        const steps = Math.max(1, Math.ceil((compMoonSpan[1] - compMoonSpan[0]) / 0.05))
        for (let i = 0; i <= steps; i++) {
          const m = compMoonSpan[0] + ((compMoonSpan[1] - compMoonSpan[0]) * i) / steps
          const d = Math.abs(((((m - p.longitude) % 360) + 540) % 360) - 180)
          const orb = Math.abs(d - angle)
          if (orb < min) min = orb
          if (orb > max) max = orb
        }
        if (min > 5) continue
        const line = `[C] ${nameOf('Moon')} ${aspD(type)} ${nameOf(p.name)} ${min.toFixed(1)}–${max.toFixed(1)}°`
        ;(min <= 3 ? critical : important).push({ orb: min, line })
      }
    }
  }
  critical.sort((a, b) => a.orb - b.orb)
  important.sort((a, b) => a.orb - b.orb)
  if (critical.length === 0 && important.length === 0) return ''

  // 펼친 구간 → 'Taurus 22°–28°' / 'Taurus 25°–Gemini 2°'.
  const spanLabel = (sp: [number, number]) => {
    const a = signFromLongitude(sp[0])
    const b = signFromLongitude(sp[1])
    return a.sign === b.sign
      ? `${zk(a.sign)} ${a.degree}°–${b.degree}°`
      : `${zk(a.sign)} ${a.degree}°–${zk(b.sign)} ${b.degree}°`
  }

  // composite 행성 위치 한 줄 (sign 위주 — entity 의 "성격" 노출). 달 범위면 'Moon~ <구간>'.
  const placementLine = compPlanets
    .filter((p) => p.name !== 'Ascendant' && p.name !== 'MC')
    .map((p) =>
      p.name === 'Moon' && moonVaries
        ? `${pk(p.name)}~ ${compMoonSpan ? spanLabel(compMoonSpan) : L('미상', 'unknown')}`
        : `${pk(p.name)} ${zk(p.sign)}`
    )
    .join(' · ')

  // Sun-Moon midpoint (정통 점성의 "결혼점·관계 핵점") — 위치만(판정 꼬리 없음).
  const compSun = compPlanets.find((p) => p.name === 'Sun')
  const compMoon = compPlanets.find((p) => p.name === 'Moon')
  let marriagePointLine = ''
  if (compSun && compMoon) {
    let where: string
    if (moonVaries) {
      const sp = compMoonSpan
        ? midpointSpan([compSun.longitude, compSun.longitude], compMoonSpan)
        : null
      where = sp ? `~ ${spanLabel(sp)}` : `~ ${L('미상', 'unknown')}`
    } else {
      // 사인만 — 도수는 답에 옮기지 않는 소음이다.
      const mp = cyclicMidpoint(compSun.longitude, compMoon.longitude)
      where = zk(signFromLongitude(mp).sign)
    }
    marriagePointLine = L(
      `[Sun-Moon midpoint = ${input.friends ? '' : '결혼점·'}관계 핵점] ${where}`,
      `[Sun-Moon midpoint = ${input.friends ? '' : 'marriage-point / '}relational core] ${where}`
    )
  }

  const out: string[] = []
  out.push(
    L(
      `== Composite (관계 그 자체) — ${pairLabel} ==`,
      `== Composite (relationship entity) — ${pairLabel} ==`
    )
  )
  out.push(`${L('[배치]', '[placement]')} ${placementLine}`)
  if (marriagePointLine) out.push(marriagePointLine)
  if (critical.length) {
    out.push('[CRITICAL · orb≤3°]')
    out.push(...critical.map((c) => c.line))
  }
  if (important.length) {
    out.push('[IMPORTANT · orb≤5°]')
    out.push(...important.slice(0, 8).map((c) => c.line)) // overflow cap
  }
  return out.join('\n')
}
