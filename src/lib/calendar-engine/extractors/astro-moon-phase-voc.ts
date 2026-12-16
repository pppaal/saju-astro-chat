import { checkVoidOfCourse, getMoonPhaseName } from '@/lib/astrology/foundation/electional'
import type { Chart } from '@/lib/astrology/foundation/types'
import type { ActiveSignal, ExtractorContext, SignalExtractor, Polarity } from '../types'
import { getCachedTransitChart } from '../ephe-cache'
import { getDateComponentsInTimezone } from '@/lib/datetime/timezone'
import { noonPlanetPosition, rangeDays, shiftDay } from './shared/noonRuns'
import { phaseBoundaries } from '../lunations'
import { cellLocationOf } from '../cellLocation'

/**
 * 달 위상(Moon Phase) + 보이드 오브 코스(Void of Course) 추출기.
 *
 * (구 astro-planetary-hour — 실제 행성시를 계산하지 않아 이름을 바로잡음.
 *  진짜 행성시(Chaldean order)는 'planetary-hour' kind 로 추후 별도 구현.)
 *
 *  - 달 위상 (8단계) — 이각이 45° 배수를 지나는 *정확한 순간*의 현지 날짜에 시작하는 monthly
 *    신호(kind: moon-phase, lunations.ts). 삭·망 표시가 실제 삭·망 날짜에 놓인다(v21).
 *  - 그날 VoC 여부 — 매일 정오(셀 존 — 하루를 세는 곳) 트랜짓 차트로 daily 신호 (kind: void-of-course;
 *    timing-void-of-course-moon 룰이 사용)
 *
 * VoC 판정(checkVoidOfCourse, 재감사 AC-4): 애스펙트 대상은 태양~명왕성(노드 제외), 위치는
 * 정오에 얼리지 않고 진입까지 실제로 움직이며, 끝은 달의 실제 사인 진입(이분법, 1초).
 *
 * 주의(알려진 한계):
 *  - VoC 는 정오 1회 샘플 — 그 날 정오에 보이드인지를 본다(보이드가 정오 뒤에
 *    시작하는 날은 신호가 없다).
 *  - 달 위상 polarity 는 0 이다(점수·톤에 넣지 않는 배경). 예전 PHASE_POLARITY 표는 키가
 *    snake_case 위상 이름과 어긋나 한 번도 쓰이지 않았고, 'full moon = 나쁨' 같은 고정 부호는
 *    근거가 약해 지웠다.
 *
 * 활성 윈도우:
 *  - Moon Phase: 그 위상 경계 순간의 현지 날짜 00:00 ~ 다음 경계 순간의 현지 날짜 직전
 *    (…T23:59:59.999Z). 경계는 범위 밖까지 찾아 범위 가장자리 위상도 진짜 시작·끝을 갖는다
 *    (범위 불변, 엔진 감사 X1). 삭·상현·망·하현의 peak 는 그 정확한 순간(떠 있는 현지 키).
 *  - VoC: 그 날 00:00(명목) ~ 달의 다음 sign 진입. 진입 = checkVoidOfCourse 의 voidEndTime
 *    (실제 진입 instant)을 현지 벽시계로 옮긴 떠 있는 키(YYYY-MM-DDTHH:mm:ssZ = 현지 시각).
 *    예전엔 hoursRemaining 을 `${day}T00:00Z` 에 더해, 정오에서 잰 시간을 자정에 붙인 셈이라
 *    모든 타임존에서 12시간 일찍 끝났다(엔진 감사 ASTRO-11 — 다음 날 아침에 걸치는 VoC 를
 *    놓쳤다). 진입이 다음 날로 넘어가면 그 날 셀에도 걸린다 — 그래서 범위 앞 며칠의 VoC 도
 *    범위에 닿으면 낸다(범위 불변, 엔진 감사 X1).
 */

/** 위상 경계를 범위 밖으로 찾는 여유(일) — 한 위상은 길어야 ~5일, 존 오프셋 ±1일. */
const PHASE_SCAN_CAP_DAYS = 10

/**
 * 범위 앞 VoC 를 찾는 일수 — 달이 한 sign 을 지나는 데 최대 ~2.7일(최저 속도 11.8°/일)이라
 * 정오 + hoursRemaining 이 3일 뒤를 넘지 못한다.
 */
const VOC_LOOKBACK_DAYS = 3
/** 범위 앞 VoC 사전 거름의 여유(ms) — 떠 있는 키와 실제 instant 의 서머타임 차 1시간 + 여유. */
const VOC_LOOKBACK_MARGIN_MS = 2 * 3600_000

/** UT instant → 캘린더의 떠 있는 현지 키(현지 벽시계를 'Z' 로 적은 ISO). */
function floatingLocalIso(instantMs: number, timeZone: string): string {
  const c = getDateComponentsInTimezone(new Date(instantMs), timeZone)
  const p2 = (n: number) => String(n).padStart(2, '0')
  return `${String(c.year).padStart(4, '0')}-${p2(c.month)}-${p2(c.day)}T${p2(c.hour)}:${p2(c.minute)}:${p2(c.second)}.000Z`
}

