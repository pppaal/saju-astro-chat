// src/lib/Saju/timezone.ts

import { logger } from '@/lib/logger'
import { pre1970OffsetMs } from '@/lib/datetime/pre1970Offsets'
import { normalizeTimeZone } from '@/lib/datetime/timezone'
import { ZONE_REFERENCE_POINTS, ZONE_LINKS } from './zoneReference.generated'

export function getSupportedTimezones(): string[] {
  const anyIntl = Intl
  if (typeof anyIntl?.supportedValuesOf === 'function') {
    try {
      const list = anyIntl.supportedValuesOf('timeZone') as string[]
      if (Array.isArray(list) && list.length > 0) {
        return list.slice().sort((a, b) => a.localeCompare(b))
      }
    } catch {
      // fall through
    }
  }

  const fallback = [
    'UTC',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Europe/Moscow',
    'Africa/Cairo',
    'Africa/Johannesburg',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Bangkok',
    'Asia/Jakarta',
    'Asia/Shanghai',
    'Asia/Hong_Kong',
    'Asia/Tokyo',
    'Asia/Seoul',
    'Asia/Singapore',
    'Australia/Sydney',
    'Pacific/Auckland',
    'America/St_Johns',
    'America/Halifax',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Anchorage',
    'Pacific/Honolulu',
    'America/Sao_Paulo',
    'America/Mexico_City',
  ]

  // 런타임에서 실제 지원되는 것만 남기기
  const valid = fallback.filter((tz) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz })
      return true
    } catch {
      return false
    }
  })

  return valid.slice().sort((a, b) => a.localeCompare(b))
}

export function getUserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof tz === 'string' && tz ? tz : 'UTC'
  } catch {
    return 'UTC'
  }
}

/**
 * 내부 캐시: 같은 timeZone에 대해 Intl.DateTimeFormat 인스턴스를 재사용하여 성능 개선
 * 주의: Node 런타임의 ICU 구성에 따라 지원 타임존이 달라질 수 있음(컨테이너/이미지별 차이).
 */
const dtfCache = new Map<string, Intl.DateTimeFormat>()

/**
 * 주어진 UTC 시각(instantUTC)에서 특정 timeZone의 오프셋(분)을 계산
 * 반환값: offset minutes (예: KST는 540)
 * 유효하지 않은 timeZone 등 오류 시 0을 반환(UTC와 구분 필요하면 로직을 number | null로 바꿔도 됨)
 */
export function getOffsetMinutes(instantUTC: Date, timeZone: string): number {
  // 1970년 전 역사가 Intl 에 합쳐진 존은 표를 먼저 — resolveBirthInstant 와 같은 offset 이어야 한다.
  const historic = pre1970OffsetMs(instantUTC.getTime(), timeZone)
  if (historic !== undefined) return Math.round(historic / 60000)
  // 캐시 먼저 — 포매터를 새로 만들 때만 유효성을 본다(잘못된 timeZone 이면 생성이 던져 0 리턴,
  // 캐시에는 들어가지 않는다). 예전엔 호출마다 검증용 포매터를 새로 만들어 월 빌드 한 번에
  // ~900개를 버렸다(cal3 perf: getOffsetMinutes 가 self time 17%).
  let dtf = dtfCache.get(timeZone)
  if (!dtf) {
    try {
      dtf = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      dtfCache.set(timeZone, dtf)
    } catch {
      return 0
    }
  }

  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = dtf.formatToParts(instantUTC)
  } catch {
    return 0
  }

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value])) as Record<string, string>
  const y = Number(map.year)
  const mo = Number(map.month)
  const d = Number(map.day)
  // Some ICU implementations return "24" for midnight instead of "00"
  const h = Number(map.hour) % 24
  const mi = Number(map.minute)
  const s = Number(map.second)

  if (![y, mo, d, h, mi, s].every((n) => Number.isFinite(n))) {
    return 0
  }

  const isoLocal = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  const localAsUTC = new Date(isoLocal + 'Z')
  const diffMs = localAsUTC.getTime() - instantUTC.getTime()
  return Math.round(diffMs / 60000)
}

