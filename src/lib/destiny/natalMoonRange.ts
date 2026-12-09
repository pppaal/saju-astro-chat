/**
 * 출생시각 미상일 때 본명 달의 하루 범위(R2) — 출생일 현지 00:00 과 23:59 의 달 황경.
 *
 * 시간 미상 차트는 정오 앵커(astroAnchorTime)로 계산하지만, 달은 하루에 약 12–15° 움직여
 * 정오 값 하나로는 사인조차 틀릴 수 있다. 그래서 상담사 컨텍스트는 정오 값 대신 그날의
 * 시작·끝 위치를 함께 싣는다(판정 없음 — 범위 그 자체). 계산은 본명 차트와 같은 경로:
 * natalToJD(출생 tz 벽시계 → resolveBirthInstant) + swe_calc_ut. 본명-순수(시계를 읽지 않는다).
 */
import { getSwisseph } from '@/lib/astrology/foundation/ephe'
import { getPlanetList, natalToJD, extractSwissLongitude } from '@/lib/astrology/foundation/shared'
import { formatLongitude } from '@/lib/astrology/foundation/utils'

export interface MoonPoint {
  sign: string
  degree: number
  minute: number
  longitude: number
}

export interface MoonDayRange {
  /** 출생일 현지 00:00 */
  start: MoonPoint
  /** 출생일 현지 23:59 */
  end: MoonPoint
  /** 출생일 현지 12:00 — 시간 미상 차트의 앵커와 같은 순간. */
  noon: MoonPoint
}

export interface MoonRangeInput {
  year: number
  month: number
  date: number
  latitude: number
  longitude: number
  timeZone: string
}

function moonAt(input: MoonRangeInput, hour: number, minute: number): MoonPoint | null {
  const id = getPlanetList()['Moon']
  if (typeof id !== 'number') return null
  const sw = getSwisseph()
  const jd = natalToJD({ ...input, hour, minute })
  const res = sw.swe_calc_ut(jd, id, sw.SEFLG_SPEED)
  if ('error' in res) return null
  const lon = extractSwissLongitude(res)
  const f = formatLongitude(lon)
  return { sign: f.sign, degree: f.degree, minute: f.minute, longitude: f.norm }
}

/** 출생일(현지) 하루 동안의 달 범위. 천체력 실패 시 null. */
export function moonRangeOverBirthDay(input: MoonRangeInput): MoonDayRange | null {
  try {
    const start = moonAt(input, 0, 0)
    const end = moonAt(input, 23, 59)
    const noon = moonAt(input, 12, 0)
    return start && end && noon ? { start, end, noon } : null
  } catch {
    return null
  }
}

/**
 * 출생일에 달이 사인을 넘을 때, 하루 중 더 오래 머문 사인과 그 비율(%) — 사인이 같으면 null.
 * 하루 안 달 속도 변화는 몇 % 이내라 호(arc) 비율 ≈ 시간 비율로 본다(그래서 출력은 '~'). 범위 자체의
 * 사실(판정 없음): 시각을 모를 때 어느 사인일 가능성이 더 큰지 모델이 스스로 말하게 하는 재료(O1).
 */
export function moonDayMajority(r: MoonDayRange): { sign: string; pct: number } | null {
  if (r.start.sign === r.end.sign) return null
  const span = (((r.end.longitude - r.start.longitude) % 360) + 360) % 360
  if (!(span > 0)) return null
  const inStart = Math.min(1, Math.max(0, (30 - (r.start.longitude % 30)) / span))
  return inStart >= 0.5
    ? { sign: r.start.sign, pct: Math.round(inStart * 100) }
    : { sign: r.end.sign, pct: Math.round((1 - inStart) * 100) }
}

/** "Gemini 19°32'" 꼴 — 분은 두 자리. sign 은 호출자가 로케일로 바꿔 넘긴다. */
export function formatMoonPoint(p: MoonPoint, sign: string = p.sign): string {
  return `${sign} ${p.degree}°${String(p.minute).padStart(2, '0')}'`
}

/**
 * 출생시각 미상일 때 '~'(출생일 중 변동)를 다는 본명 점의 하루 이동 하한(°/일).
 * 태양(~1°)·수성(~0–2°)·금성(~0–1.3°)·화성(~0–0.8°)처럼 빠른 점은 정오 앵커 위치가 시각에 따라
 * ±0.25° 넘게 달라져, 그 점과의 orb·정확 날짜(느린 트랜짓이면 몇 주)가 근사다. 목성 이하 느린
 * 점·추가점(속도 없음)은 해당 없음. 달은 늘 해당(하루 ~13°).
 */
export const VARIES_DEG_PER_DAY = 0.5

/** 출생시각 미상에서 이 본명 점의 위치가 출생일 하루 동안 크게 변하는가(속도는 본명 차트 값). */
export function variesOverBirthDay(name: string, speed: number | undefined): boolean {
  return name === 'Moon' || Math.abs(speed ?? 0) >= VARIES_DEG_PER_DAY
}