/**
 * 정오 달 위치·속도로 외삽한 진입까지 시간 — 범위 앞 VoC 를 차트 없이 거르는 사전 필터일 뿐
 * (선형 외삽 오차 ≤ ~45분 < VOC_LOOKBACK_MARGIN_MS). 실제 끝은 checkVoidOfCourse 가 정한다.
 */
function noonHoursToSignChange(dayIso: string, timeZone: string): number | null {
  const moon = noonPlanetPosition('Moon', dayIso, timeZone)
  if (!moon) return null
  const speed = moon.speed || 13
  const degreesToSignEnd = Math.floor(moon.longitude / 30) * 30 + 30 - moon.longitude
  return (degreesToSignEnd / speed) * 24
}

// 달 위상별 흐름 한 줄 (getMoonPhase snake_case 키와 일치).
const PHASE_MEANING: Record<string, string> = {
  new_moon: '새 주기의 씨앗을 심는 때 — 의도를 세우고 시작하기 좋아요',
  waxing_crescent: '싹이 돋아 쌓이기 시작하는 흐름 — 작게 추진해 보기 좋아요',
  first_quarter: '결정과 행동의 분기점 — 부딪쳐도 밀어붙일 때예요',
  waxing_gibbous: '무르익으며 차오르는 흐름 — 다듬고 키우기 좋아요',
  full_moon: '정점에서 또렷이 드러나는 때 — 결실·감정이 절정에 올라요',
  waning_gibbous: '거두고 나누는 흐름 — 정리·공유에 좋아요',
  last_quarter: '내려놓고 돌아보는 분기점 — 비우고 마무리할 때예요',
  waning_crescent: '쉬며 다음을 준비하는 때 — 휴식·성찰에 좋아요',
}
const PHASE_MEANING_EN: Record<string, string> = {
  new_moon: 'planting the seed of a new cycle — good for setting intentions and starting',
  waxing_crescent: 'sprouts begin to build — good for small pushes',
  first_quarter: 'a decision-and-action turning point — push through even against friction',
  waxing_gibbous: 'ripening and swelling — good for refining and growing',
  full_moon: 'clearly revealed at the peak — results and emotions crest',
  waning_gibbous: 'harvesting and sharing — good for tidying and giving back',
  last_quarter: 'a let-go-and-reflect turning point — empty out and wrap up',
  waning_crescent: 'resting and preparing what comes next — good for rest and reflection',
}

