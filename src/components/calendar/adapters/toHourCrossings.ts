/**
 * 시간별 사주 × 점성 교차 — Day tier 의 '시(時) 교차' 원료.
 *
 * 사주 측: 그 날 12 시진 중 의미 있는(용신 부합/기피) 시진 — 일진 cell 안에
 *   이미 들어있는 hourly pillar-sibsin 신호(sajuHourExtractor)에서 그대로 뽑는다.
 *   (polarity 0 중립은 extractor 가 미리 걸러냄 → '켜지는 시간'만 남음.)
 * 점성 측: 그 시진 한가운데 순간의 상승궁(Ascendant) — 나란히 보여 주는 사실일 뿐이다.
 *   상승궁은 엔진 시진 창의 평균태양시 한가운데 instant(detail.centerUtc)에서 구한다.
 *
 * 교차 아님 (owner 결정 19, 재감사 CC-3): 시진 × 상승궁(룰러) 짝은 교차가 아니다 — 상승궁
 * 룰러는 하늘에서 움직이는 행성이 아니라 그 시각의 지정이다. 그래서 matched 는 늘 false,
 * 교차 해석(crossMeaning)은 싣지 않는다. 예전엔 의미 사전으로 '정관 × 토성' 같은 짝을
 * 교차로 내보내 CROSS_LAYER_BAND 밖(2시간 시진 × 토성·목성)을 교차로 보여 줬다. 시진 교차는
 * 엔진 cross-activation 의 hourly 층(시진 × 빠른 행성, 밴드 안)만이다. 줄 모양
 * (HourCrossItem)은 화면이 읽는 그대로 둔다.
 */

import type { CalendarCell } from '@/lib/calendar-engine/types'
import type { ZodiacKo } from '@/lib/astrology/foundation/types'
import { calcHouses } from '@/lib/astrology/foundation/houses'
import { isoToJD, natalToJD } from '@/lib/astrology/foundation/shared'
import { formatLongitude } from '@/lib/astrology/foundation/utils'
import {
  HOUR_BRANCH_NARRATIVE,
  pickHourNarrative,
} from '@/lib/calendar-engine/data/hourBranchNarrative'
import { SIGN_KO, PLANET_KO } from './shared'

// HOUR_BRANCH_NARRATIVE 키(한글 시지) — 원본 Branch 타입이 미노출이라 동형 재정의.
type HangulBranch =
  | '자'
  | '축'
  | '인'
  | '묘'
  | '진'
  | '사'
  | '오'
  | '미'
  | '신'
  | '유'
  | '술'
  | '해'

/** 한자 시지 → 한글 (HOUR_BRANCH_NARRATIVE 키). */
const HANJA_TO_HANGUL: Record<string, HangulBranch> = {
  子: '자',
  丑: '축',
  寅: '인',
  卯: '묘',
  辰: '진',
  巳: '사',
  午: '오',
  未: '미',
  申: '신',
  酉: '유',
  戌: '술',
  亥: '해',
}

export interface HourCrossItem {
  /** 시진 시간 라벨 — '5-7시 (묘시)'. */
  when: string
  /** 시진 시간 라벨(en) — '5-7am (Rabbit hour)'. */
  whenEn: string
  /** 시주 천간의 일간 기준 십신. */
  sibsin: string
  /** 용신 부합(길) / 기피(주의). */
  tone: 'good' | 'caution'
  /** 그 시각 상승궁 한글 — '게자리'. */
  risingSignKo: string
  /** 그 시각 상승궁 영문 — 'Cancer'. */
  risingSignEn: string
  /** 상승궁 룰러 한글 — '달'. */
  ruler: string
  /** 상승궁 룰러 영문 — 'Moon'. */
  rulerEn: string
  /** 시진 흐름 한 줄(사주 narrative, ko). */
  narrative?: string
  /** 시진 흐름 한 줄(en). */
  narrativeEn?: string
  /** |polarity| — 메인에 가장 센 시진만 추리는 용. */
  strength: number
  /** 진짜 교차인지 — 시진 × 상승궁 룰러는 교차가 아니므로 늘 false (CC-3). */
  matched: boolean
  /** matched 일 때 사전 해석 한 줄 (mapping.meaning.ko). */
  crossMeaning?: string
  /** matched 일 때 사전 해석 한 줄 (mapping.meaning.en). */
  crossMeaningEn?: string
}

