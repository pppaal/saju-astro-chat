/**
 * 달력의 하루 기준(date basis, 오너 옵션 D) — 서버 쪽 해석. 순수 함수(요청 객체 · 시계를 읽지 않는다).
 *
 *   하루를 세는 존 = 보는 사람이 'birth' 를 골랐으면 태어난 곳,
 *                    아니면 지금 있는 곳: dp_tz 쿠키 → x-vercel-ip-timezone → 태어난 곳.
 *
 * 본명(사주 기둥 · 점성 차트 · 회귀 · 진행 · 프로펙션 · ZR · 대운 생일)은 언제나 태어난 곳이다.
 *
 * 검사: 쿠키 · 헤더 · 쿼리는 모두 보는 사람이 바꿀 수 있는 값이라, 캐시 키 · 엔진에 넣기 전에
 * strictIanaZone 으로 거른다 — tzdata 의 존 이름(또는 그 링크)이거나 런타임 Intl 목록에 정확히 있는
 * 이름만 통과하고, 링크는 정식 이름으로 바꾼다('US/Pacific' → 'America/Los_Angeles'). 대소문자가
 * 다르거나('america/los_angeles') 오프셋('+05:00') · 긴 값 · 이상한 글자는 버린다.
 * 'UTC' · 'Etc/*' 도 버린다 — 시진 · 행성시를 셀 도시 좌표가 없고, 지문 방지 브라우저가 실제 위치
 * 대신 UTC 를 내기 때문이다(그러면 IP 존 → 태어난 곳으로 간다).
 */

import { ZONE_LINKS, ZONE_REFERENCE_POINTS } from '@/lib/saju/zoneReference.generated'
import { isValidTimeZone } from './timezone'
import { parseDayBasis, type DayBasis } from './dayBasisShared'

export {
  VIEWER_TZ_COOKIE,
  DAY_BASIS_COOKIE,
  DAY_BASIS_COOKIE_MAX_AGE,
  parseDayBasis,
  type DayBasis,
} from './dayBasisShared'

/** IANA 이름 모양 — 'UTC' · 'Area/City' · 'Area/Sub/City'. 콜론 · 공백 · 점 · 앞 기호 없음. */
const IANA_SHAPE = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/
const MAX_ZONE_LENGTH = 64

let runtimeZones: ReadonlySet<string> | null = null
/** 런타임 Intl 이 아는 IANA 이름(정식 목록). 한 번만 읽는다. */
function runtimeZoneSet(): ReadonlySet<string> {
  if (runtimeZones) return runtimeZones
  let list: string[] = []
  try {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (k: string) => string[] }
    list = intl.supportedValuesOf?.('timeZone') ?? []
  } catch {
    list = []
  }
  runtimeZones = new Set(list)
  return runtimeZones
}

/**
 * 보는 사람이 보낸 타임존 → 검사를 통과한 정식 IANA 이름, 아니면 null.
 * 링크(별칭)는 tzdata 정식 이름으로 바꾼다 — 같은 곳이 두 캐시 행으로 갈라지지 않게.
 */
export function strictIanaZone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  if (raw.length === 0 || raw.length > MAX_ZONE_LENGTH) return null
  if (!IANA_SHAPE.test(raw)) return null
  const canonical = ZONE_REFERENCE_POINTS[raw]
    ? raw
    : (ZONE_LINKS[raw] ?? (runtimeZoneSet().has(raw) ? raw : null))
  if (!canonical || !isValidTimeZone(canonical)) return null
  return canonical
}

let aliasesByZone: Map<string, string[]> | null = null
/**
 * 정식 존의 옛 이름(tzdata 링크) — 'Asia/Kolkata' → ['Asia/Calcutta']. 브라우저가 옛 이름을 내도
 * (Chrome 의 'Asia/Calcutta' · 'America/Indianapolis' · 'Europe/Kiev') 클라이언트가 서버의 정식
 * 이름과 같은 곳으로 알아보게(쓸데없는 새로 받기 방지). 한 번만 만든다.
 */