const astroMoonPhaseVocExtractor: SignalExtractor = {
  source: 'astro',
  kind: ['moon-phase', 'void-of-course'],
  async extract(ctx: ExtractorContext): Promise<ActiveSignal[]> {
    const { range, cache } = ctx
    // 하루를 세는 곳(없으면 출생지) — 그 현지 정오 · 날짜 · 시각.
    const cell = cellLocationOf(ctx)
    const signals: ActiveSignal[] = []
    const start = new Date(range.start)
    const end = new Date(range.end)
    const timeZone = cell.timeZone

    const chartFor = async (dayIso: string): Promise<Chart | null> => {
      try {
        return await getCachedTransitChart({
          iso: `${dayIso}T12:00:00`,
          latitude: cell.latitude,
          longitude: cell.longitude,
          timeZone,
          inMemoryCache: cache,
        })
      } catch {
        return null
      }
    }

    /** 그 날 정오 차트가 VoC 면 신호 — 끝 = 달의 다음 sign 진입(떠 있는 현지 키). */
    const vocSignal = (dayIso: string, chart: Chart): ActiveSignal | null => {
      const voc = checkVoidOfCourse(chart)
      if (!voc.isVoid) return null
      const hoursRemaining = voc.hoursRemaining ?? 12
      // 끝 = 달의 실제 사인 진입(checkVoidOfCourse 의 이분법 instant)을 현지 벽시계 키로.
      const ingressIso = voc.voidEndTime
        ? floatingLocalIso(voc.voidEndTime.getTime(), timeZone)
        : new Date(Date.parse(`${dayIso}T12:00:00.000Z`) + hoursRemaining * 3600_000).toISOString()
      return {
        id: `astro.voc.${dayIso}`,
        source: 'astro',
        kind: 'void-of-course',
        name: `Moon VoC (${voc.moonSign})`,
        korean: `달이 다음 자리로 넘어가기 전 빈 구간(보이드) — 새 일을 벌이기보다 마무리·휴식에 좋아요 (${voc.moonSign}, ${hoursRemaining}시간)`,
        english: `Moon void-of-course before changing sign — better for wrapping up and resting than starting new ventures (${voc.moonSign}, ${hoursRemaining}h)`,
        polarity: -1 as Polarity,
        layer: 'daily',
        active: {
          start: `${dayIso}T00:00:00.000Z`,
          peak: `${dayIso}T12:00:00.000Z`,
          end: ingressIso,
        },
        weight: 0.45,
        evidence: {
          module: 'astro-moon-phase-voc',
          planets: ['Moon'],
          detail: {
            moonSign: voc.moonSign,
            hoursRemaining: voc.hoursRemaining,
            description: voc.description,
          },
        },
      }
    }

    for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
      const dayIso = new Date(t).toISOString().slice(0, 10)
      const chart = await chartFor(dayIso)
      if (!chart) continue

      // Void of Course
      const voc = vocSignal(dayIso, chart)
      if (voc) signals.push(voc)
    }

    // 범위 앞 며칠의 VoC 가 다음 sign 진입까지 범위 첫날에 걸치면 그것도 낸다 — 1일 빌드와
    // 월 빌드가 같은 날에 같은 VoC 를 갖도록(범위 불변). 정오 달 위치로 닿을 수 없는 날은
    // 차트를 만들지 않는다.
    const firstDay = new Date(start.getTime()).toISOString().slice(0, 10)
    for (let k = 1; k <= VOC_LOOKBACK_DAYS; k++) {
      const prev = shiftDay(firstDay, -k)
      const hours = noonHoursToSignChange(prev, timeZone)
      if (
        hours === null ||
        Date.parse(`${prev}T12:00:00.000Z`) + hours * 3600_000 + VOC_LOOKBACK_MARGIN_MS <
          start.getTime()
      )
        continue
      const chart = await chartFor(prev)
      const voc = chart ? vocSignal(prev, chart) : null
      if (voc && Date.parse(voc.active.end) >= start.getTime()) signals.push(voc)
    }

    // Moon Phase — 정확한 위상 경계(lunations)로 run 을 만든다. 범위 앞뒤로 여유를 두고 찾아
    // 가장자리 run 도 진짜 시작·끝을 갖는다.
    const days = rangeDays(range)
    if (days.length > 0) {
      const DAY = 86_400_000
      const from = Date.parse(`${days[0]}T00:00:00.000Z`) - PHASE_SCAN_CAP_DAYS * DAY
      const to = Date.parse(`${days[days.length - 1]}T00:00:00.000Z`) + PHASE_SCAN_CAP_DAYS * DAY
      let bounds: ReturnType<typeof phaseBoundaries> = []
      try {
        bounds = phaseBoundaries(from, to, timeZone)
      } catch {
        bounds = [] // 천체력 실패 — 위상 신호 없이(polarity 0 배경이라 점수 영향 없음)
      }
      const firstRangeDay = days[0]
      const lastRangeDay = days[days.length - 1]
      for (let k = 0; k + 1 < bounds.length; k++) {
        const b = bounds[k]
        const nextDay = bounds[k + 1].date
        const firstDay = b.date
        // 같은 현지 날짜에 경계가 둘이면(실제로는 없다) 앞 위상은 하루도 갖지 못한다.
        if (nextDay <= firstDay) continue
        // 범위와 겹치는 run 만 — [firstDay, nextDay) ∩ [firstRangeDay, lastRangeDay].
        if (nextDay <= firstRangeDay || firstDay > lastRangeDay) continue
        const phase = b.phase
        const startMs = Date.parse(`${firstDay}T00:00:00.000Z`)
        const endMs = Date.parse(`${nextDay}T00:00:00.000Z`) - 1
        const principal =
          phase === 'new_moon' ||
          phase === 'first_quarter' ||
          phase === 'full_moon' ||
          phase === 'last_quarter'
        const peakIso = principal
          ? `${firstDay}T${b.time}:00.000Z`
          : new Date((startMs + endMs) / 2).toISOString()
        signals.push({
          id: `astro.moon-phase.${firstDay}.${phase}`,
          source: 'astro',
          kind: 'moon-phase',
          name: `달 위상: ${getMoonPhaseName(phase)}`,
          korean: `${getMoonPhaseName(phase)} — ${PHASE_MEANING[phase] ?? '달 주기의 한 국면이에요'}`,
          english: `Moon phase — ${PHASE_MEANING_EN[phase] ?? 'a stage of the lunar cycle'}`,
          polarity: 0 as Polarity,
          layer: 'monthly', // 한 위상이 약 3~4일이지만 "월" 사이클의 일부
          active: {
            start: new Date(startMs).toISOString(),
            peak: peakIso,
            end: new Date(endMs).toISOString(),
          },
          weight: 0.4,
          evidence: {
            module: 'astro-moon-phase-voc',
            planets: ['Moon', 'Sun'],
            detail: {
              phase,
              exactAt: new Date(b.atMs).toISOString(),
              exactLocalDate: b.date,
              exactLocalTime: b.time,
            },
          },
        })
      }
    }

    return signals
  },
}

export default astroMoonPhaseVocExtractor
