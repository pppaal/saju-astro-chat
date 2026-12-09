/**
 * 일·월식 줄의 원자료(A6) — 운명상담사(astroSelfFormatter 의 식 블록)와 궁합 Timing(C5)이 같은
 * 창·같은 접촉 규칙을 쓴다.
 *
 *  - 창: 오늘(now 의 tz 날짜)부터 12개월(끝 배타), 최대 5개 — getEclipsesBetween 에 명시 날짜만
 *    넘긴다(getUpcomingEclipses 의 시계 기본값을 쓰지 않는다). 날짜 = 정점 순간의 tz 민용 날짜.
 *  - 접촉: findEclipseImpact(≤3°) 중 — placeUnreliable 이면 앵글·앵글 파생점 접촉과 식점 하우스
 *    없음, 남교점 없음(북교점의 거울), 출생시각 미상이면 달 접촉 없음(하루 ~13°)·빠른 점은 '~'.
 * 판정 없음 — 각·orb 만.
 */
import { extendChartWithExtraPoints } from '@/lib/astrology/foundation/extraPoints'
import {
  findEclipseImpact,
  getEclipsesBetween,
  type Eclipse,
} from '@/lib/astrology/foundation/eclipses'
import { findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import { isPlaceDependentPoint } from '@/lib/astrology/foundation/placeMask'
import type { Chart, ExtraPoint, PlanetBase } from '@/lib/astrology/foundation/types'
import { variesOverBirthDay } from '@/lib/destiny/natalMoonRange'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { timingLabels } from '@/lib/destiny/astroSlim'

type Locale = 'ko' | 'en'

const DAY_MS = 86_400_000
/** 일·월식 창 안에서 싣는 최대 개수 — 12개월엔 보통 4개, 많으면 5개(B2). */
export const ECLIPSE_CAP = 5
export const ECLIPSE_ORB = 3.0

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
 * 차트 + 추가점(카이런·릴리스·행운점·버텍스) + 남교점 — 출생 순간(meta.jdUT)이 있는 차트만
 * 추가점을 얻는다. formatAstroSelf 가 모든 블록에 쓰는 확장과 같다.
 */
export function expandChartWithPoints(chart: Chart, latitude: number, longitude: number): Chart {
  const jdUT = chart.meta?.jdUT
  if (jdUT == null) return chart

  const extras: PlanetBase[] = []
  try {
    const ex = extendChartWithExtraPoints(chart, jdUT, latitude, longitude)
    for (const ep of [
      extraToPlanet('Chiron', ex.chiron),
      extraToPlanet('Lilith', ex.lilith),
      extraToPlanet('PartOfFortune', ex.partOfFortune),
      extraToPlanet('Vertex', ex.vertex),
    ])
      if (ep) extras.push(ep)
  } catch {
    /* skip */
  }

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

export interface EclipseInWindow {
  e: Eclipse
  /** 정점 순간의 tz 민용 날짜. */
  day: string
}

/** 'YYYY-MM-DD' 의 12개월 뒤 같은 월·일(문자열 비교용 배타 끝). */
function plusTwelveMonths(ymd: string): string {
  return `${Number(ymd.slice(0, 4)) + 1}${ymd.slice(4)}`
}

/** now 의 tz 날짜부터 12개월(끝 배타) 안의 일·월식, 최대 ECLIPSE_CAP 개(정점 순). */
export function eclipseWindow(now: Date, timeZone: string): EclipseInWindow[] {
  const today = ymdInTz(now, timeZone)
  const until = plusTwelveMonths(today)
  // 하루씩 여유를 두고 넓게 가져온 뒤 tz 날짜로 창을 가른다.
  return getEclipsesBetween(
    new Date(now.getTime() - 2 * DAY_MS),
    new Date(now.getTime() + 368 * DAY_MS)
  )
    .map((e) => ({ e, day: e.peakUtc ? ymdInTz(e.peakUtc, timeZone) : e.date }))
    .filter(({ day }) => day >= today && day < until)
    .slice(0, ECLIPSE_CAP)
}

export interface EclipseContact {
  aspect: 'conjunction' | 'opposition' | 'square'
  /** 엔진 이름(True Node · PartOfFortune · Ascendant …). */
  point: string
  /** 출생시각 미상 + 하루 ≥0.5° — orb 는 정오 값 기준 근사. */
  varies: boolean
  orb: number
}

/**
 * 식마다 본명 접촉(≤orb) — 마스크 규칙은 머리말. chart 는 expandChartWithPoints 로 확장된 것.
 * 결과 순서는 findEclipseImpact 그대로(점 순서).
 */
export function eclipseContacts(
  chart: Chart,
  eclipses: Eclipse[],
  opts: { placeUnreliable: boolean; timeUnknown: boolean; orb?: number }
): Map<Eclipse, EclipseContact[]> {
  const speedOf = new Map(chart.planets.map((p) => [p.name, p.speed]))
  const out = new Map<Eclipse, EclipseContact[]>(eclipses.map((e) => [e, []]))
  for (const imp of findEclipseImpact(chart, eclipses, opts.orb ?? ECLIPSE_ORB)) {
    if (opts.placeUnreliable && isPlaceDependentPoint(imp.affectedPoint)) continue
    if (imp.affectedPoint === 'South Node') continue
    if (opts.timeUnknown && imp.affectedPoint === 'Moon') continue
    out.get(imp.eclipse)?.push({
      aspect: imp.aspectType,
      point: imp.affectedPoint,
      varies:
        opts.timeUnknown && variesOverBirthDay(imp.affectedPoint, speedOf.get(imp.affectedPoint)),
      orb: imp.orb,
    })
  }
  return out
}

/** 식점이 떨어지는 본인 하우스 — placeUnreliable 이거나 미매칭이면 0(싣지 않음). */
export function eclipseHouseOf(e: Eclipse, chart: Chart, placeUnreliable: boolean): number {
  return placeUnreliable ? 0 : findHouseForLongitude(e.longitude, chart.houses)
}

/** 엔진 종류 이름(빠지면 일식 partial · 월식 penumbral). */
export function eclipseKindOf(e: Eclipse): string {
  return e.kind ?? (e.type === 'solar' ? 'partial' : 'penumbral')
}

const ECL_KIND_KO: Record<string, string> = {
  'solar|total': '개기일식',
  'solar|annular': '금환일식',
  'solar|partial': '부분일식',
  'solar|hybrid': '혼성일식',
  'lunar|total': '개기월식',
  'lunar|partial': '부분월식',
  'lunar|penumbral': '반영월식',
}

/** 'annular solar' / '금환일식'. */
export function eclipseKindLabel(e: Eclipse, locale: Locale): string {
  const kind = eclipseKindOf(e)
  return locale === 'ko'
    ? (ECL_KIND_KO[`${e.type}|${kind}`] ?? (e.type === 'solar' ? '일식' : '월식'))
    : `${kind} ${e.type}`
}

const SHORT_POINT: Record<string, string> = {
  'True Node': 'Node',
  'Mean Node': 'Node',
  PartOfFortune: 'Fortune',
}

/** 접촉 한 개 — 'Pluto [square] 1.95°' / '~Sun [opposition] 1.88°' (운명상담사 식 줄과 같은 표기). */
export function formatEclipseContact(c: EclipseContact, locale: Locale): string {
  const name = timingLabels.point(SHORT_POINT[c.point] ?? c.point, locale)
  return `${c.varies ? '~' : ''}${name} ${timingLabels.aspect(c.aspect, locale)} ${c.orb.toFixed(2)}°`
}