/** 제품 기본 출생지 — 서울 시청. 좌표 미상 Asia/Seoul 출생의 기준점(OD-2). */
export const SEOUL_DEFAULT_LOCATION = { latitude: 37.5665, longitude: 126.978 } as const

/** 경도가 존 표준자오선에서 이보다 멀면 잘못 짝지은 값으로 보고 버린다(OD-14).
 *  정상 최대치는 약 44°(Asia/Shanghai 아래 카슈가르, 서머타임 시기 59°). */
const LONGITUDE_SANITY_BOUND_DEG = 60

/** 표에 없는 존(Etc/*·UTC 등 고정 offset)의 offset 을 읽는 고정 시점 — 시계를 읽지 않는다. */
const FIXED_OFFSET_REFERENCE_INSTANT = new Date(Date.UTC(2000, 0, 1))

/** 각도 차이를 (−180, 180] 로 감는다 — 날짜변경선 근처 존(Kiritimati +14 등)용. */
function wrapDegrees(d: number): number {
  const w = ((((d + 180) % 360) + 360) % 360) - 180
  return w === -180 ? 180 : w
}

/**
 * 존 기준점 — 그 IANA 존 대표 도시의 위도·경도 (tzdata zone1970.tab, OD-2).
 * - Asia/Seoul(및 별칭 ROK) = SEOUL_DEFAULT_LOCATION (126.978°E) — 경도 없는 서울
 *   출생과 앱의 서울 기본값이 *구조적으로* 같은 시주를 낸다.
 * - 그 외 존 = zoneReference.generated.ts (zone1970.tab → zone.tab → 링크).
 * - Etc/*·UTC·표에 없는 존 = offset × 15 (위도 0).
 */
export function zoneReferencePoint(timeZone: string): { latitude: number; longitude: number } {
  const name = ZONE_REFERENCE_POINTS[timeZone] ? timeZone : ZONE_LINKS[timeZone]
  if (name === 'Asia/Seoul') return { ...SEOUL_DEFAULT_LOCATION }
  const p = name ? ZONE_REFERENCE_POINTS[name] : undefined
  if (p) return { latitude: p[0], longitude: p[1] }
  return {
    latitude: 0,
    longitude: (getOffsetMinutes(FIXED_OFFSET_REFERENCE_INSTANT, timeZone) / 60) * 15,
  }
}

/** 존 기준 경도 — 경도 미상 출생의 평균태양시 기준(OD-2). zoneReferencePoint 참조. */
export function zoneReferenceLongitude(timeZone: string): number {
  return zoneReferencePoint(timeZone).longitude
}

/**
 * 좌표 미상 출생의 기본 경도 — 호출부(캘린더·리포트·상담사·궁합)는 맨 126.978 대신
 * 이것을 쓴다. 비한국 타임존에 서울 경도를 붙이면 시주가 ~15시간 밀린다(SAJU-9).
 * 빈·잘못된 타임존은 Asia/Seoul 로 본다(normalizeTimeZone).
 */
export function defaultLongitudeFor(timeZone: string | null | undefined): number {
  return zoneReferenceLongitude(normalizeTimeZone(timeZone))
}

/** 좌표 미상 출생의 기본 위도 — defaultLongitudeFor 와 같은 존 기준점. */
export function defaultLatitudeFor(timeZone: string | null | undefined): number {
  return zoneReferencePoint(normalizeTimeZone(timeZone)).latitude
}

// 같은 (존, 경도) 경고는 한 번만 — 캘린더 시진 추출기가 날마다 부른다.
const warnedLongitudes = new Set<string>()