/** 전통(헬레니즘) sign ruler — 상승궁 룰러 룩업. */
const SIGN_RULER: Record<ZodiacKo, string> = {
  Aries: 'Mars',
  Taurus: 'Venus',
  Gemini: 'Mercury',
  Cancer: 'Moon',
  Leo: 'Sun',
  Virgo: 'Mercury',
  Libra: 'Venus',
  Scorpio: 'Mars',
  Sagittarius: 'Jupiter',
  Capricorn: 'Saturn',
  Aquarius: 'Saturn',
  Pisces: 'Jupiter',
}

interface HourSignalDetail {
  /** 구 셀(엔진이 실제 창을 싣기 전) — 명목 시작 시. */
  startHour?: number
  windowLabel?: string
  hourBranch?: string
  hourStem?: string
  /** 그 시진 한 번(2시간)의 실제 시계 창 'HH:MM' — saju-hour 추출기(재감사 TP-8). */
  clockStart?: string
  clockEnd?: string
  /** 자정에서 나뉜 조각의 그날 안 시계 구간 'HH:MM'(끝은 '24:00' 가능). */
  pieceStart?: string
  pieceEnd?: string
  /** 그 시진의 평균태양시 한가운데 instant(UTC ISO) — 상승궁을 구하는 순간. */
  centerUtc?: string
  /** 자정에서 나뉜 조각이면 그 조각 표식('early' | 'late'). */
  segment?: string
  /** evidence 를 비운 월 셀의 시진 십성(엔진 stripEvidence) — evidence.sibsin 대신. */
  hourSibsin?: string
}

/**
 * 일진 cell 의 hourly 시진 신호 + 그 시각 상승궁 → 시간별 교차 리스트.
 *
 * @param dayCell      포커스 일자의 CalendarCell (signals 에 hourly 시진 포함)
 * @param focusDayIso  'YYYY-MM-DD'
 * @param loc          본명 위치(상승점은 위·경도·tz 의존) — natal.astro.location
 * @param opts.placeUnreliable  출생시각/출생지 미상(natal.astro.placeUnreliable) — 좌표가
 *   기본값 폴백이라 그 시각 상승궁·룰러를 구하지 않는다. 시진은 사주 한 줄만 남는다(엔진 감사 F1).
 */
