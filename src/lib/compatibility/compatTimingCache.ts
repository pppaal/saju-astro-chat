/**
 * 궁합 == Timing == 블록 캐시(LEAN+ §6) — 두 사람 출생 입력 + 보는 사람 tz 의 '오늘'이 같으면
 * 블록 바이트가 같다. 천체력 스캔(느린 트랜짓·정확각·식)이 무거워, 같은 페어의 그날 두 번째
 * 턴부터는 Redis(없으면 redis-cache 의 메모리 폴백)에서 읽는다.
 *
 * 키: compat:timing:<포맷 vN>:<엔진 태그>:<lang>:<소스>:<fpA>|<fpB>:<viewerTz>:<오늘>
 *  - 지문은 운명상담사 키와 같은 규칙(날짜·앵커 시각·성별·tz·좌표) + 시간/도시 미상 플래그.
 *  - 이름은 넣지 않는다 — Timing 줄은 A/B 라벨만 쓴다.
 * TTL: 하루(CACHE_TTL.CALENDAR_DATA). 한 섹션이라도 실패했으면 60 s(곧 다시 빌드).
 * 캐시 계층이 실패해도(모킹·장애) 빌드 결과를 그대로 돌려준다 — 캐시는 최적화일 뿐.
 * Timing 줄 포맷이 바뀌면 COMPAT_TIMING_FORMAT_VERSION 을 올린다.
 */
import { cacheGet, cacheSet, CACHE_TTL } from '@/lib/cache/redis-cache'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'
import { logger } from '@/lib/logger'
import type { CompatTimingResult } from './compatTiming'

// v1→v2: 다음 세운과 같은 월운 줄은 세운 줄을 가리킴, 시간 미상 쪽 ~달 범위 트랜짓 창 줄.
// v2→v3: 향후 월운 원국 관계 줄 → 맨 끝 == COUPLE MONTHS (decided in code) ==(커플 태그·배우자 자리).
export const COMPAT_TIMING_FORMAT_VERSION = 'v3'
const NEGATIVE_TTL_SEC = 60

export interface CompatTimingKeyPerson {
  date: string
  /** 계산 앵커 'HH:MM'(시간 미상이면 정오 앵커). */
  time: string
  gender: string
  timeZone: string
  latitude: number
  longitude: number
  timeUnknown: boolean
  cityUnknown: boolean
}

function fingerprint(p: CompatTimingKeyPerson): string {
  return [
    p.date,
    p.time,
    p.gender === 'female' ? 'female' : 'male',
    p.timeZone,
    p.latitude,
    p.longitude,
    p.timeUnknown ? 'tU' : 'tK',
    p.cityUnknown ? 'cU' : 'cK',
  ].join('|')
}

export function compatTimingCacheKey(opts: {
  lang: 'ko' | 'en'
  saju: boolean
  astro: boolean
  a: CompatTimingKeyPerson
  b: CompatTimingKeyPerson
  viewerTz: string
  localDate: string
}): string {
  const srcTag = `s${opts.saju ? 1 : 0}${opts.astro ? 1 : 0}`
  return `compat:timing:${COMPAT_TIMING_FORMAT_VERSION}:${ENGINE_VERSION_TAG}:${opts.lang}:${srcTag}:${fingerprint(opts.a)}|${fingerprint(opts.b)}:${opts.viewerTz}:${opts.localDate}`
}

// 같은 키의 동시 빌드는 하나로(single-flight) — 인스턴스-로컬.
const inFlight = new Map<string, Promise<string>>()

export async function cachedCompatTiming(
  key: string,
  build: () => Promise<CompatTimingResult>
): Promise<string> {
  try {
    const hit = await cacheGet<string>(key)
    if (typeof hit === 'string') return hit
  } catch (err) {
    logger.warn('[compatTimingCache] read failed — building', {
      err: err instanceof Error ? err.message : String(err),
    })
  }
  const running = inFlight.get(key)
  if (running) return running
  const p = (async () => {
    const r = await build()
    try {
      await cacheSet(key, r.text, r.degraded ? NEGATIVE_TTL_SEC : CACHE_TTL.CALENDAR_DATA)
    } catch (err) {
      logger.warn('[compatTimingCache] write failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
    return r.text
  })()
  inFlight.set(key, p)
  try {
    return await p
  } finally {
    inFlight.delete(key)
  }
}