/** 보정에 쓸 경도 — 미상이면 존 기준 경도, 존 자오선에서 60° 넘게 떨어지면 버리고 존 기준 경도. */
function effectiveLongitude(
  longitude: number | undefined | null,
  timeZone: string,
  standardMeridian: number
): number {
  if (typeof longitude !== 'number' || !Number.isFinite(longitude)) {
    return zoneReferenceLongitude(timeZone)
  }
  if (Math.abs(wrapDegrees(longitude - standardMeridian)) > LONGITUDE_SANITY_BOUND_DEG) {
    const key = `${timeZone}|${longitude}`
    if (!warnedLongitudes.has(key) && warnedLongitudes.size < 500) {
      warnedLongitudes.add(key)
      logger.warn('[saju/timezone] longitude ignored: too far from the zone meridian', {
        timeZone,
        longitude,
        standardMeridian,
      })
    }
    return zoneReferenceLongitude(timeZone)
  }
  return longitude
}

/**
 * 평균태양시(진경도) 보정분 — 시계 시각을 출생지(또는 위치) 해 기준으로 옮기는 분(分).
 *
 *   보정분 = round((경도 − 표준자오선) × 4)
 *   표준자오선 = 그 instant 의 타임존 UTC offset(분) / 60 × 15   (KST=135°, 베이징=120°, EST=−75° …)
 *   평균태양시 = 시계 시각 + 보정분  (= UT + 경도 × 4분)
 *
 * 이것이 사주 시각 보정의 **단일 진실원천(SSOT)** 이다. 본명 시주(saju.ts)·
 * 달력 시진(saju-hour.ts)이 *전부* 이 함수만 호출한다 — 복붙 금지.
 *
 * - longitude 미상/비유한 → 존 기준 경도(zoneReferenceLongitude, OD-2). Asia/Seoul 은
 *   126.978 이라 경도 없는 서울 출생 = 서울 기본값 출생. 옛 '한국 LMT +30분' 표·
 *   한국 DST 윈도우·1월/7월 DST 추정은 이 한 경로로 대체됐다 — offset 이 이미
 *   DST·KMT 를 담고 있어 DST 를 따로 추정할 필요가 없다.
 * - 존 표준자오선에서 60° 넘게 떨어진 경도(LA 타임존 + 서울 경도 같은 잘못된 짝)는
 *   버리고 존 기준 경도를 쓴다 + 경고 로그(OD-14, SAJU-9).
 * - 균시차(equation of time, ±16분)는 적용하지 않는다(평균태양시). 천안/부산 같은
 *   경도 차이를 잡는 게 목적이고, 균시차는 별개 정밀도 옵션. docs/SOLAR_TIME_CONVENTION.md.
 * - DST 반영 위해 instant 별로 offset 을 구한다(getOffsetMinutes 가 그 시점 offset 산출).
 */
export function solarTimeCorrectionMinutes(
  instantUTC: Date,
  longitude: number | undefined | null,
  timeZone: string
): number {
  const standardMeridian = (getOffsetMinutes(instantUTC, timeZone) / 60) * 15
  const lon = effectiveLongitude(longitude, timeZone, standardMeridian)
  return Math.round(wrapDegrees(lon - standardMeridian) * 4)
}

/**
 * 출생 instant 의 평균태양시 벽시계 — UTC epoch ms 로 적은 '떠 있는' 벽시계 수(getUTC* 로 읽는다).
 *   = UT(분 단위로 내림) + (그 instant 의 offset + solarTimeCorrectionMinutes) 분
 *   (= UT + 경도 × 4분. 보정분은 정수 분으로 반올림 — solarTimeCorrectionMinutes)
 * 시주(meanSolarMinuteOfDay)와 일주(sajuDayOfInstant)가 *이 한 함수*의 같은 수를 읽는다 —
 * 시와 날의 경계가 서로 다른 틀·다른 반올림으로 갈라질 수 없다(CONVENTIONS §1, ST-2).
 * 벽시계는 입력 문자열이 아니라 instant 에서 다시 읽는다 — 서머타임 공백 시각은
 * resolveBirthInstant 가 앞으로 민 instant 라, 입력 문자열 + 보정분은 1시간 어긋난다. offset 과
 * 보정분의 합은 경도 × 4분이라, 이 값은 공백·겹침·KMT 전환에도 UT 에 대해 끊기지 않는다.
 */
