/**
 * 궁합 상담사의 시기 블록 캐시(LEAN+ §6) — == Timing ==(커플 달마다 포함)과 == COUPLE YEARS ==(커플
 * 연애의 해와 계산이 고른 때 포함). 두 사람 출생 입력 + 보는 사람 tz 의 '오늘'이 같으면 블록 바이트가 같다. 천체력
 * 스캔(느린 트랜짓·정확각·식, 해마다 목성·토성 하우스)이 무거워, 같은 페어의 그날 두 번째 턴부터는
 * Redis(없으면 redis-cache 의 메모리 폴백)에서 읽는다.
 *
 * 키: compat:<timing|years>:<포맷 vN>:<엔진 태그>:<lang>:<소스·연애 신호>:<fpA>|<fpB>:<viewerTz>:<오늘>
 *  - 지문은 운명상담사 키와 같은 규칙(날짜·앵커 시각·성별·tz·좌표) + 시간/도시 미상 플래그.
 *  - 연애 신호를 싣는 사이인지(love)도 키에 든다 — 같은 두 사람을 연인으로도 친구로도 물을 수 있다.
 *  - 성별을 받지 못한 사람은 따로 구분한다 — 계산은 기본값과 같아도 '계산이 고른 때'의 줄이 다르다.
 *  - 이름은 넣지 않는다 — 두 블록은 A/B 라벨만 쓰고, 고른 때의 이름 자리({A} · {B})는 꺼낸 뒤에 채운다.
 *  - Timing 은 한 값에 두 부분이 들 수 있다 — 늘 싣는 줄, 그리고 표지 줄 뒤의 행성 자세히(splitSkyDetail).
 * TTL: 하루(CACHE_TTL.CALENDAR_DATA). 한 섹션이라도 실패했으면 60 s(곧 다시 빌드).
 * 캐시 계층이 실패해도(모킹·장애) 빌드 결과를 그대로 돌려준다 — 캐시는 최적화일 뿐.
 * Timing 줄 포맷이 바뀌면 COMPAT_TIMING_FORMAT_VERSION 을, 커플 해마다·연애의 해 줄 포맷이 바뀌면
 * COMPAT_YEARS_FORMAT_VERSION 을 올린다(같은 칸 함수를 쓰므로 periodFacts 의 말이 바뀌면 둘 다).
 */
import { cacheGet, cacheSet, CACHE_TTL } from '@/lib/cache/redis-cache'
import { ENGINE_VERSION_TAG } from '@/lib/cache/engineVersions'
import { logger } from '@/lib/logger'
import type { CompatTimingResult } from './compatTiming'

// v1→v2: 다음 세운과 같은 월운 줄은 세운 줄을 가리킴, 시간 미상 쪽 ~달 범위 트랜짓 창 줄.
// v2→v3: 향후 월운 원국 관계 줄 → 맨 끝 == COUPLE MONTHS (decided in code) ==(커플 태그·배우자 자리).
// v3→v4: COUPLE MONTHS 가 판정 태그 대신 두 사람의 사실 칸(오는 기운과 역할·십성·원국 관계·연애 신호·
//        그달의 느린 행성). 키에 연애 신호를 싣는 사이인지가 들어간다.
// v4→v5: 커플 달마다의 달 줄이 첫날~끝날을 적는다.
// v5→v6: 이름표만 보통 말로('들어오는 오행', '행성'/'planets'); 값은 같다.
// v6→v7: '들어오는 오행' → '그 시기의 오행', 공망·일지의 뜻, 합·충이 어떤 일인지, 용신·기신 색인 이름, 12월 하순의
//        '올해'; 값은 같다.
// v7→v8: 커플 달마다의 칸에 삶의 영역별 한마디(periodFacts lifeAreaWords); 값은 같다.
// v8→v9: 둘 다 볼 때 행성만의 자세한 줄(식 · 네 번째부터의 느린 트랜짓 · 정확각 · ~달 창)을 표지 뒤로 나눈다; 값은 같다.
export const COMPAT_TIMING_FORMAT_VERSION = 'v9'
// v1→v2: 해마다의 목성·토성 하우스를 지나는 순서대로 적는다.
// v2→v3: 이름표만 보통 말로('들어오는 오행', '용신 오행이 들어옴'); 값은 같다.
// v3→v4: v7 과 같은 이름표; 나이는 '그해 생일에 되는 나이'; 값은 같다.
// v4→v5: v8 과 같은 한마디를 관계 글자 대신 적는다; 값은 같다.
// v5→v6: 연애의 해 뒤에 '계산이 고른 때'(couplePickedTimes); 앞의 두 표는 바이트 그대로.
// v6→v7: '계산이 고른 때'의 이름표만(힘든 때 → 조심할 때, 식 올리기 힘든 때 → 식은 피하면 좋은 때); 값은 같다.
// v7→v8: 해마다 줄을 15년 뒤까지만 적는다(대운 줄 · 고른 때는 그대로).
export const COMPAT_YEARS_FORMAT_VERSION = 'v8'
const NEGATIVE_TTL_SEC = 60

