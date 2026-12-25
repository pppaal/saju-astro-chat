// src/lib/compatibility/compatAstroFacts.ts
//
// 궁합 "재료 준비실 (점성편)" — 두 사람의 natal chart 를 한 번에 모아
// 정제된 facts 페어로. compatSajuFacts 의 점성 짝.
//
// 옛 코드는 route.ts 안에서 `calculateNatalChart` 를 두 번 await + `toChart`
// 두 번 + 결과를 `formatAstroSynastry` / `formatCompositeChart` 입력으로
// 분배했다. 라우트가 (a) Swiss Ephemeris 호출 보일러, (b) 위·경도 dup
// 전달, (c) 시각 파싱(`Y/M/D/h/mi`) 까지 떠안고 있어 두 formatter 가
// raw 엔진 입력 shape 에 그대로 묶여 있었다. 본 모듈이 그걸 흡수.
//
// 본 모듈은 **포매팅 0**. text 0. chart 인스턴스 + meta 만 반환.
// chart 는 출생 순간·좌표(meta)를 싣는다 — 시너스트리 추가점(카이런·릴리스·행운점·버텍스·
// 남교점)이 jdUT 를 요구한다(재감사 CS-5). 시간·도시 미상 마스킹은 포매터가 placeMask 로 한다.

import { toChart, type NatalChartData } from '@/lib/astrology/foundation/astrologyService'
import { cachedCalculateNatalChart } from '@/lib/astrology/cached'
import type { Chart } from '@/lib/astrology/foundation/types'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { astroAnchorTime } from '@/lib/saju/birthTimeAnchor'
import { logger } from '@/lib/logger'
import { moonRangeOverBirthDay, type MoonDayRange } from '@/lib/destiny/natalMoonRange'

export interface CompatAstroPersonInput {
  birthDate: string // 'YYYY-MM-DD'
  birthTime: string // 'HH:MM'
  latitude: number
  longitude: number
  timezone: string
  /** 시간 미상 — true 면 남은 시각 문자열이 아니라 정오 앵커로 차트를 계산한다(CONVENTIONS §5). */
  timeUnknown?: boolean
}

interface PersonCompatAstroFacts {
  /** formatAstroSynastry / formatCompositeChart 가 받는 chart 인스턴스. */
  chart: Chart
  /**
   * 엔진 원본 natal(= /api/astrology 의 chartData 와 같은 계산·같은 캐시 키). 코드 판정
   * (compatCodeVerdict)이 차트 팝업과 같은 buildCompatReport 입력을 쓰도록 싣는다.
   */
  natal: NatalChartData
  /** 위·경도 — formatAstroSynastry 가 같이 받음 (house overlay 계산). */
  latitude: number
  longitude: number
  /**
   * 출생시각 미상이면 출생일(현지) 00:00·23:59·12:00 의 달 — 정오 앵커 달 하나로는 사인조차
   * 틀릴 수 있어(하루 ~13°) 컨텍스트는 범위를 싣는다(critic gap 4). 시간을 알면 null.
   */
  moonRange: MoonDayRange | null
}

export interface CompatAstroFacts {
  a: PersonCompatAstroFacts
  b: PersonCompatAstroFacts
}

/**
 * 두 사람 natal chart 를 병렬로 계산해 facts 페어 반환.
 * 어느 한 쪽이라도 실패하면 null — 호출자는 점성 블록 전체를 건너뜀.
 * (옛 route.ts 의 try/catch 동작과 동일.)
 */
export async function collectCompatAstroFacts(
  seedA: CompatAstroPersonInput,
  seedB: CompatAstroPersonInput
): Promise<CompatAstroFacts | null> {
  try {
    if (!isValidSeed(seedA) || !isValidSeed(seedB)) return null
    const [a, b] = await Promise.all([collectOne(seedA), collectOne(seedB)])
    return { a, b }
  } catch (err) {
    logger.warn('[compatAstroFacts] collect failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

function isValidSeed(seed: CompatAstroPersonInput): boolean {
  const [Y, M, D] = seed.birthDate.split('-').map(Number)
  // SSOT 파서 — 직접 split 하면 'HH:MM PM' 이 '45 PM'→NaN 으로 떨어져 *유효한*
  // AM/PM 생시를 가진 사람이 통째로 걸러졌다(시주/ASC 누락). 날짜만 검증.
  // 시간 미상(timeUnknown 또는 빈 값)은 정오 앵커(SSOT) — 정상 경로는 buildPersonSeed 가 이미
  // 앵커를 넣어 준다. 자정 폴백은 tz 변환에서 차트 날짜가 전날로 밀릴 수 있다.
  const { h, m: mi } = parseHourMinute(astroAnchorTime(seed.birthTime, seed.timeUnknown))
  return [Y, M, D, h, mi].every(Number.isFinite)
}

async function collectOne(seed: CompatAstroPersonInput): Promise<PersonCompatAstroFacts> {
  const [Y, M, D] = seed.birthDate.split('-').map(Number)
  const { h, m: mi } = parseHourMinute(astroAnchorTime(seed.birthTime, seed.timeUnknown))
  // 본명 차트 불변 → Redis 30일 캐시. 궁합은 두 사람치를 매번 풀계산하던
  // 가장 무거운 경로라 캐시 효과가 제일 크다(캐시 없으면 graceful 재계산).
  const natalRaw = await cachedCalculateNatalChart({
    year: Y,
    month: M,
    date: D,
    hour: h,
    minute: mi,
    latitude: seed.latitude,
    longitude: seed.longitude,
    timeZone: seed.timezone,
  })
  // meta(출생 순간·좌표)를 실어야 시너스트리 추가점이 돈다 — 예전 toChart 는 meta 를 버려
  // expandChart 가 늘 jdUT==null 로 빠져나갔다(재감사 CS-5).
  const chart = toChart(natalRaw, { withMeta: true })
  const moonRange = seed.timeUnknown
    ? moonRangeOverBirthDay({
        year: Y,
        month: M,
        date: D,
        latitude: seed.latitude,
        longitude: seed.longitude,
        timeZone: seed.timezone,
      })
    : null
  return {
    chart,
    natal: natalRaw,
    latitude: seed.latitude,
    longitude: seed.longitude,
    moonRange,
  }
}
