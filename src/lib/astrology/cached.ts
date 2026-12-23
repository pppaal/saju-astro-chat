/**
 * Cached wrapper for calculateNatalChart — 이 인스턴스 안에서만 기억한다(Redis 왕복 없음).
 *
 * 본명 차트는 같은 입력이면 같은 출력이고 한 장 계산이 ~0.7 ms 다. 예전엔 Redis 를 먼저 물었는데
 * 왕복 하나가 0.1–0.2초라 캐시가 계산보다 수백 배 비쌌다(캘린더 속도, 2026-12). 궁합 · 상담사 ·
 * 캘린더 · advanced astrology 라우트가 모두 이 함수를 쓴다.
 */

import { calculateNatalChart } from './foundation/astrologyService'
import type { NatalChartInput, NatalChartData } from './foundation/astrologyService'
import { calculateOrRecall, CacheKeys, CACHE_TTL } from '@/lib/cache/redis-cache'

const pad = (v: number) => String(v).padStart(2, '0')

export async function cachedCalculateNatalChart(input: NatalChartInput): Promise<NatalChartData> {
  const dateStr = `${input.year}-${pad(input.month)}-${pad(input.date)}`
  const timeStr = `${pad(input.hour)}:${pad(input.minute)}`
  return calculateOrRecall(
    CacheKeys.natalChart(dateStr, timeStr, input.latitude, input.longitude, input.timeZone),
    async () => calculateNatalChart(input),
    CACHE_TTL.NATAL_CHART
  )
}