export interface CompatTimingKeyPerson {
  date: string
  /** 계산 앵커 'HH:MM'(시간 미상이면 정오 앵커). */
  time: string
  gender: string
  /** 성별을 받지 못해 기본값으로 계산한 사람. */
  sexUnknown?: boolean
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
    `${p.gender === 'female' ? 'female' : 'male'}${p.sexUnknown ? '?' : ''}`,
    p.timeZone,
    p.latitude,
    p.longitude,
    p.timeUnknown ? 'tU' : 'tK',
    p.cityUnknown ? 'cU' : 'cK',
  ].join('|')
}

export interface CompatBlockKeyInput {
  lang: 'ko' | 'en'
  saju: boolean
  astro: boolean
  /** 연애 신호를 싣는 사이인가. */
  love: boolean
  /** 이미 부부인가 — 결혼 줄이 빠진다. */
  married?: boolean
  a: CompatTimingKeyPerson
  b: CompatTimingKeyPerson
  viewerTz: string
  localDate: string
}

function blockKey(block: string, version: string, opts: CompatBlockKeyInput): string {
  const srcTag = `s${opts.saju ? 1 : 0}${opts.astro ? 1 : 0}l${opts.love ? 1 : 0}${opts.married ? 'm1' : ''}`
  return `compat:${block}:${version}:${ENGINE_VERSION_TAG}:${opts.lang}:${srcTag}:${fingerprint(opts.a)}|${fingerprint(opts.b)}:${opts.viewerTz}:${opts.localDate}`
}

export const compatTimingCacheKey = (opts: CompatBlockKeyInput): string =>
  blockKey('timing', COMPAT_TIMING_FORMAT_VERSION, opts)

export const compatYearsCacheKey = (opts: CompatBlockKeyInput): string =>
  blockKey('years', COMPAT_YEARS_FORMAT_VERSION, opts)

/** 늘 싣는 줄과 행성 자세히의 경계 줄. */
const SKY_DETAIL_MARK = '\n#!planets\n'

/** 캐시에서 꺼낸 Timing 값 → 늘 싣는 줄 · 행성을 묻는 턴에만 싣는 줄(없으면 ''). */
export function splitSkyDetail(cached: string): { text: string; skyDetail: string } {
  const [text, skyDetail = ''] = cached.split(SKY_DETAIL_MARK)
  return { text, skyDetail }
}

// 같은 키의 동시 빌드는 하나로(single-flight) — 인스턴스-로컬.
const inFlight = new Map<string, Promise<string>>()

export async function cachedCompatBlock(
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
    const value = r.skyDetail ? `${r.text}${SKY_DETAIL_MARK}${r.skyDetail}` : r.text
    try {
      await cacheSet(key, value, r.degraded ? NEGATIVE_TTL_SEC : CACHE_TTL.CALENDAR_DATA)
    } catch (err) {
      logger.warn('[compatTimingCache] write failed', {
        err: err instanceof Error ? err.message : String(err),
      })
    }
    return value
  })()
  inFlight.set(key, p)
  try {
    return await p
  } finally {
    inFlight.delete(key)
  }
}