export function buildHourCrossings(
  dayCell: CalendarCell,
  focusDayIso: string,
  loc: { latitude: number; longitude: number; timeZone: string },
  opts: { placeUnreliable?: boolean } = {}
): HourCrossItem[] {
  const placeUnreliable = opts.placeUnreliable === true
  const [year, month, date] = focusDayIso.split('-').map(Number)
  if (!year || !month || !date) return []

  // 시각순 — 엔진 신호의 실제 창 시작(자정에서 나뉜 지지는 00:00 조각이 먼저). 엔진은 더 이상
  // detail.startHour 를 싣지 않으므로(재감사 TP-8) 그 값으로 정렬하면 모두 0시로 몰린다.
  const hourSigs = dayCell.signals
    .filter((s) => s.kind === 'pillar-sibsin' && s.layer === 'hourly')
    .sort((a, b) => Date.parse(a.active.start) - Date.parse(b.active.start))

  const rows: HourCrossItem[] = []
  // 같은 時柱의 두 조각은 한 줄 — 시각순 첫 조각을 남긴다. 子初換日(CONVENTIONS §1)이라
  // 자정에서 나뉜 지지의 두 조각은 서로 다른 사주 날짜의 時柱여서 각자 한 줄이 되고, 라벨은
  // 그날 안 조각 구간(pieceStart–pieceEnd — '00:00–01:32' · '23:32–24:00', owner O-2)이다.
  const seenPillar = new Set<string>()
  for (const s of hourSigs) {
    const det = (s.evidence?.detail ?? {}) as HourSignalDetail
    if (det.hourBranch && det.hourStem) {
      const pillarKey = `${det.hourStem}${det.hourBranch}`
      if (seenPillar.has(pillarKey)) continue
      seenPillar.add(pillarKey)
    }
    const startHour =
      typeof det.startHour === 'number'
        ? det.startHour
        : det.clockStart
          ? Number(det.clockStart.slice(0, 2))
          : 0
    // KO 라벨은 엔진이 만든 실제 창 라벨(windowLabel — '05:32–07:32 (묘시)', 자정에서 나뉜
    // 조각은 '00:00–01:32 (자시)').
    const when = det.windowLabel ?? `${startHour}시`
    // evidence 를 비운 월 셀은 십성을 detail.hourSibsin 에 싣는다(엔진 stripEvidence, v21).
    const sibsin = s.evidence?.sibsin ?? det.hourSibsin ?? ''

    // en 시진 라벨 + en narrative — 한자 시지 → 한글 키로 HOUR_BRANCH_NARRATIVE 룩업.
    const branchHangul = det.hourBranch ? HANJA_TO_HANGUL[det.hourBranch] : undefined
    const nar = branchHangul ? HOUR_BRANCH_NARRATIVE[branchHangul] : undefined
    // EN 라벨은 KO 와 같은 실제 시계 구간 — 자정에서 나뉜 조각은 그날 안 구간, 아니면 시진 창.
    const span =
      det.segment && det.pieceStart && det.pieceEnd
        ? `${det.pieceStart}–${det.pieceEnd}`
        : det.clockStart && det.clockEnd
          ? `${det.clockStart}–${det.clockEnd}`
          : undefined
    const whenEn = nar ? (span ? `${span} (${nar.nameEn})` : nar.nameEn) : (span ?? when)
    // 시지가 사전에 매핑되면 시진 narrative 를, 아니면(미매핑 한자) KO 가 s.korean 을
    // 쓰는 것과 대칭으로 s.english 로 폴백 — EN narrative 가 비지 않게 한다.
    const narrativeEn = branchHangul ? pickHourNarrative(branchHangul, s.polarity, 'en') : s.english

    // 그 시진 한가운데 순간의 상승궁 — 엔진의 평균태양시 한가운데 instant(centerUtc). 구 셀
    // (centerUtc 없음)은 이 조각 peak 의 벽시계로.
    let risingSignKo = ''
    let risingSignEn = ''
    let ruler = ''
    let rulerEn = ''
    try {
      if (placeUnreliable) throw new Error('place unreliable — no rising sign')
      const peakIso = s.active.peak ?? ''
      const jd = det.centerUtc
        ? isoToJD(det.centerUtc, 'UTC')
        : natalToJD({
            year,
            month,
            date,
            hour: Number(peakIso.slice(11, 13)),
            minute: Number(peakIso.slice(14, 16)),
            latitude: loc.latitude,
            longitude: loc.longitude,
            timeZone: loc.timeZone,
          })
      const houses = calcHouses(jd, loc.latitude, loc.longitude)
      const sign = formatLongitude(houses.ascendant).sign as ZodiacKo
      risingSignKo = SIGN_KO[sign] ?? sign
      risingSignEn = sign // formatLongitude.sign 은 영문('Cancer')
      rulerEn = SIGN_RULER[sign]
      ruler = PLANET_KO[rulerEn] ?? rulerEn
    } catch {
      // 출생지 미상·상승점 계산 실패(고위도·ephemeris) 시 사주만으로 한 줄은 유지.
    }

    rows.push({
      when,
      whenEn,
      sibsin,
      tone: s.polarity > 0 ? 'good' : 'caution',
      risingSignKo,
      risingSignEn,
      ruler,
      rulerEn,
      narrative: s.korean,
      narrativeEn,
      strength: Math.abs(s.polarity),
      // 시진 × 상승궁 룰러는 교차가 아니다(CC-3) — 교차 표시·사전 해석 없음.
      matched: false,
    })
  }

  return rows
}