export function zoneAliases(zone: string): string[] {
  if (!aliasesByZone) {
    aliasesByZone = new Map()
    for (const [link, target] of Object.entries(ZONE_LINKS)) {
      // 브라우저는 '지역/도시' 이름만 낸다 — 'ROK' · 'US/Pacific' 같은 옛 약칭은 뺀다.
      if (!/^[A-Z][A-Za-z_-]+\/[A-Z]/.test(link) || link.startsWith('US/')) continue
      const xs = aliasesByZone.get(target)
      if (xs) xs.push(link)
      else aliasesByZone.set(target, [link])
    }
  }
  return aliasesByZone.get(zone) ?? []
}

/** 두 존이 같은 곳인가 — 링크를 정식 이름으로 바꿔 비교(검사에 걸리는 이름은 글자 그대로). */
export function sameZone(a: string, b: string): boolean {
  return (strictIanaZone(a) ?? a) === (strictIanaZone(b) ?? b)
}

export interface DayZoneInput {
  /** 출생지 존(본명 · 출생 입력의 IANA). */
  birthZone: string
  /** dp_tz 쿠키(브라우저 Intl). 검사 전 날것. */
  cookieZone?: string | null
  /** x-vercel-ip-timezone 헤더(IP 추정). 검사 전 날것. */
  headerZone?: string | null
  /** dp_basis 쿠키. 정확히 'birth' 일 때만 태어난 곳. */
  basisCookie?: string | null
}

export interface DayZone {
  /** 하루를 세는 존 — 오늘 · 범위 · 달 위상 · 시진 · 접촉 시각이 이 존을 따른다. */
  timeZone: string
  /** 보는 사람이 고른 기준(쿠키). */
  basis: DayBasis
  /** 태어난 곳 존(입력 그대로). */
  birthZone: string
  /** 지금 있는 곳(가장 나은 추정, 정식 이름). 모르면 태어난 곳. */
  hereZone: string
  /** hereZone 을 정한 날것 값(쿠키 · 헤더) — 브라우저가 자기 Intl 값과 비교한다. 없으면 null. */
  hereInput: string | null
  hereSource: 'cookie' | 'header' | 'birth'
  /** timeZone 이 태어난 곳과 다른가 — 다르면 엔진에 셀 위치를 넘긴다(같으면 출생지 그대로: 바이트 동일). */
  differs: boolean
  /** 지금 있는 곳이 태어난 곳과 다른가 — 'Change'(시계 고르기)를 보일지. */
  canSwitch: boolean
}

/** 요청의 날것 값 → 하루 기준. 규칙은 파일 머리말. */
export function resolveDayZone(input: DayZoneInput): DayZone {
  const birthZone = input.birthZone
  const basis = parseDayBasis(input.basisCookie)
  const fromCookie = strictIanaZone(input.cookieZone)
  const fromHeader = fromCookie ? null : strictIanaZone(input.headerZone)
  const hereZone = fromCookie ?? fromHeader ?? birthZone
  const hereSource: DayZone['hereSource'] = fromCookie ? 'cookie' : fromHeader ? 'header' : 'birth'
  const hereInput = fromCookie
    ? (input.cookieZone as string)
    : fromHeader
      ? (input.headerZone as string)
      : null
  const canSwitch = !sameZone(hereZone, birthZone)
  const timeZone = basis === 'birth' || !canSwitch ? birthZone : hereZone
  return {
    timeZone,
    basis,
    birthZone,
    hereZone: canSwitch ? hereZone : birthZone,
    hereInput,
    hereSource,
    differs: !sameZone(timeZone, birthZone),
    canSwitch,
  }
}

/**
 * 다른 달 · 다른 날 fetch 가 실어 오는 `vtz`(페이지가 그 달을 센 존) → 하루를 세는 존.
 * 검사를 통과하면 그 존, 아니면 null(호출부가 쿠키 · 헤더 해석으로 간다).
 */
export function requestedDayZone(raw: unknown): string | null {
  return strictIanaZone(raw)
}
