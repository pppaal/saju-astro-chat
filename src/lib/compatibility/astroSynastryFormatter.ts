/**
 * 점성 시너스트리 라인 포맷.
 *
 * 두 사람의 natal chart (Sun~Pluto + Asc + MC + True Node + ExtraPoints
 * (Chiron/Lilith/Fortune/Vertex) + South Node 계산)를 받아 LLM이 그대로
 * 읽는 한 줄짜리 라인 list를 생성한다. 추가점은 chart.meta(출생 순간·좌표)가 있을 때만
 * 계산된다 — compatAstroFacts 가 toChart(…, { withMeta: true }) 로 싣는다(재감사 CS-5).
 *
 * 시간 *또는* 도시 미상(placeUnreliable)인 사람은 앵글·앵글 파생점(ASC·MC·행운점·버텍스)
 * 이 낀 각, 그 사람 하우스로의 오버레이, 그 사람 ASC 사인을 뺀다(placeMask, 재감사 CS-2).
 *
 * 출력 형식:
 *   Sun in Aquarius Conjunction Sun in Aquarius (Orb: 6°22')
 *   Partner A's Sun in the 4th Partner B's house
 *   Partner B's Sun in the 1st Partner A's house
 *
 * 검증: tests/lib/compatibility/astroSynastryFormatter.test.ts.
 */