function meanSolarWallMs(
  instantUTC: Date,
  longitude: number | undefined | null,
  timeZone: string
): number {
  const utFloor = Math.floor(instantUTC.getTime() / 60_000) * 60_000
  return (
    utFloor +
    (getOffsetMinutes(instantUTC, timeZone) +
      solarTimeCorrectionMinutes(instantUTC, longitude, timeZone)) *
      60_000
  )
}

/**
 * 출생 instant 의 평균태양시 — 하루 중 분 [0, 1440). 시주 lookup 의 유일한 입력.
 *   = 그 instant 의 출생지 벽시계 분 + solarTimeCorrectionMinutes  (= UT + 경도 × 4분)
 * meanSolarWallMs 의 하루 중 분 — 일주(sajuDayOfInstant)와 같은 수에서 읽는다.
 */
export function meanSolarMinuteOfDay(
  instantUTC: Date,
  longitude: number | undefined | null,
  timeZone: string
): number {
  const total = meanSolarWallMs(instantUTC, longitude, timeZone) / 60_000
  return ((total % 1440) + 1440) % 1440
}

/**
 * 일주가 바뀌는 평균태양시 분 — 23:00, 子時가 시작하는 순간(子初換日).
 *
 * 하루(日)는 子時의 *시작*에서 바뀐다. 평균태양시 23:00–24:00 에 난 사람은 *다음 날* 일주를 쓰고,
 * 時干은 그 다음 날 일간에서 五鼠遁으로 나온다. 자정(子正)에 날을 바꾸는 子正換日(夜子時 학파)은
 * 쓰지 않는다. 경계는 시주와 *같은 틀*(평균태양시)·*같은 반올림*(보정분 정수 분)이다.
 *   - 1990-12-31 23:59 서울 KST(평균태양시 23:27) → 日 辛未 · 時 戊子 (다음 날)
 *   - 1987-07-20 00:15 서울 KDT(평균태양시 7/19 22:43) → 日 己巳 (벽시계만 자정을 넘었다 — 전날)
 *   - 1995-03-10 23:50 도쿄 경도 139.69(평균태양시 3/11 00:09) → 日 辛丑 (다음 날)
 * 年·月은 이 규칙과 무관하다(절입 instant, OD-1). 만 나이 생일은 민용일(§14).
 * 문서: src/lib/saju/CONVENTIONS.md §1·§4, docs/SOLAR_TIME_CONVENTION.md.
 */
export const SAJU_DAY_BOUNDARY_LMT_MIN = 23 * 60

/**
 * instant 의 사주 날짜(일주를 세는 날짜) — 평균태양시 + 60분(= 24:00 − SAJU_DAY_BOUNDARY_LMT_MIN)의
 * 달력 날짜. 이 Y/M/D 를 computeDayPillarIndices(JDN 60갑자)에 넣는다.
 * 본명 일주(saju.ts)·캘린더 시진의 時干(saju-hour.ts)이 모두 이 함수를 부른다 — 복붙 금지.
 */
export function sajuDayOfInstant(
  instantUTC: Date,
  longitude: number | undefined | null,
  timeZone: string
): { y: number; m: number; d: number } {
  const t = new Date(
    meanSolarWallMs(instantUTC, longitude, timeZone) +
      (24 * 60 - SAJU_DAY_BOUNDARY_LMT_MIN) * 60_000
  )
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

export function formatOffset(offsetMin: number): string {
  const sign = offsetMin >= 0 ? '+' : '-'
  const h = Math.floor(Math.abs(offsetMin) / 60)
  const m = Math.abs(offsetMin) % 60
  return `UTC${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
