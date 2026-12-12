import { findEclipseImpact, getEclipsesBetween } from '@/lib/astrology/foundation/eclipses'
import type { ActiveSignal, ExtractorContext, SignalExtractor, Polarity } from '../types'
import { pointKo } from '../data/astroFlow'
import { getDateComponentsInTimezone, formatDateString } from '@/lib/datetime/timezone'
import { shiftDay } from './shared/noonRuns'

/** 일식·월식 × 본명 점 어스펙트의 말(ko 는 목적격 조사까지). */
const ECLIPSE_ASPECT_KO: Record<'conjunction' | 'opposition' | 'square', string> = {
  conjunction: '같은 자리(합)를',
  opposition: '맞은편(충)을',
  square: '90° 각(스퀘어)을',
}
const ECLIPSE_ASPECT_EN: Record<'conjunction' | 'opposition' | 'square', string> = {
  conjunction: 'on',
  opposition: 'opposite',
  square: 'square to',
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 정점 민용 날짜 기준 ±창(일). */
const ECLIPSE_WINDOW_DAYS = 14
/**
 * 검색 여유(일) = 창 + 정점의 민용 날짜가 UTC 날짜와 어긋나는 1일(|오프셋| ≤ 14h)
 * + 자정이 아닌 range 경계·tz-less range 의 서버 로컬 파싱 1일.
 */
const ECLIPSE_FETCH_MARGIN_DAYS = ECLIPSE_WINDOW_DAYS + 2

/**
 * 이클립스 정점 instant → 출생 tz 의 벽시계(tz-less ISO) + 민용 날짜.
 * 캘린더 셀은 출생지 민용 날짜이고(CONVENTIONS §3.1) groupIntoCells 는 ISO 앞 10자로
 * 버킷한다. 예전엔 UTC 날짜(eclipse.date)를 그대로 써서 2027-02-06T15:59Z 금환일식이
 * 서울(02-07 00:59)·시드니에서 하루 이른 02-06 정점이었다(캘린더 감사 engine-accuracy-18).
 */
function localPeak(
  eclipse: { date: string; peakUtc?: string },
  timeZone: string | undefined
): { day: string; wall: string } {
  const at = new Date(eclipse.peakUtc ?? `${eclipse.date}T00:00:00Z`)
  if (!Number.isFinite(at.getTime())) return { day: eclipse.date, wall: `${eclipse.date}T00:00:00` }
  const c = getDateComponentsInTimezone(at, timeZone)
  const day = formatDateString(c.year, c.month, c.day)
  return { day, wall: `${day}T${pad2(c.hour)}:${pad2(c.minute)}:${pad2(c.second)}` }
}

/**
 * KO 설명('2027-02-06 금환일식')의 앞 날짜를 정점 민용 날짜로 — 셀 정점 날과 같은 날을 말한다.
 * 설명이 UTC 날짜로 시작하지 않으면 그대로 둔다.
 */
function localDescription(eclipse: { date: string; description: string }, day: string): string {
  return eclipse.description.startsWith(eclipse.date)
    ? `${day}${eclipse.description.slice(eclipse.date.length)}`
    : eclipse.description
}

/**
 * 일식·월식 (Eclipses) 추출기.
 *
 * 활성 윈도우: 이클립스 정점 ±2주. 정점에 강도 최대.
 * polarity:
 *   - 일식 (Sun-Moon conj at Node): 큰 전환 신호 → 기본 -2
 *   - 월식 (Sun-Moon opp at Node): 큰 해소 신호 → 기본 -1
 *   - 본명 행성/ASC/MC 와 합·충: 한 단계 증폭
 *   - 사각 (square): 한 단계 완화
 *   - 매우 타이트한 orb (<1°): 추가 한 단계 강화
 *
 * 데이터 소스: Swiss Ephemeris 실시간 계산 (foundation/eclipses.ts).
 * range.end 가 2030 년 이후라도 정상 동작.
 */
const astroEclipseExtractor: SignalExtractor = {
  source: 'astro',
  kind: 'eclipse',
  extract(ctx: ExtractorContext): ActiveSignal[] {
    const { natal, range } = ctx
    // range 윈도우는 짧을 수 있음(한 달치·하루치). 이클립스는 ±14일 영향이라 range
    // 양옆을 넓혀 검색해야 "영향 진입/이탈" 신호도 잡힘. 창은 출생 tz 민용 날짜 기준인데
    // 검색은 UTC 정점 instant 기준이다. 14일 여유만 두면 정점의 민용 날짜가 UTC 날짜와
    // 하루 어긋나는 tz(서울·UTC+14 의 늦은 정점, LA·뉴욕의 이른 정점)에서 창 끝날이 검색
    // 밖으로 빠져, 월 빌드 셀엔 식 신호가 있는데 하루 빌드(getFocusDayCell·일 화면·
    // /api/calendar/day)엔 없었다. 범위 밖 창은 groupIntoCells 가 버린다.
    const rangeStart = new Date(range.start)
    const rangeEnd = new Date(range.end)
    const expandedStart = new Date(rangeStart.getTime() - ECLIPSE_FETCH_MARGIN_DAYS * 86_400_000)
    const expandedEnd = new Date(rangeEnd.getTime() + ECLIPSE_FETCH_MARGIN_DAYS * 86_400_000)

    let eclipses: ReturnType<typeof getEclipsesBetween>
    try {
      eclipses = getEclipsesBetween(expandedStart, expandedEnd)
    } catch {
      // Swiss Eph 미사용 환경(테스트 mock 등): 빈 결과로 graceful.
      return []
    }
    if (eclipses.length === 0) return []

    const impacts = findEclipseImpact(natal.astro.chart, eclipses, 3.0)
    const signals: ActiveSignal[] = []

    // 정점의 민용 날짜는 하루를 세는 곳의 존(없으면 출생지 — 예전 그대로).
    const timeZone = ctx.cell?.timeZone ?? natal.input?.timeZone
    for (const impact of impacts) {
      // 정점·±14일 창 모두 출생 tz 민용 날짜 기준(셀 규약). 창 끝은 그날 하루 전체.
      const peak = localPeak(impact.eclipse, timeZone)
      const startIso = `${shiftDay(peak.day, -ECLIPSE_WINDOW_DAYS)}T00:00:00`
      const endIso = `${shiftDay(peak.day, ECLIPSE_WINDOW_DAYS)}T23:59:59`

      const polarity = computeEclipsePolarity(
        impact.eclipse.type,
        impact.aspectType,
        impact.affectedPoint,
        impact.orb
      )

      signals.push({
        id: `astro.eclipse.${impact.eclipse.date}.${impact.affectedPoint}`,
        source: 'astro',
        kind: 'eclipse',
        name: `${impact.eclipse.type === 'solar' ? '일식' : '월식'} ${impact.aspectType} ${impact.affectedPoint}`,
        // 어스펙트를 그대로 말한다(스퀘어는 'on' 이 아니다). 기간 약속('~6개월')은 하지 않는다(v21).
        korean: `${localDescription(impact.eclipse, peak.day)} — 본명 ${pointKo(impact.affectedPoint)} 자리와 ${ECLIPSE_ASPECT_KO[impact.aspectType]} 이뤄요. 점성에서는 그 영역이 ${impact.eclipse.type === 'solar' ? '새로 짜이는' : '매듭지어지는'} 전환점으로 봐요`,
        english: `${impact.eclipse.type === 'solar' ? 'Solar' : 'Lunar'} eclipse ${ECLIPSE_ASPECT_EN[impact.aspectType]} natal ${impact.affectedPoint} — in astrology, a turning point that tends to ${impact.eclipse.type === 'solar' ? 'reshape' : 'bring closure to'} that area`,
        polarity,
        layer: 'monthly', // 영향 2주~한 달
        active: { start: startIso, peak: peak.wall, end: endIso },
        weight: 0.85, // 이클립스는 강력
        evidence: {
          module: 'astro-eclipse',
          aspectType: impact.aspectType,
          orbDegrees: impact.orb,
          houses: [impact.house],
          planets: [impact.affectedPoint],
          detail: {
            eclipseDate: impact.eclipse.date,
            eclipseLocalDate: peak.day,
            eclipsePeakUtc: impact.eclipse.peakUtc,
            eclipseType: impact.eclipse.type,
            eclipseKind: impact.eclipse.kind,
            eclipseSign: impact.eclipse.sign,
            interpretation: impact.interpretation,
          },
        },
      })
    }

    return signals
  },
}

/**
 * 일식/월식 + 본명 포인트 합치 시 polarity.
 *
 * - 일식 (solar): 합 (Sun-Moon conj at Node) → 큰 전환. base = -2.
 * - 월식 (lunar): 충 (Sun-Moon opp at Node) → 해소·정리. base = -1.
 * - 본명 행성·ASC·MC 와 합/충 → 추가 한 단계 부정 증폭.
 * - 사각 (square) → 한 단계 완화 (덜 직접적 임팩트).
 * - 매우 타이트한 orb (<1°) → 한 단계 더 강화.
 */
function computeEclipsePolarity(
  eclipseType: 'solar' | 'lunar',
  aspectType: 'conjunction' | 'opposition' | 'square',
  affectedPoint: string,
  orbDegrees: number
): Polarity {
  // Base by eclipse type.
  let p: number = eclipseType === 'solar' ? -2 : -1

  // 본명 행성과의 합·충: 한 단계 증폭.
  const directPlanetHit = aspectType === 'conjunction' || aspectType === 'opposition'
  if (directPlanetHit && isImportantNatalPoint(affectedPoint)) {
    p -= 1
  } else if (aspectType === 'square') {
    // 사각은 직접 합·충보다 한 단계 약화.
    p += 1
  }

  // 매우 타이트한 orb (<1°) → 한 단계 더 강화 (단, 한계 -3).
  if (orbDegrees < 1.0 && directPlanetHit) {
    p -= 1
  }

  // Clamp.
  if (p < -3) p = -3
  if (p > 3) p = 3
  return p as Polarity
}

const IMPORTANT_NATAL_POINTS = new Set([
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
  'Ascendant',
  'ASC',
  'MC',
  'True Node',
  'Mean Node',
])

function isImportantNatalPoint(name: string): boolean {
  return IMPORTANT_NATAL_POINTS.has(name)
}

export default astroEclipseExtractor