import { extendChartWithExtraPoints } from '@/lib/astrology/foundation/extraPoints'
import { calculateSynastry, OVERLAY_POINTS } from '@/lib/astrology/foundation/synastry'
import { SIGN_KO } from '@/lib/astrology/signLabels'
import { PLANET_KO as PLANET_KO_BASE } from '@/lib/calendar-engine/data/planetNames'
import { isPlaceDependentPoint, isPlaceUnreliable } from '@/lib/astrology/foundation/placeMask'
import type { AspectType, Chart, ExtraPoint, PlanetBase } from '@/lib/astrology/foundation/types'
import { findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import { variesOverBirthDay, type MoonDayRange } from '@/lib/destiny/natalMoonRange'

const ASPECT_TITLE: Record<AspectType, string> = {
  conjunction: 'Conjunction',
  opposition: 'Opposition',
  trine: 'Trine',
  square: 'Square',
  sextile: 'Sextile',
  quincunx: 'Quincunx',
  semisextile: 'Semisextile',
  quintile: 'Quintile',
  biquintile: 'Biquintile',
  sesquiquadrate: 'Sesquiquadrate',
}

const PLANET_LABEL: Record<string, string> = {
  Sun: 'Sun',
  Moon: 'Moon',
  Mercury: 'Mercury',
  Venus: 'Venus',
  Mars: 'Mars',
  Jupiter: 'Jupiter',
  Saturn: 'Saturn',
  Uranus: 'Uranus',
  Neptune: 'Neptune',
  Pluto: 'Pluto',
  'True Node': 'Node',
  'South Node': 'S.Node',
  Ascendant: 'Ascendant',
  MC: 'MC',
  Chiron: 'Chiron',
  Lilith: 'Lilith',
  PartOfFortune: 'Fortune',
  Vertex: 'Vertex',
}

// v2: KO planet names + aspect symbols (compat counselor is KO-facing, mirrors
// the destiny layer's compact style). Drops the verbose "in Sign … (Orb: …)".
const PLANET_KO: Record<string, string> = {
  ...PLANET_KO_BASE,
  'True Node': '북교점',
  'South Node': '남교점',
  Ascendant: '상승점',
  MC: '중천점',
  Chiron: '카이런',
  Lilith: '릴리스',
  PartOfFortune: '포춘',
  Vertex: '버텍스',
}
// 5 major + quincunx (150° "조정 필요" — synastry 핵심 신호) 까지 산출.
// 기호(△□☌ 등)는 (a) 사용자 화면에 깨진 □ 박스로 새고 (b) LLM 이 기호→뜻을
// 매번 디코드하다 오역(□를 trine 으로 등)하던 원인 → 데이터에 한국어 뜻을 직접
// 넣는다. 모델은 그대로 자연어로 풀어 쓰기만 하면 됨.
const ASP_SYM: Partial<Record<AspectType, string>> = {
  conjunction: '[결합]',
  opposition: '[대립]',
  trine: '[조화]',
  square: '[긴장]',
  sextile: '[협력]',
  quincunx: '[미세조정]',
}
// EN locale — 한국어 관계어가 영어 응답에 새지 않게.
const ASP_EN: Partial<Record<AspectType, string>> = {
  conjunction: '[conjunction]',
  opposition: '[opposition]',
  trine: '[trine]',
  square: '[square]',
  sextile: '[sextile]',
  quincunx: '[quincunx]',
}
// orb≤5 티어 상한. 12 는 너무 빡빡해 2~4° 의 개인행성 접촉(상승점-토성 합 등)이
// 통째로 잘렸다 — 관계 해석의 실질 신호라 18 로 넓힌다(잘린 나머지는 아래 [참고]
// 줄로 존재를 알린다). 여전히 30+ 줄 sprawl 은 막는다.
const IMPORTANT_TOP = 18
const CRITICAL_TOP = 10 // keep CRITICAL tight; overflow(여전히 orb≤3)은 IMPORTANT로 강등

const SIGNS_KO = [
  '양자리',
  '황소자리',
  '쌍둥이자리',
  '게자리',
  '사자자리',
  '처녀자리',
  '천칭자리',
  '전갈자리',
  '사수자리',
  '염소자리',
  '물병자리',
  '물고기자리',
] as const

const SIGNS_EN = [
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
] as const

// chart.ascendant.sign이 영어로 올 때 한글로. KO-facing 블록에 영어 별자리
// 누출 방지(예: Aquarius → 물병자리). 이미 한글이면 그대로 통과.
const signKo = (s: string | null | undefined) => (s ? (SIGN_KO[s] ?? s) : '?')

const pko = (name: string) => PLANET_KO[name] ?? PLANET_LABEL[name] ?? name

// 개인 행성·앵글 — synastry에서 의미 있는 것. 나머지(목성~명왕성·노드·
// 카이런 등)는 외행성으로, 동세대끼리 거의 동일해 generational 노이즈가 된다.
const PERSONAL_POINTS = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant', 'MC'])
// CRITICAL 승급 기준 점(루미너리·금성·화성·ASC).
const CRITICAL_POINTS = new Set(['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant'])
// 근대 추가점 — 고전 행성/앵글/교점보다 관계 해석 비중이 낮다. 상한 있는 목록에서
// 자리 경쟁 시 한 단계 뒤로 민다(카이런-수성 0.0° 가 달-토성 4.8° 를 밀어내던 문제).
const EXTRA_POINTS = new Set(['Chiron', 'Lilith', 'PartOfFortune', 'Vertex'])
// 한 티어 내리는 점 — 교점·근대 추가점. 이런 점이 낀 각은 CRITICAL 이 될 수 없고(→ IMPORTANT),
// IMPORTANT 감이면 [MINOR] 로 내려간다. 예전엔 '노드 □ 태양 0.1°' · '남교점 □ 태양 0.1°' ·
// '상승점 ☌ 릴리스 0.3°' 가 CRITICAL 맨 위를 차지해, 달-화성 0.5° 같은 관계 핵심 접촉이 뒤로 밀렸다.
const MINOR_POINTS = new Set([...EXTRA_POINTS, 'True Node', 'South Node'])
// MINOR 티어 표시 상한 — 나머지는 수만 알린다.
const MINOR_TOP = 6

/**
 * 관계 해석 무게 순위(작을수록 무겁다) — CRITICAL·IMPORTANT·MINOR 정렬의 1순위(그다음 orb).
 *   0 = 양쪽 다 개인행성·앵글(태양·달·수성·금성·화성·ASC·MC)
 *   1 = 한쪽만 개인행성, 상대는 고전·외행성(목성~명왕성)
 *   2 = 개인행성 + 교점·근대 추가점
 *   3 = 개인행성 없음(외행성끼리·특수점끼리)
 */
function contactRank(a: string, b: string): number {
  const pa = PERSONAL_POINTS.has(a)
  const pb = PERSONAL_POINTS.has(b)
  if (!pa && !pb) return 3
  if (MINOR_POINTS.has(a) || MINOR_POINTS.has(b)) return 2
  return pa && pb ? 0 : 1
}

/** 한 티어 내리는 각 — 교점·근대 추가점이 끼었거나, 양쪽 다 개인행성이 아닌(외행성끼리) 각. */
const isDemoted = (a: string, b: string) =>
  MINOR_POINTS.has(a) || MINOR_POINTS.has(b) || (!PERSONAL_POINTS.has(a) && !PERSONAL_POINTS.has(b))

function extraToPlanet(name: string, ep: ExtraPoint | undefined): PlanetBase | null {
  if (!ep) return null
  return {
    name,
    longitude: ep.longitude,
    sign: ep.sign,
    degree: ep.degree,
    minute: ep.minute,
    formatted: ep.formatted,
    house: ep.house,
    retrograde: false,
  }
}

/**
 * natal chart에 ExtraPoints(Chiron/Lilith/Fortune/Vertex) + South Node를
 * planets[]에 흡수시킨 확장 chart 반환. calculateSynastry는 PlanetBase[]만
 * 보므로 이렇게 합쳐야 모든 포인트가 cross에 잡힌다.
 */
function expandChart(chart: Chart, latitude: number, longitude: number): Chart {
  const jdUT = chart.meta?.jdUT
  if (jdUT == null) return chart

  const extras: PlanetBase[] = []
  try {
    const ex = extendChartWithExtraPoints(chart, jdUT, latitude, longitude)
    const chiron = extraToPlanet('Chiron', ex.chiron)
    const lilith = extraToPlanet('Lilith', ex.lilith)
    const fortune = extraToPlanet('PartOfFortune', ex.partOfFortune)
    const vertex = extraToPlanet('Vertex', ex.vertex)
    for (const ep of [chiron, lilith, fortune, vertex]) if (ep) extras.push(ep)
  } catch {
    // ExtraPoints 실패 시 본체만으로 진행
  }

  // South Node = True Node + 180°
  const trueNode = chart.planets.find((p) => p.name === 'True Node')
  if (trueNode) {
    const southLon = (trueNode.longitude + 180) % 360
    const signIdx = Math.floor(southLon / 30)
    extras.push({
      name: 'South Node',
      longitude: southLon,
      sign: SIGNS_KO[signIdx] as PlanetBase['sign'],
      degree: Math.floor(southLon - signIdx * 30),
      minute: 0,
      formatted: '',
      house: 0,
      retrograde: false,
    })
  }

  return { ...chart, planets: [...chart.planets, ...extras] }
}

export interface AstroSynastryInput {
  chartA: Chart
  chartB: Chart
  latA: number
  lonA: number
  latB: number
  lonB: number
  /** A/B 실명. 있으면 행성 소유(누구의 달·화성인지)를 이름에 고정한다. */
  nameA?: string | null
  nameB?: string | null
  /**
   * 출생 시각 미상 플래그. true 면 그 사람의 ASC/MC/하우스는 정오 앵커의 날조값이라
   * synastry 에서 제외한다(앵글·행운점·버텍스 aspect · 그 사람 하우스로의 overlay · ASC 표시).
   * Moon 등 행성 경도는 시각 미상이어도 [Meta] 룰상 인용 허용이라 유지.
   */
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /**
   * 출생 도시 미상 플래그(좌표 = 출생 타임존 기준점). 시간 미상과 같은 마스크 — 기준점은
   * 실제 출생지와 수백 km 떨어질 수 있어 ASC·MC·하우스가 날조다(재감사 CS-2).
   */
  cityUnknownA?: boolean
  cityUnknownB?: boolean
  /**
   * 출생시각 미상 쪽 달의 출생일 하루 범위(00:00–23:59, compatAstroFacts). 주어지면 그 쪽 달이 낀
   * aspect 는 정오 앵커 orb 대신 하루 범위의 orb 구간('0.3–9.8°')으로, 하우스 오버레이는 양 끝
   * 하우스('6H..7H')로 싣는다(critic gap 4). 미상 쪽의 다른 빠른 점(하루 ≥0.5°)은 '~' 를 단다.
   */
  moonRangeA?: MoonDayRange | null
  moonRangeB?: MoonDayRange | null
  /** 출력 언어. 'en' 이면 한국어 라벨이 영어 응답에 새지 않게 영어로 렌더. 기본 'ko'. */
  lang?: 'ko' | 'en'
}

/** 시너스트리 aspect 종류·각·허용 orb — calculateSynastry(findAspectBetween) 와 같은 표. */
const RANGE_ASPECTS: ReadonlyArray<readonly [AspectType, number, number]> = [
  ['conjunction', 0, 8],
  ['sextile', 60, 5],
  ['square', 90, 7],
  ['trine', 120, 7],
  ['opposition', 180, 8],
  ['quincunx', 150, 3],
]
/** 표시 orb 상한(IMPORTANT 티어와 같음). */
const RANGE_SHOW_MAX = 5

/** [lo, hi] 황경 구간(hi ≥ lo, 펼친 값). 고정점이면 lo = hi. */
type LonSpan = readonly [number, number]

/** 출생일 하루 동안의 점 위치 구간 — 달은 범위, 빠른 점은 정오 ± 속도/2, 나머지는 한 점. */
function spanOf(p: PlanetBase, unknown: boolean, moon: MoonDayRange | null | undefined): LonSpan {
  if (unknown && p.name === 'Moon' && moon) {
    const lo = moon.start.longitude
    return [lo, lo + ((((moon.end.longitude - lo) % 360) + 360) % 360)]
  }
  if (unknown && variesOverBirthDay(p.name, p.speed)) {
    const h = Math.abs(p.speed ?? 0) / 2
    return [p.longitude - h, p.longitude + h]
  }
  return [p.longitude, p.longitude]
}

/** 두 구간 사이 분리각이 지나는 동안 aspect orb 의 [최소, 최대] — 0.05° 표본(출력은 0.1° 단위). */
function orbRange(a: LonSpan, b: LonSpan, angle: number): [number, number] {
  const s0 = a[0] - b[1]
  const s1 = a[1] - b[0]
  const steps = Math.max(1, Math.ceil((s1 - s0) / 0.05))
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i <= steps; i++) {
    const sep = s0 + ((s1 - s0) * i) / steps
    const d = Math.abs((((sep % 360) + 540) % 360) - 180)
    const orb = Math.abs(d - angle)
    if (orb < min) min = orb
    if (orb > max) max = orb
  }
  return [min, max]
}

