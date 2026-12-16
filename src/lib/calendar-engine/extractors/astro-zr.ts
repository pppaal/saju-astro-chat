import {
  annotateZRMarkers,
  calculateZodiacalReleasing,
  calculateZRSubPeriods,
  calculateZRSubPeriodsL3,
  getZRPeriodInterpretation,
  type ZRPeriod,
  type ZRStartLot,
  type ZRSubPeriod,
} from '@/lib/astrology/foundation/zodiacalReleasing'
import { calculateArabicLots } from '@/lib/astrology/foundation/arabicParts'
import type { ZodiacKo } from '@/lib/astrology/foundation/types'
import type { ActiveSignal, ExtractorContext, Polarity, SignalExtractor } from '../types'

/**
 * Zodiacal Releasing (조디악 릴리싱) 추출기 — 헬레니즘 인생 챕터.
 *
 * 본 추출기는 두 종류 (Spirit / Fortune) 의 ZR 흐름을 한꺼번에 산출:
 *  - Spirit ZR: Lot of Spirit 의 sign 에서 시작 — 영혼·의도·진로
 *  - Fortune ZR: Lot of Fortune 의 sign 에서 시작 — 운명·물질·몸
 *
 * 각 ZR 마다 L1 (years) / L2 (months) / L3 (행성년 1 = 2.5일, 20~75일 구간) 신호 +
 * Peak / Loosing-of-Bond 이벤트. L4 (행성년 1 = 5시간) 는 신호로 풀지 않고 계산만 지원.
 * L3 는 이제 위 층의 1/12 라(OD-11, 엔진 감사 ASTRO-6) L3 결 풀림은 한 바퀴(≈ 17.33개월)보다
 * 긴 L2 에서만 난다 — 예전 1일 단위에선 거의 모든 L2 에서 났다. 층 라벨(L3 = daily)은 그대로다.
 */

const RULER_POLARITY: Record<string, -1 | 0 | 1> = {
  Jupiter: 1,
  Venus: 1,
  Sun: 0,
  Moon: 0,
  Mercury: 0,
  Mars: -1,
  Saturn: -1,
}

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

function offsetBetweenSigns(from: ZodiacKo, to: ZodiacKo): number {
  return ((ZODIAC_ORDER.indexOf(to) - ZODIAC_ORDER.indexOf(from) + 12) % 12) + 1
}

interface YearWindow {
  start: string
  end: string
  peak: string
}

/**
 * ZR 나이(0=출생) → 달력 시각. 앵커는 *실제 생일*(연·월·일, 정오 UTC 근사) —
 * 예전 출생년 1/1 앵커는 12월생에게 모든 ZR 경계(L1 챕터·L2 월·L3 일)를 최대
 * ~12개월 조기 발화시켰다(감사 A-2). 시각의 시간 단위 오차는 연 스케일에서 무의미.
 */
function birthAgeToDate(birthAnchorMs: number, ageYears: number): Date {
  return new Date(birthAnchorMs + ageYears * 365.25 * 86400 * 1000)
}

function makeWindow(birthAnchorMs: number, startAge: number, endAge: number): YearWindow {
  const start = birthAgeToDate(birthAnchorMs, startAge).toISOString()
  const end = birthAgeToDate(birthAnchorMs, endAge).toISOString()
  const peak = birthAgeToDate(birthAnchorMs, (startAge + endAge) / 2).toISOString()
  return { start, end, peak }
}

function withinRange(win: YearWindow, rangeStart: string, rangeEnd: string): boolean {
  const winStart = new Date(win.start).getTime()
  const winEnd = new Date(win.end).getTime()
  const rStart = new Date(rangeStart).getTime()
  const rEnd = new Date(rangeEnd).getTime()
  return !(winEnd < rStart || winStart > rEnd)
}

function clampPolarity(value: number): Polarity {
  if (value > 3) return 3
  if (value < -3) return -3
  return Math.round(value) as Polarity
}

