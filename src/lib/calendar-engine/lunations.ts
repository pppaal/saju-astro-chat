/**
 * 달 위상 경계의 정확한 순간 — 달·태양 이각(elongation)이 45° 배수를 지나는 순간과 그 현지 날짜.
 *
 * 왜: 예전 위상 신호는 *현지 정오* 이각을 8칸(45°)으로 나눠 날짜를 매겼다. 그래서 삭·망이
 * 현지 정오 뒤에 일어나면 위상이 하루 늦게 시작했다(cal3 correctness: 43건 중 25건이 +1일).
 * 여기서는 경계를 분 단위로 찾아, 위상이 *그 경계 순간의 현지 날짜*에 시작하게 한다 — 달력의
 * ● 삭 / ○ 망 표시가 실제 삭·망 날짜에 놓인다.
 *
 * 방법: exactContacts 와 같다 — UTC 에포크 2시간 배수 격자(범위 불변), 칸 안 부호 변화, 1분까지
 * 이분. 이각은 하루 ~12°, 2시간에 ~1° 라 한 칸에 경계가 둘 들어오지 않는다.
 *
 * 순수: 시계를 읽지 않는다. longitudeAt 은 테스트 주입점(기본 Swiss Ephemeris).
 */
import type { MoonPhase } from '@/lib/astrology/foundation/electional'
import { utcOffsetMinutesAt } from '@/lib/datetime/resolveBirthInstant'
import { SKY_GRID_STEP, skyLongitudeAt, type FastBody } from './exactContacts'

/** getMoonPhase 의 8칸 순서(이각 0°부터 45°씩). */
export const PHASE_ORDER: readonly MoonPhase[] = [
  'new_moon',
  'waxing_crescent',
  'first_quarter',
  'waxing_gibbous',
  'full_moon',
  'waning_gibbous',
  'last_quarter',
  'waning_crescent',
]

export interface PhaseBoundary {
  /** 이 경계에서 시작하는 위상. */
  phase: MoonPhase
  /** 경계 순간(UTC ms, 분 단위). */
  atMs: number
  /** 그 순간의 현지 날짜 'YYYY-MM-DD'. */
  date: string
  /** 그 순간의 현지 시각 'HH:MM'. */
  time: string
}

const MINUTE = 60_000
const STEP = SKY_GRID_STEP

const n360 = (x: number) => ((x % 360) + 360) % 360
const n180 = (x: number) => {
  const y = n360(x)
  return y > 180 ? y - 360 : y
}

/** [fromMs, toMs) 안의 모든 위상 경계(순간 순서). */
export function phaseBoundaries(
  fromMs: number,
  toMs: number,
  timeZone: string,
  longitudeAt: (body: FastBody, utcMs: number) => number = skyLongitudeAt
): PhaseBoundary[] {
  if (!(toMs > fromMs)) return []
  const elong = (t: number) => n360(longitudeAt('Moon', t) - longitudeAt('Sun', t))
  const out: PhaseBoundary[] = []
  let prevT = Math.floor(fromMs / STEP) * STEP
  let prevE = elong(prevT)
  for (let t = prevT + STEP; t < toMs + STEP; t += STEP) {
    const e = elong(t)
    const kPrev = Math.floor(prevE / 45)
    // 이각은 늘기만 한다 — 360 을 넘으면 e 가 작아진다(새 삭).
    const kNow = Math.floor((e < prevE ? e + 360 : e) / 45)
    if (kNow !== kPrev) {
      const boundary = (kPrev + 1) * 45
      const f = (x: number) => n180(elong(x) - boundary)
      let a = prevT
      let b = t
      let va = f(a)
      let vb = f(b)
      while (b - a > MINUTE) {
        const m = Math.floor((a + b) / 2 / MINUTE) * MINUTE
        if (m <= a || m >= b) break
        const vm = f(m)
        if (vm >= 0) {
          b = m
          vb = vm
        } else {
          a = m
          va = vm
        }
      }
      const at = Math.abs(va) < Math.abs(vb) ? a : b
      if (at >= fromMs && at < toMs) {
        const local = new Date(at + utcOffsetMinutesAt(at, timeZone) * MINUTE).toISOString()
        out.push({
          phase: PHASE_ORDER[(kPrev + 1) % 8],
          atMs: at,
          date: local.slice(0, 10),
          time: local.slice(11, 16),
        })
      }
    }
    prevT = t
    prevE = e
  }
  return out
}

export interface MoonOnDate {
  /** 정확한 순간이 있는 날은 삭·상현·망·하현, 나머지 날은 그 사이의 초승·차오름·기움·그믐. */
  phase: MoonPhase
  /** 삭·상현·망·하현의 정확한 순간 — 그 현지 날짜에 있을 때만. */
  exact: { atMs: number; time: string; moonLongitude: number } | null
}

/**
 * 한 현지 날짜의 달 위상(쉬운 말 기준). 삭·상현·망·하현은 정확한 순간이 그 현지 날짜에 드는
 * *하루*만이다 — 달력의 ● ○ 표시와 같은 phaseBoundaries 를 쓰므로 둘이 어긋나지 않는다. 다른 날은
 * 이각이 든 사분면의 이름(그날 안에 90° 배수가 없으므로 하루 내내 같다).
 */
export function moonOnDate(
  ymd: string,
  timeZone: string,
  longitudeAt: (body: FastBody, utcMs: number) => number = skyLongitudeAt
): MoonOnDate {
  const wallNoon = Date.parse(`${ymd}T12:00:00.000Z`)
  const noon = wallNoon - utcOffsetMinutesAt(wallNoon, timeZone) * MINUTE
  const day = 24 * 60 * MINUTE
  const hit = phaseBoundaries(noon - day, noon + day, timeZone, longitudeAt).find(
    (b) => b.date === ymd && PHASE_ORDER.indexOf(b.phase) % 2 === 0
  )
  if (hit)
    return {
      phase: hit.phase,
      exact: {
        atMs: hit.atMs,
        time: hit.time,
        moonLongitude: n360(longitudeAt('Moon', hit.atMs)),
      },
    }
  const e = n360(longitudeAt('Moon', noon) - longitudeAt('Sun', noon))
  return { phase: PHASE_ORDER[Math.floor(e / 90) * 2 + 1], exact: null }
}