/** 구간이 지나는 하우스 — 처음·끝이 다르면 '6H..7H'. */
function houseSpan(span: LonSpan, chart: Chart): number[] {
  const out: number[] = []
  const steps = Math.max(1, Math.ceil((span[1] - span[0]) / 0.25))
  for (let i = 0; i <= steps; i++) {
    const lon = (((span[0] + ((span[1] - span[0]) * i) / steps) % 360) + 360) % 360
    const h = findHouseForLongitude(lon, chart.houses)
    if (h > 0 && out[out.length - 1] !== h) out.push(h)
  }
  return out
}

/**
 * 점성 synastry 라인 list를 한 string으로 반환 (LLM 직접 injection용).
 * 입력 chart가 비어 있으면 빈 string.
 */
export function formatAstroSynastry(input: AstroSynastryInput): string {
  if (!input.chartA || !input.chartB) return ''

  const chartA = expandChart(input.chartA, input.latA, input.lonA)
  const chartB = expandChart(input.chartB, input.latB, input.lonB)
  const synastry = calculateSynastry({ chartA, chartB })
  // 시간 또는 도시 미상 → 그 사람의 앵글·하우스는 날조(placeMask 단일 판정).
  const maskA = isPlaceUnreliable({
    timeUnknown: input.timeUnknownA,
    cityUnknown: input.cityUnknownA,
  })
  const maskB = isPlaceUnreliable({
    timeUnknown: input.timeUnknownB,
    cityUnknown: input.cityUnknownB,
  })

  // 행성 소유를 이름에 고정한다. 예전 aspect 줄은 "Moon Square Mars"처럼
  // 누구의 달·화성인지 라벨이 아예 없어서, 모델이 소유·방향을 멋대로
  // 추측(상대방 것이라 단정)하는 사고가 났다. from=A, to=B로 명시한다.
  const nmA = (input.nameA || '').trim()
  const nmB = (input.nameB || '').trim()
  const labelA = nmA ? `A(${nmA})` : 'A'
  const labelB = nmB ? `B(${nmB})` : 'B'

  // EN 렌더 헬퍼 — lang==='en' 이면 한국어 라벨을 영어로. KO 출력은 byte 동일.
  const en = input.lang === 'en'
  const L = (ko: string, e: string) => (en ? e : ko)
  const pk = (name: string) => (en ? (PLANET_LABEL[name] ?? PLANET_KO[name] ?? name) : pko(name))
  const aspD = (t: AspectType) =>
    en ? (ASP_EN[t] ?? ASPECT_TITLE[t] ?? t) : (ASP_SYM[t] ?? ASPECT_TITLE[t] ?? t)
  // EN 별자리 — 한글 별자리(물병자리)면 영어로, 영어면 그대로.
  const signD = (s: string | null | undefined) => {
    if (!en) return signKo(s)
    if (!s) return '?'
    const idx = SIGNS_KO.indexOf(s as (typeof SIGNS_KO)[number])
    return idx >= 0 ? SIGNS_EN[idx] : s
  }

  // 출생시각 미상 쪽 점 — 달은 하루 범위(orb 구간 줄), 하루 ≥0.5° 움직이는 점은 '~'(정오 orb 근사).
  const unknownA = !!input.timeUnknownA
  const unknownB = !!input.timeUnknownB
  const speedA = new Map(chartA.planets.map((p) => [p.name, p.speed]))
  const speedB = new Map(chartB.planets.map((p) => [p.name, p.speed]))
  const tilde = (unknown: boolean, name: string, speeds: Map<string, number | undefined>) =>
    unknown && variesOverBirthDay(name, speeds.get(name)) ? '~' : ''
  const ptA = (name: string) => `${tilde(unknownA, name, speedA)}${pk(name)}`
  const ptB = (name: string) => `${tilde(unknownB, name, speedB)}${pk(name)}`

  // v2 compact: "A 금성 △ B 명왕성 0.5°" (owner-tagged, symbol, decimal orb)
  const aspLine = (asp: (typeof synastry.aspects)[number]): string =>
    `${labelA} ${ptA(asp.from.name)} ${aspD(asp.type)} ${labelB} ${ptB(asp.to.name)} ${asp.orb.toFixed(1)}°`

  // aspect를 티어로 분류 + generational 컨정션 묶음 + orb>5° 노이즈 drop
  type AspCand = { line: string; orb: number; personal: boolean; rank: number }
  const critical: AspCand[] = []
  const important: AspCand[] = []
  const minor: AspCand[] = []
  /** 본래 티어(CRITICAL/IMPORTANT)에 넣되, 교점·추가점·외행성끼리면 한 티어 아래로. */
  const place = (c: AspCand, isCritical: boolean, demoted: boolean) =>
    (isCritical ? (demoted ? important : critical) : demoted ? minor : important).push(c)
  // 남교점은 늘 북교점의 정반대 — 북교점 각이 있으면 같은 상대 점·같은 orb 의 남교점 각은 같은
  // 사실의 거울이라 싣지 않는다('노드 □ 태양 0.1°' 와 '남교점 □ 태양 0.1°' 가 둘 다 실리던 중복).
  const nodeKeys = new Set<string>()
  for (const asp of synastry.aspects) {
    if (asp.from.name === 'True Node') nodeKeys.add(`A>${asp.to.name}>${asp.orb.toFixed(1)}`)
    if (asp.to.name === 'True Node') nodeKeys.add(`B>${asp.from.name}>${asp.orb.toFixed(1)}`)
  }
  const mirrorsNode = (asp: (typeof synastry.aspects)[number]) =>
    (asp.from.name === 'South Node' && nodeKeys.has(`A>${asp.to.name}>${asp.orb.toFixed(1)}`)) ||
    (asp.to.name === 'South Node' && nodeKeys.has(`B>${asp.from.name}>${asp.orb.toFixed(1)}`))
  const generationalNames = new Set<string>()
  let generationalCount = 0
  for (const asp of synastry.aspects) {
    if (mirrorsNode(asp)) continue
    // 미상인 쪽의 앵글·앵글 파생점(ASC/MC/행운점/버텍스)이 낀 aspect 는 날조라 제외
    // (from=A, to=B). 상대(앎) 쪽 앵글에 닿는 미상 쪽 행성 각은 유효하다.
    if (maskA && isPlaceDependentPoint(asp.from.name)) continue
    if (maskB && isPlaceDependentPoint(asp.to.name)) continue
    // 시간 미상 쪽 달 — 정오 앵커 orb 는 시각에 따라 0–7° 어디든 된다. 아래 범위 줄이 대신한다.
    if (unknownA && input.moonRangeA && asp.from.name === 'Moon') continue
    if (unknownB && input.moonRangeB && asp.to.name === 'Moon') continue
    const fromP = PERSONAL_POINTS.has(asp.from.name)
    const toP = PERSONAL_POINTS.has(asp.to.name)
    // 외행성↔외행성 컨정션 = 동세대 노이즈 → 묶어서 요약 1줄
    if (asp.type === 'conjunction' && !fromP && !toP) {
      generationalCount++
      generationalNames.add(pk(asp.from.name))
      generationalNames.add(pk(asp.to.name))
      continue
    }
    // strict orb≤5 cap (the old luminary exception let 6-7° lines through)
    if (asp.orb > 5) continue
    const isCritical =
      (CRITICAL_POINTS.has(asp.from.name) || CRITICAL_POINTS.has(asp.to.name)) && asp.orb <= 3
    // personal = 관계 해석의 무게가 실리는 점(개인행성·앵글)이 한쪽이라도 걸린 각.
    const personal = PERSONAL_POINTS.has(asp.from.name) || PERSONAL_POINTS.has(asp.to.name)
    place(
      { line: aspLine(asp), orb: asp.orb, personal, rank: contactRank(asp.from.name, asp.to.name) },
      isCritical,
      isDemoted(asp.from.name, asp.to.name)
    )
  }
  // 시간 미상 쪽 달의 범위 줄 — 'A ~Moon [opposition] B Ascendant 0.3–9.8°'. 하루 중 최소 orb 가
  // 표시 상한 안이면 싣고, 티어·정렬도 최소 orb 로 정한다. 양쪽 다 미상이면 달-달은 한 번(A 쪽).
  const rangeRows = (
    side: 'A' | 'B',
    moon: PlanetBase,
    others: PlanetBase[],
    moonSpan: LonSpan,
    otherUnknown: boolean,
    otherMoon: MoonDayRange | null | undefined,
    otherMask: boolean
  ) => {
    for (const o of others) {
      if (otherMask && isPlaceDependentPoint(o.name)) continue
      if (side === 'B' && o.name === 'Moon' && unknownA && input.moonRangeA) continue
      const oSpan = spanOf(o, otherUnknown, otherMoon)
      for (const [type, angle, limit] of RANGE_ASPECTS) {
        const [min, max] = orbRange(moonSpan, oSpan, angle)
        if (min > Math.min(limit, RANGE_SHOW_MAX)) continue
        const mo = `~${pk('Moon')}`
        const other = side === 'A' ? ptB(o.name) : ptA(o.name)
        const oName = o.name === 'Moon' && otherUnknown ? `~${pk('Moon')}` : other
        const orbTxt = `${min.toFixed(1)}–${max.toFixed(1)}°`
        const line =
          side === 'A'
            ? `${labelA} ${mo} ${aspD(type)} ${labelB} ${oName} ${orbTxt}`
            : `${labelA} ${oName} ${aspD(type)} ${labelB} ${mo} ${orbTxt}`
        place(
          { line, orb: min, personal: true, rank: contactRank('Moon', o.name) },
          min <= 3,
          MINOR_POINTS.has(o.name)
        )
      }
    }
  }
  const allA = [...chartA.planets, chartA.ascendant, chartA.mc].filter(Boolean) as PlanetBase[]
  const allB = [...chartB.planets, chartB.ascendant, chartB.mc].filter(Boolean) as PlanetBase[]
  const moonA = chartA.planets.find((p) => p.name === 'Moon')
  const moonB = chartB.planets.find((p) => p.name === 'Moon')
  if (unknownA && input.moonRangeA && moonA)
    rangeRows(
      'A',
      moonA,
      allB,
      spanOf(moonA, true, input.moonRangeA),
      unknownB,
      input.moonRangeB,
      maskB
    )
  if (unknownB && input.moonRangeB && moonB)
    rangeRows(
      'B',
      moonB,
      allA,
      spanOf(moonB, true, input.moonRangeB),
      unknownA,
      input.moonRangeA,
      maskA
    )

  // 상한이 있는 목록이므로 *정렬이 곧 취사선택*이다. 예전엔 orb 만으로 정렬해
  // "1.5° 외행성↔외행성"이 "2.7° 상승점-토성 합"을 밀어냈다 — 오차는 작아도 관계
  // 해석에는 후자가 훨씬 무겁다. 세 티어 모두 무게 순위(contactRank)를 먼저, 그 안에서
  // orb 오름차순으로 둔다(같은 줄 수로 개인행성 포착이 늘어난다).
  const byWeight = (a: AspCand, b: AspCand) => a.rank - b.rank || a.orb - b.orb
  critical.sort(byWeight)
  // CRITICAL이 14줄까지 늘어 "반드시 해석" 무게가 흐려짐 → 타이트 상위 10만
  // CRITICAL로 두고, 넘치는 건(여전히 orb≤3) 버리지 않고 IMPORTANT로 강등.
  const criticalShown = critical.slice(0, CRITICAL_TOP)
  important.push(...critical.slice(CRITICAL_TOP))
  important.sort(byWeight)
  const importantShown = important.slice(0, IMPORTANT_TOP)
  minor.sort(byWeight)
  const minorShown = minor.slice(0, MINOR_TOP)
  // 상한으로 잘린 나머지 — *조용히 버리지 않는다*. 안내가 없으면 모델이 목록을
  // 전부로 믿고 "그런 접촉은 없다"고 단정한다(하우스 오버레이에서 실제로 났던 사고).
  const omitted = [...important.slice(IMPORTANT_TOP), ...minor.slice(MINOR_TOP)]

  // House overlay — 정통 점성 궁합의 핵심. "A 의 금성이 B 의 7번 하우스
  // (배우자궁) 에 떨어짐 = 결혼 매력" 식 절대적 신호. 이전 구현은 "양쪽
  // 차이점만" 출력해서 본질을 놓침. 어느 행성이 상대의 어느 하우스에 떨어지는지만
  // 원자료로 싣는다 — 하우스 의미 풀이(일·습관 등)는 모델이 안다(토큰 절약, 해석 X).
  //
  // 실을 포인트는 OVERLAY_POINTS(SSOT). 예전엔 개인 행성 5개만 남겼는데, 그건
  // *애스펙트*용 동세대-노이즈 논리를 오버레이에 잘못 복붙한 것이었다. 하우스는
  // 상대의 출생 시각이 정하므로 동세대 공통이 아니다 — 자세한 근거는 상수 주석.
  const overlayLinesAtoB: string[] = []
  const overlayLinesBtoA: string[] = []
  // 교점·카이런 오버레이 — 각처럼 한 티어 내려 IMPORTANT 로 따로 싣는다.
  const overlayMinor: string[] = []
  const pushOverlay = (into: string[], planet: string, line: string) =>
    (MINOR_POINTS.has(planet) ? overlayMinor : into).push(line)
  // overlay A→B 는 B 의 하우스 경계가 필요 → B 시간·도시 미상이면 통째 제외.
  // 시간 미상 쪽 행성은 출생일 하루 범위의 양 끝 하우스 — 커스프를 넘으면 '6H..7H'(critic gap 4).
  const overlayHouses = (
    name: string,
    inHouse: number,
    from: Chart,
    unknown: boolean,
    moon: MoonDayRange | null | undefined,
    into: Chart
  ): { mark: string; houses: number[] } => {
    const p = from.planets.find((x) => x.name === name)
    if (!unknown || !p || !(name === 'Moon' ? moon : variesOverBirthDay(name, p.speed)))
      return { mark: '', houses: [inHouse] }
    const hs = houseSpan(spanOf(p, true, moon), into)
    return { mark: '~', houses: hs.length ? hs : [inHouse] }
  }
  const overlayLine = (
    ownerLabel: string,
    name: string,
    hostLabel: string,
    oh: { mark: string; houses: number[] }
  ) => {
    const hs = oh.houses
    const first = hs[0]
    const last = hs[hs.length - 1]
    const where = first === last ? `${first}H` : `${first}H..${last}H`
    return `${ownerLabel} ${oh.mark}${pk(name)} → ${hostLabel} ${where}`
  }
  if (!maskB) {
    for (const o of synastry.houseOverlaysAtoB) {
      if (!OVERLAY_POINTS.has(o.planet)) continue
      const oh = overlayHouses(o.planet, o.inHouse, chartA, unknownA, input.moonRangeA, chartB)
      pushOverlay(overlayLinesAtoB, o.planet, overlayLine(labelA, o.planet, labelB, oh))
    }
  }
  // overlay B→A 는 A 의 하우스가 필요 → A 시간·도시 미상이면 제외.
  if (!maskA) {
    for (const o of synastry.houseOverlaysBtoA) {
      if (!OVERLAY_POINTS.has(o.planet)) continue
      const oh = overlayHouses(o.planet, o.inHouse, chartB, unknownB, input.moonRangeB, chartA)
      pushOverlay(overlayLinesBtoA, o.planet, overlayLine(labelB, o.planet, labelA, oh))
    }
  }
  // ASC 는 시각·장소 의존 → 미상인 쪽은 '미상'으로 표기(날조 별자리 노출 금지).
  const ascA = maskA ? L('미상', 'unknown') : signD(chartA.ascendant?.sign)
  const ascB = maskB ? L('미상', 'unknown') : signD(chartB.ascendant?.sign)
  const ascLine = `${L('상승점', 'ASC')} ${labelA} ${ascA} / ${labelB} ${ascB}`

  const out: string[] = [L('== 시너스트리 (점성 cross) ==', '== Synastry (astrology cross) ==')]
  out.push(
    L(
      `[고정] A = ${nmA || 'A'} · B = ${nmB || 'B'} (각 줄: A행성 [관계어] B행성 오차°${unknownA || unknownB ? ' · ~ = 시간 미상 쪽 하루 범위' : ''})`,
      `[FIXED] A = ${nmA || 'A'} · B = ${nmB || 'B'} (each line: A-planet [aspect] B-planet orb°${unknownA || unknownB ? ' · ~ = birth-day range of the time-unknown side' : ''})`
    )
  )
  if (criticalShown.length) {
    out.push(L('[CRITICAL · 개인행성 cross orb≤3°]', '[CRITICAL · personal-planet cross orb≤3°]'))
    out.push(criticalShown.map((c) => c.line).join('\n'))
  }
  if (importantShown.length) {
    out.push(`[IMPORTANT · orb≤5°]`)
    out.push(importantShown.map((c) => c.line).join('\n'))
  }
  if (minorShown.length) {
    out.push(
      L(
        '[MINOR · 교점·특수점·외행성끼리, orb≤5° — 비중 낮음]',
        '[MINOR · nodes, special points, outer pairs, orb≤5° — low weight]'
      )
    )
    out.push(minorShown.map((c) => c.line).join('\n'))
  }
  // 상한 초과분 고지 — 조용히 버리면 모델이 "그런 접촉은 없다"고 단정한다.
  // 정렬이 개인행성 우선이므로 생략분은 대부분 특수점·외행성 조합(비중 낮음)이다.
  // 그 사실까지 밝혀야 모델이 "중요한 게 잘렸나?" 로 과민반응하지도 않는다.
  if (omitted.length > 0) {
    const omittedPersonal = omitted.filter((c) => c.personal).length
    const detail =
      omittedPersonal > 0
        ? L(
            `그중 개인행성 관련 ${omittedPersonal}건`,
            `${omittedPersonal} of them involve personal points`
          )
        : L('전부 특수점·외행성 조합(비중 낮음)', 'all are outer/special-point pairs (low weight)')
    out.push(
      L(
        `[참고] 표시 상한으로 ${omitted.length}건 생략 — ${detail}. 목록에 없다고 "그런 접촉은 없다"고 단정하지 말 것`,
        `[NOTE] ${omitted.length} more aspects omitted by display cap — ${detail}. Do NOT conclude such a contact is absent merely because it is not listed`
      )
    )
  }
  if (generationalCount > 0) {
    out.push(
      L(
        `[참고] 외행성 동세대 ${generationalCount}건 (${[...generationalNames].join('·')}) — 비중 낮음`,
        `[NOTE] outer-planet generational ${generationalCount} (${[...generationalNames].join('·')}) — low weight`
      )
    )
  }
  // House overlay — 정통 점성 궁합 핵심: A 의 Venus → B 7H = 결혼 매력.
  if (overlayLinesAtoB.length || overlayLinesBtoA.length) {
    out.push(`[CRITICAL · House overlay] ${ascLine}`)
    out.push(...overlayLinesAtoB)
    out.push(...overlayLinesBtoA)
  }
  if (overlayMinor.length) {
    out.push(
      L('[IMPORTANT · House overlay: 교점·카이런]', '[IMPORTANT · House overlay: Node, Chiron]')
    )
    out.push(...overlayMinor)
  }

  return out.join('\n')
}