function emitL1Signals(args: {
  lot: ZRStartLot
  startSign: ZodiacKo
  birthAnchorMs: number
  range: { start: string; end: string }
}): { signals: ActiveSignal[]; periods: ZRPeriod[] } {
  const { lot, startSign, birthAnchorMs, range } = args
  const periods = calculateZodiacalReleasing(startSign, 90)
  const annotated = annotateZRMarkers(startSign, periods)
  const signals: ActiveSignal[] = []
  const layerL1 = 'decadal' as const
  const baseKey = lot.toLowerCase()
  const lotKo = lot === 'Spirit' ? '영혼' : '운명·몸'

  for (const period of annotated) {
    const win = makeWindow(birthAnchorMs, period.startYear, period.endYear)
    if (!withinRange(win, range.start, range.end)) continue

    const polarity = clampPolarity((RULER_POLARITY[period.ruler] ?? 0) * 2)
    signals.push({
      id: `astro.zr.${baseKey}.l1.${period.index}.${period.sign}`,
      source: 'astro',
      kind: 'zodiacal-releasing',
      name: `ZR ${lot} L1: ${period.sign} (${period.ruler}, ${period.durationYears}년)`,
      korean: `${lot === 'Spirit' ? '영혼' : '운명'} ZR 챕터 — ${period.sign} (${period.ruler}, ${period.durationYears}년)`,
      english: `${lot} ZR chapter — ${period.sign} (${period.ruler}, ${period.durationYears} years)`,
      polarity,
      layer: layerL1,
      active: win,
      weight: 0.9,
      evidence: {
        module: 'astro-zr',
        planets: [period.ruler],
        detail: {
          lot,
          lotKo,
          level: 1,
          sign: period.sign,
          ruler: period.ruler,
          chapterIndex: period.index,
          durationYears: period.durationYears,
          startSign,
          offsetFromStart: period.offsetFromStart,
          isPeak: period.isPeak,
          isLoosingOfTheBond: period.isLoosingOfTheBond,
          translationKey: lot === 'Spirit' ? 'zrSpiritL1' : 'zrFortuneL1',
          interpretation: getZRPeriodInterpretation(period),
        },
      },
    })

    // L1 자체가 startSign 기준 angular 면 Peak 이벤트 발화 — L1 윈도우 전체에 강한 신호.
    if (period.isPeak) {
      signals.push({
        id: `astro.zr.${baseKey}.l1.peak.${period.index}.${period.sign}`,
        source: 'astro',
        kind: 'zodiacal-releasing',
        name: `ZR ${lot} Peak: ${period.sign}`,
        korean: `${lot === 'Spirit' ? '영혼' : '운명'} ZR Peak — ${period.sign}`,
        english: `${lot} ZR Peak — ${period.sign}: a high-visibility, career-defining stretch`,
        polarity: clampPolarity(polarity + 1),
        layer: layerL1,
        active: win,
        weight: 0.85,
        evidence: {
          module: 'astro-zr',
          planets: [period.ruler],
          detail: {
            lot,
            lotKo,
            level: 1,
            event: 'peak',
            sign: period.sign,
            ruler: period.ruler,
            offsetFromStart: period.offsetFromStart,
            translationKey: 'zrPeak',
          },
        },
      })
    }

    // (예전의 L1 "결 풀림" 이벤트는 오정의였다 — 감사 A-1. LB 는 L2 시퀀스가
    //  한 바퀴 돌아 부모 sign 으로 돌아올 때의 반대편 점프 사건이라, 이제
    //  emitSubSignals 가 점프로 진입한 L2 sub-period 에서 이벤트를 발화한다.)
  }

  return { signals, periods }
}

function emitSubSignals(args: {
  lot: ZRStartLot
  level: 2 | 3
  parent: ZRPeriod | ZRSubPeriod
  subPeriods: ZRSubPeriod[]
  birthAnchorMs: number
  range: { start: string; end: string }
}): ActiveSignal[] {
  const { lot, level, parent, subPeriods, birthAnchorMs, range } = args
  const signals: ActiveSignal[] = []
  const baseKey = lot.toLowerCase()
  // L3 도 며칠~몇 주짜리 구간이다 — 하루 층이 아니다(v21). L2 와 같은 월 층.
  const layer = 'monthly' as const
  const lotKo = lot === 'Spirit' ? '영혼' : '운명·몸'

  for (const sub of subPeriods) {
    const win = makeWindow(birthAnchorMs, sub.startYear, sub.endYear)
    if (!withinRange(win, range.start, range.end)) continue

    const polarity = clampPolarity(RULER_POLARITY[sub.ruler] ?? 0)
    const weight = level === 2 ? 0.6 : 0.4
    signals.push({
      id: `astro.zr.${baseKey}.l${level}.${parent.sign}.${sub.index}.${sub.sign}`,
      source: 'astro',
      kind: 'zodiacal-releasing',
      name: `ZR ${lot} L${level}: ${sub.sign} (${sub.ruler})`,
      korean: `${lot === 'Spirit' ? '영혼' : '운명'} ZR L${level} — ${sub.sign} (${sub.ruler})`,
      english: `${lot} ZR L${level} sub-period — ${sub.sign} (${sub.ruler})`,
      polarity,
      layer,
      active: win,
      weight,
      evidence: {
        module: 'astro-zr',
        planets: [sub.ruler],
        detail: {
          lot,
          lotKo,
          level,
          sign: sub.sign,
          ruler: sub.ruler,
          parentSign: sub.parentSign,
          offsetFromParent: offsetBetweenSigns(sub.parentSign, sub.sign),
          isPeak: sub.isPeak,
          isLoosingOfTheBond: sub.isLoosingOfTheBond,
          translationKey: lot === 'Spirit' ? 'zrSpiritL1' : 'zrFortuneL1',
        },
      },
    })

    // sub-period peak (parent sign 기준 angular)
    if (sub.isPeak) {
      signals.push({
        id: `astro.zr.${baseKey}.l${level}.peak.${parent.sign}.${sub.index}.${sub.sign}`,
        source: 'astro',
        kind: 'zodiacal-releasing',
        name: `ZR ${lot} L${level} Peak: ${sub.sign}`,
        korean: `${lot === 'Spirit' ? '영혼' : '운명'} ZR L${level} Peak — ${sub.sign}`,
        english: `${lot} ZR L${level} Peak — ${sub.sign}: a high point within the sub-period`,
        polarity: clampPolarity(polarity + 1),
        layer,
        active: win,
        weight: level === 2 ? 0.7 : 0.5,
        evidence: {
          module: 'astro-zr',
          planets: [sub.ruler],
          detail: {
            lot,
            lotKo,
            level,
            event: 'peak',
            sign: sub.sign,
            ruler: sub.ruler,
            parentSign: sub.parentSign,
            translationKey: 'zrPeak',
          },
        },
      })
    }

    if (sub.isLoosingOfTheBond) {
      signals.push({
        id: `astro.zr.${baseKey}.l${level}.loosing.${parent.sign}.${sub.index}.${sub.sign}`,
        source: 'astro',
        kind: 'zodiacal-releasing',
        name: `ZR ${lot} L${level} Loosing-of-the-Bond: ${sub.sign}`,
        korean: `${lot === 'Spirit' ? '영혼' : '운명'} ZR L${level} 결 풀림 — ${sub.sign}`,
        english: `${lot} ZR L${level} Loosing-of-the-Bond — ${sub.sign}: a turning point within the sub-period`,
        polarity: clampPolarity(polarity === 0 ? -2 : polarity + Math.sign(polarity)),
        layer,
        active: win,
        weight: level === 2 ? 0.8 : 0.6,
        evidence: {
          module: 'astro-zr',
          planets: [sub.ruler],
          detail: {
            lot,
            lotKo,
            level,
            event: 'loosing-of-bond',
            sign: sub.sign,
            ruler: sub.ruler,
            parentSign: sub.parentSign,
            translationKey: 'zrLoosingOfBond',
          },
        },
      })
    }
  }
  return signals
}

