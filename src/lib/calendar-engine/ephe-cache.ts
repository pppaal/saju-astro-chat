import { calculateTransitChart } from '@/lib/astrology/foundation/transit'
import type { Chart } from '@/lib/astrology/foundation/types'
import type { ExtractorCache } from './types'

/**
 * 트랜짓 차트 — 한 빌드 안에서만 나눠 쓰는 캐시(ExtractorCache).
 *
 *   같은 요청의 여러 추출기(transit, dignity, moon-nodes, fixed-star, arabic-part,
 *   house-transit, 달 위상 등 8개)가 같은 (날짜, 위치) 차트를 한 번만 계산해 함께 쓴다.
 *
 * Redis 를 거치지 않는다(2026-12, 캘린더 속도). 예전엔 차트마다 Redis 를 먼저 물었는데, 한 달
 * 빌드는 날마다 하나씩 차례로 차트를 받으므로 31일이면 왕복이 31번 줄을 섰다. 배포는 서울, Redis 는
 * 먼 곳이라 왕복 하나가 ~0.1–0.2초 — 처음 온 사람의 달력이 여기서만 몇 초를 기다렸다. 정작 차트
 * 하나를 계산하는 데는 ~0.7 ms 다(31장 ~20 ms). 결정적 계산이라 어디서 만들어도 값이 같다.
 */
export async function getCachedTransitChart(args: {
  iso: string
  latitude: number
  longitude: number
  timeZone: string
  inMemoryCache: ExtractorCache
}): Promise<Chart> {
  const { iso, latitude, longitude, timeZone, inMemoryCache } = args
  // timeZone 은 키의 일부여야 한다 — iso 가 tz 없는 wall-clock 문자열이면
  // calculateTransitChart(iso, timeZone) 가 tz 로 JD(행성 위치)를 정한다
  // ('Z'·±hh:mm 이 붙은 절대 순간이면 tz 는 하우스 위치에만 쓰인다). 빼면
  // 같은 iso+좌표·다른 tz 가 키 충돌 → 남의 tz 로 계산된 차트가 서빙됐다
  // (natalChart 키는 이미 timeZone 포함으로 고쳐졌던 동일 버그 클래스).
  const localKey = `transit-chart:${iso}:${latitude}:${longitude}:${timeZone}`

  // InMemoryCache (요청 단위) — resolved Chart 또는 *in-flight* Promise<Chart>.
  //    buildCalendar 는 모든 추출기를 Promise.all 로 동시 실행한다. 값만 캐시하면
  //    (옛 동작) 동시 요청들이 await 완료 *전*엔 전부 미스라, 점성 추출기 8개가
  //    같은 30개 차트를 각자 계산했다(실측 240회 = 8.0× 중복). 프로미스를 즉시
  //    캐시해 동시 요청이 한 계산을 공유하게 한다.
  const memHit = inMemoryCache.get<Chart | Promise<Chart>>(localKey)
  if (memHit) return memHit

  const chartPromise = calculateTransitChart({ iso, latitude, longitude, timeZone })
  // in-flight 프로미스를 즉시 저장 — 동시 요청이 같은 프로미스를 공유(중복 계산 제거).
  inMemoryCache.set(localKey, chartPromise)
  try {
    const chart = await chartPromise
    inMemoryCache.set(localKey, chart) // resolved 값으로 교체 — 이후 요청은 동기 hit.
    return chart
  } catch (err) {
    // 실패한 프로미스를 캐시에 남기면 이후 요청까지 같은 거부로 오염된다.
    // delete 가 없는 인터페이스라 undefined 로 무효화(get → undefined → 미스 → 재계산).
    inMemoryCache.set(localKey, undefined)
    throw err
  }
}