const astroZRExtractor: SignalExtractor = {
  source: 'astro',
  kind: 'zodiacal-releasing',
  extract(ctx: ExtractorContext): ActiveSignal[] {
    const { natal, range } = ctx
    // 섹트 미상(OD-5) — Spirit/Fortune lot(ZR 시작점)이 낮/밤 공식이라 계산하지 않는다.
    if (natal.astro.sect === null) return []
    const isDayChart = natal.astro.sect === 'day'
    const lots = calculateArabicLots(natal.astro.chart, isDayChart)
    const spirit = lots.find((l) => l.name === 'Spirit')
    const fortune = lots.find((l) => l.name === 'Fortune')

    // 실제 생일 앵커(감사 A-2) — 출생년 1/1 앵커는 12월생의 모든 ZR 경계를 최대
    // ~12개월 조기 발화시켰다. 정오 UTC 근사(연 스케일에서 시간 오차 무의미).
    const birthAnchorMs = Date.UTC(
      natal.input.year,
      (natal.input.month ?? 1) - 1,
      natal.input.date ?? 1,
      12
    )
    const all: ActiveSignal[] = []

    for (const lot of [
      spirit ? { lotName: 'Spirit' as ZRStartLot, sign: spirit.sign as ZodiacKo } : undefined,
      fortune ? { lotName: 'Fortune' as ZRStartLot, sign: fortune.sign as ZodiacKo } : undefined,
    ]) {
      if (!lot) continue

      const { signals: l1signals, periods } = emitL1Signals({
        lot: lot.lotName,
        startSign: lot.sign,
        birthAnchorMs,
        range,
      })
      all.push(...l1signals)

      // L2/L3: range 와 겹치는 L1 만 펼쳐 비용 절약.
      const rangeStartAge =
        (new Date(range.start).getTime() - birthAnchorMs) / (365.25 * 86400 * 1000)
      const rangeEndAge = (new Date(range.end).getTime() - birthAnchorMs) / (365.25 * 86400 * 1000)

      for (const parentL1 of periods) {
        if (parentL1.endYear < rangeStartAge || parentL1.startYear > rangeEndAge) continue
        const l2List = calculateZRSubPeriods(parentL1)
        all.push(
          ...emitSubSignals({
            lot: lot.lotName,
            level: 2,
            parent: parentL1,
            subPeriods: l2List,
            birthAnchorMs,
            range,
          })
        )

        for (const parentL2 of l2List) {
          if (parentL2.endYear < rangeStartAge || parentL2.startYear > rangeEndAge) continue
          // L3 = L2 의 1/12 단위(2.5일) — 한 L2 안 L3 는 보통 6~20개.
          const l3List = calculateZRSubPeriodsL3(parentL2)
          all.push(
            ...emitSubSignals({
              lot: lot.lotName,
              level: 3,
              parent: parentL2,
              subPeriods: l3List,
              birthAnchorMs,
              range,
            })
          )
        }
      }
    }

    return all
  },
}

export default astroZRExtractor
