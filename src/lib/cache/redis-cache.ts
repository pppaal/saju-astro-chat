/**
 * Redis caching utilities for expensive calculations
 * Saju, Tarot, Destiny Map results
 *
 * Uses @upstash/redis (HTTP/REST) — no persistent connections needed.
 */

import { Redis } from '@upstash/redis'
import { logger } from '@/lib/logger'
import type { CacheResult, CacheWriteResult } from './types'
import { NATAL_CHART_CACHE_VERSION, SAJU_ENGINE_VERSION } from '@/lib/cache/engineVersions'
import { CALCULATION_STANDARDS } from '@/lib/config/calculationStandards'

let redis: Redis | null = null

/**
 * Base64 encoding that works in both Node.js and browser
 */
function safeBase64Encode(str: string): string {
  if (typeof window !== 'undefined' && typeof window.btoa !== 'undefined') {
    return btoa(str)
  }
  return Buffer.from(str, 'utf-8').toString('base64')
}

/**
 * Get or create Upstash Redis client (singleton, stateless HTTP — no connection management needed)
 */
function getRedisClient(): Redis | null {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return null
  }

  if (redis) {
    return redis
  }

  redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  })

  return redis
}

/**
 * Gracefully disconnect Redis client
 * No-op for Upstash (HTTP-based, no persistent connection)
 */
export async function disconnectRedis(): Promise<void> {
  // Upstash uses HTTP REST — nothing to disconnect
  redis = null
  // L1(인메모리) 도 함께 비운다 — 캐시 레이어 전체 리셋. 테스트 afterEach 가
  // 이걸 호출해 케이스 간 L1 누수를 막고, 운영에선 사실상 호출되지 않는다.
  l1Store.clear()
}

/**
 * Cache configuration for different data types
 */
export const CACHE_TTL = {
  TAROT_READING: 60 * 60 * 24, // 1 day (oracle)
  CALENDAR_DATA: 60 * 60 * 24, // 1 day (counselor realtime daily context, calendar route)
  NATAL_CHART: 60 * 60 * 24 * 30, // 30 days (counselor stable context)
} as const

// ── L1: process-local in-memory cache (Redis 앞단) ─────────────────────────
// 왜: cacheOrCalculate 는 Redis(L2) 가 없으면(Upstash 미설정) 매 요청 통째로
// 재계산하고, 인메모리 폴백이 없었다. 그 결과 사주·점성·캘린더가 같은 warm
// 인스턴스 안에서도 반복 재계산돼 모든 페이지가 느렸다. L1 은 (1) Redis 없는
// 환경에서도 인스턴스 수명 동안 재계산을 막고, (2) Redis 가 있어도 hot 키의
// 원격 HTTP 왕복을 없앤다.
//
// 안전성: 캐싱 대상은 결정적·immutable 계산(natal/saju/transit) 또는 키에
// 날짜가 박힌 항목뿐이라 staleness 가 없다. 다만 출생정보 수정 등 무효화가
// 일어나도 L1(인스턴스 로컬)은 SCAN-DEL 대상이 아니므로, L1 TTL 을 5분으로
// 짧게 캡해 무효화 지연을 ≤5분으로 묶는다(버스트·새로고침·궁합 4~5콜 fan-out
// 은 전부 수초 내라 5분이면 충분히 잡는다). 호출자 간 참조 공유/변이를 막기
// 위해 JSON 문자열로 저장하고 읽을 때 parse 한다(Redis get 과 동일 의미론).
const L1_MAX_ENTRIES = 500
const L1_MAX_TTL_MS = 5 * 60 * 1000
type L1Entry = { json: string; expiresAt: number }
const l1Store = new Map<string, L1Entry>()

function l1Get<T>(key: string): T | null {
  const e = l1Store.get(key)
  if (!e) return null
  if (e.expiresAt <= Date.now()) {
    l1Store.delete(key)
    return null
  }
  // LRU 갱신 — 최근 사용 키를 Map 끝으로 옮겨 가장 오래된 항목부터 evict.
  l1Store.delete(key)
  l1Store.set(key, e)
  try {
    return JSON.parse(e.json) as T
  } catch {
    return null
  }
}

function l1Set(key: string, value: unknown, ttlSeconds: number): void {
  let json: string
  try {
    json = JSON.stringify(value)
  } catch {
    return // 직렬화 불가(순환 등) → L1 skip
  }
  if (l1Store.size >= L1_MAX_ENTRIES && !l1Store.has(key)) {
    const oldest = l1Store.keys().next().value
    if (oldest !== undefined) l1Store.delete(oldest)
  }
  const ttlMs = Math.min(ttlSeconds * 1000, L1_MAX_TTL_MS)
  l1Store.set(key, { json, expiresAt: Date.now() + ttlMs })
}

function l1Del(key: string): void {
  l1Store.delete(key)
}

/**
 * Validate cache key format
 */
function validateCacheKey(key: string): void {
  if (!key || typeof key !== 'string') {
    throw new Error('Cache key must be a non-empty string')
  }
  if (key.length > 512) {
    throw new Error('Cache key too long (max 512 characters)')
  }
  // Prevent key injection attacks
  if (key.includes('\n') || key.includes('\r')) {
    throw new Error('Cache key contains invalid characters')
  }
}

/**
 * 로그에 적는 키 이름 — 앞의 고정 낱말과 버전까지만.
 *
 * 키의 나머지에는 생년월일·태어난 시각·회원 id·질문이 들어 있다. 로그에는 어떤 종류의 캐시였는지만
 * 있으면 되므로 그 뒤는 버린다: 'saju:v6:1990-…' → 'saju:v6', 'social:lock:drafts:2026-…' →
 * 'social:lock:drafts'. 글자와 줄표로 된 짧은 조각만 고정 낱말로 친다(id·날짜·좌표는 걸러진다).
 */
export function cacheKeyKind(key: string): string {
  const words: string[] = []
  for (const part of String(key).split(':')) {
    if (words.length > 0 && /^v(?:\d{1,4}|\*)$/.test(part)) {
      words.push(part)
      break
    }
    if (words.length === 4 || !/^[a-z][a-z-]{0,15}$/i.test(part)) break
    words.push(part)
  }
  return words.join(':') || 'unknown'
}

/**
 * 로그용 오류. Redis 클라이언트는 오류 글 끝에 보낸 명령(키와 값)이나 받은 답을 그대로 붙인다 —
 * 그 앞까지만 남긴다. Error 로 돌려주는 이유: logger 는 Error 를 보고 오류 수집기로 보낸다.
 */
function errorForLog(error: unknown): Error {
  const source = error instanceof Error ? error : new Error(String(error))
  const reason = source.message.replace(/(?:,? command was:|[[{"])[\s\S]*$/, '').trim()
  const clean = new Error(reason)
  clean.name = source.name
  // 스택의 첫 줄에도 원래 글이 들어 있다 — 어디서 났는지 알려 주는 줄만 옮긴다.
  const frames = (source.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line))
  clean.stack = [`${clean.name}: ${reason}`, ...frames].join('\n')
  return clean
}

/**
 * Cache get with structured result — distinguishes miss from error.
 */
export async function cacheGetResult<T>(key: string): Promise<CacheResult<T>> {
  try {
    validateCacheKey(key)

    // L1 먼저 — 인스턴스 로컬 hit 이면 Redis 왕복 자체를 생략.
    const local = l1Get<T>(key)
    if (local !== null) {
      return { hit: true, data: local }
    }

    const client = getRedisClient()
    if (!client) {
      return { hit: false, data: null }
    }

    const data = await client.get<T>(key)
    if (data === null || data === undefined) {
      return { hit: false, data: null }
    }

    // Redis hit → L1 채움(다른 인스턴스가 쓴 값도 이 인스턴스에서 hot 화).
    // 남은 TTL 을 모르므로 L1 캡(5분)으로 보수적으로 저장 — immutable 이라 안전.
    l1Set(key, data, L1_MAX_TTL_MS / 1000)

    return { hit: true, data }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    logger.warn('[Redis] Get failed, falling back to uncached path', {
      kind: cacheKeyKind(key),
      error: errorForLog(error),
    })
    return { hit: false, data: null, error: err }
  }
}

/**
 * Cache get — returns value or null (backward-compatible convenience wrapper).
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const result = await cacheGetResult<T>(key)
  return result.hit ? result.data : null
}

/**
 * Cache set with structured result.
 */
export async function cacheSetResult(
  key: string,
  value: unknown,
  ttl: number = 3600
): Promise<CacheWriteResult> {
  try {
    validateCacheKey(key)

    if (ttl <= 0 || ttl > 31536000) {
      // Max 1 year
      throw new Error('TTL must be between 1 second and 1 year')
    }

    // L1 은 Redis 유무와 무관하게 항상 채운다 — Upstash 미설정 환경에서도
    // cacheOrCalculate 가 인스턴스 수명 동안 재계산을 피하는 핵심.
    l1Set(key, value, ttl)

    const client = getRedisClient()
    if (!client) {
      // 반환값은 "durable(L2) 저장 성공" 의미를 유지한다 — shareLink 처럼
      // 인스턴스 간 영속이 필요한 호출자가 ok=false 로 폴백할 수 있어야 한다.
      // (cacheOrCalculate 는 반환값을 무시하므로 L1 이득은 그대로 누린다.)
      return { ok: false, error: new Error('Redis client unavailable') }
    }

    await client.set(key, JSON.stringify(value), { ex: ttl })
    return { ok: true }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    logger.warn('[Redis] Set failed', { kind: cacheKeyKind(key), error: errorForLog(error) })
    return { ok: false, error: err }
  }
}

/**
 * Cache set — returns boolean (backward-compatible convenience wrapper).
 */
export async function cacheSet(key: string, value: unknown, ttl: number = 3600): Promise<boolean> {
  const result = await cacheSetResult(key, value, ttl)
  return result.ok
}

/**
 * 원자적 카운터 증가 (INCR + EXPIRE) — 누적 지표(공유 생성수 등)용.
 * cacheSet 의 JSON 직렬화와 달리 raw 정수를 쓰므로, 읽을 땐 cacheMGetNumbers 로.
 * Redis 없으면 null(집계 skip — best-effort). 반환은 증가 후 값.
 */
export async function cacheIncr(key: string, ttlSeconds: number): Promise<number | null> {
  try {
    validateCacheKey(key)
    const client = getRedisClient()
    if (!client) return null
    const next = await client.incr(key)
    if (ttlSeconds > 0) {
      try {
        await client.expire(key, ttlSeconds)
      } catch {
        /* best-effort — 다음 incr 가 재적용 */
      }
    }
    return typeof next === 'number' ? next : null
  } catch {
    logger.warn('[cache] incr failed')
    return null
  }
}

/**
 * 여러 카운터 키를 한 번에 읽어 숫자 배열로 반환(cacheIncr 와 짝). 키 순서 보존,
 * 없거나 숫자 아님은 0. Redis 없으면 전부 0.
 */
export async function cacheMGetNumbers(keys: string[]): Promise<number[]> {
  try {
    if (!Array.isArray(keys) || keys.length === 0) return []
    keys.forEach(validateCacheKey)
    const client = getRedisClient()
    if (!client) return keys.map(() => 0)
    const vals = await client.mget<(number | string | null)[]>(...keys)
    return keys.map((_, i) => {
      const v = vals?.[i]
      const num = typeof v === 'number' ? v : v != null ? Number(v) : 0
      return Number.isFinite(num) ? num : 0
    })
  } catch {
    logger.warn('[cache] mget numbers failed')
    return keys.map(() => 0)
  }
}

/**
 * INCRBY + EXPIRE (Redis 전용 — L1 우회). 원자적 정수 가감(delta 는 음수 가능, 정수로 반올림).
 * 반환은 증가 후 값, Redis 미설정/오류면 null — 호출자가 "알 수 없음" 으로 처리한다
 * (예: 소셜 예산 장부는 null 이면 예약을 거절하고 off 모드로 간다 — fail closed).
 */
export async function cacheIncrBy(
  key: string,
  delta: number,
  ttlSeconds: number
): Promise<number | null> {
  try {
    validateCacheKey(key)
    if (!Number.isFinite(delta)) return null
    const client = getRedisClient()
    if (!client) return null
    const next = await client.incrby(key, Math.round(delta))
    if (ttlSeconds > 0) {
      try {
        await client.expire(key, Math.ceil(ttlSeconds))
      } catch {
        /* best-effort — 다음 incrby 가 재적용 */
      }
    }
    const n = typeof next === 'number' ? next : Number(next)
    return Number.isFinite(n) ? n : null
  } catch {
    logger.warn('[cache] incrby failed', { kind: cacheKeyKind(key) })
    return null
  }
}

/**
 * SET key value NX EX ttl (Redis 전용 — L1 우회). 락/클레임용.
 * true = 획득, false = 이미 누가 잡고 있음, null = Redis 미설정/오류(알 수 없음 —
 * fail-open/closed 는 호출자가 정한다). 해제는 cacheDel. 값은 cacheSet 과 같은
 * 직렬화(JSON) — cacheGet 으로 읽으면 원래 문자열이 나온다.
 */
export async function cacheSetNx(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<boolean | null> {
  try {
    validateCacheKey(key)
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0 || ttlSeconds > 31536000) {
      throw new Error('TTL must be between 1 second and 1 year')
    }
    const client = getRedisClient()
    if (!client) return null
    const res = await client.set(key, JSON.stringify(value), {
      nx: true,
      ex: Math.ceil(ttlSeconds),
    })
    return res !== null && res !== undefined
  } catch {
    logger.warn('[cache] set nx failed', { kind: cacheKeyKind(key) })
    return null
  }
}

/**
 * cacheMGetNumbers 의 엄격판: Redis 미설정/오류면 0 배열 대신 null 을 돌려준다.
 * "0 원 썼다" 와 "장부를 못 읽었다" 를 구분해야 하는 호출자(소셜 예산 장부)용.
 */
export async function cacheMGetNumbersStrict(keys: string[]): Promise<number[] | null> {
  try {
    if (!Array.isArray(keys) || keys.length === 0) return []
    keys.forEach(validateCacheKey)
    const client = getRedisClient()
    if (!client) return null
    const vals = await client.mget<(number | string | null)[]>(...keys)
    if (!Array.isArray(vals)) return null
    return keys.map((_, i) => {
      const v = vals[i]
      const n = typeof v === 'number' ? v : v != null ? Number(v) : 0
      return Number.isFinite(n) ? n : 0
    })
  } catch {
    logger.warn('[cache] strict mget numbers failed')
    return null
  }
}

/**
 * Cache delete with error result
 */
export async function cacheDelResult(key: string): Promise<CacheWriteResult> {
  try {
    validateCacheKey(key)

    // L1 도 같이 비운다 — 무효화가 인스턴스 로컬 캐시에 막히지 않게.
    l1Del(key)

    const client = getRedisClient()
    if (!client) {
      return { ok: false, error: new Error('Redis client unavailable') }
    }

    await client.del(key)
    return { ok: true }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    logger.warn('[Redis] Delete failed', { kind: cacheKeyKind(key), error: errorForLog(error) })
    return { ok: false, error: err }
  }
}

/**
 * Cache delete — returns boolean (backward-compatible convenience wrapper).
 */
export async function cacheDel(key: string): Promise<boolean> {
  const result = await cacheDelResult(key)
  return result.ok
}

// 값이 그대로일 때만 지운다 — GET 과 DEL 을 한 번에(Lua) 해서 그 사이에 남이 잡은 락을 지우지 않는다.
const DEL_IF_VALUE_LUA =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end"

/**
 * compare-and-delete (Redis 전용 — L1 우회). cacheSetNx 로 잡은 락을 그 주인만 풀 때 쓴다:
 * TTL 이 지나 다른 요청이 같은 키를 다시 잡았으면 지우지 않는다. `value` 는 cacheSetNx 에
 * 넘긴 것과 같은 문자열(저장은 같은 JSON 직렬화). true = 지움, false = 값이 다르거나 키가
 * 없음, null = Redis 미설정/오류.
 */
export async function cacheDelIfValue(key: string, value: string): Promise<boolean | null> {
  try {
    validateCacheKey(key)
    const client = getRedisClient()
    if (!client) return null
    const n = await client.eval(DEL_IF_VALUE_LUA, [key], [JSON.stringify(value)])
    return Number(n) === 1
  } catch {
    logger.warn('[cache] compare-and-delete failed', { kind: cacheKeyKind(key) })
    return null
  }
}

// 락을 아직 내가 쥐고 있을 때만 쓴다 — 오래 걸려 락을 잃은 쓰기가 그 뒤의 새 값을 덮지 못하게 한 번에(Lua).
const SET_IF_LOCKED_LUA =
  "if redis.call('get', KEYS[2]) == ARGV[2] then redis.call('set', KEYS[1], ARGV[1], 'EX', ARGV[3]) return 1 else return 0 end"
// 같은 것, 기한 없이. SET 은 전에 있던 기한도 지운다.
const KEEP_IF_LOCKED_LUA =
  "if redis.call('get', KEYS[2]) == ARGV[2] then redis.call('set', KEYS[1], ARGV[1]) return 1 else return 0 end"

/**
 * 락 안에서 읽고-고치고-쓰는 값의 저장 (Redis 전용 — L1 우회). `lock` 은 cacheSetNx 로 잡은 키와 값.
 * `ttlSeconds` null = 기한 없이 둔다 (지워지면 안 되는 상태용).
 * true = 저장함, false = 락이 이미 남의 것이거나 없음(저장 안 함), null = Redis 미설정/오류(알 수 없음).
 */
export async function cacheSetIfLocked(
  key: string,
  value: unknown,
  ttlSeconds: number | null,
  lock: { key: string; value: string }
): Promise<boolean | null> {
  try {
    validateCacheKey(key)
    validateCacheKey(lock.key)
    if (
      ttlSeconds !== null &&
      (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0 || ttlSeconds > 31536000)
    ) {
      throw new Error('TTL must be between 1 second and 1 year')
    }
    const client = getRedisClient()
    if (!client) return null
    const args = [JSON.stringify(value), JSON.stringify(lock.value)]
    const n =
      ttlSeconds === null
        ? await client.eval(KEEP_IF_LOCKED_LUA, [key, lock.key], args)
        : await client.eval(
            SET_IF_LOCKED_LUA,
            [key, lock.key],
            [...args, String(Math.ceil(ttlSeconds))]
          )
    return Number(n) === 1
  } catch {
    logger.warn('[cache] set under lock failed', { kind: cacheKeyKind(key) })
    return null
  }
}

/**
 * Cache key generators with versioning for automatic invalidation
 *
 * Versioning strategy:
 * - Include version in key (e.g., "saju:v1:...")
 * - Increment version when calculation logic changes
 * - Old cache entries become stale automatically
 */
export const CacheKeys = {
  // 버전 = SAJU_ENGINE_VERSION (src/lib/saju/engineVersion.ts). 엔진 산식이 결과를
  // 바꾸면 거기서 +1 → 이 prefix 가 바뀌어 옛 캐시는 자연 만료된다.
  // v2: lunarLeap + timezone 추가. v1 키는 (a) 윤4월/평4월 충돌 (b) 동일 lunar
  // Y/M/D 서로 다른 타임존 사용자 충돌이 있어 정확성 회귀가 있었음.
  // v3: 년·월주·대운을 생 UT instant 기준 절입 비교로(엔진 감사 E1, OD-1).
  // v4: 첫 대운 전 current=null + preDaeun, meta.civilBirthDate·timeZone(엔진 감사 E14).
  //     캐시 값의 daeWoon.current 는 계산 시점 값이라 /api/saju 가 요청마다 다시 고른다.
  saju: (
    birthDate: string,
    birthTime: string,
    gender: string,
    calendar: string = 'solar',
    // 호출자는 출생 타임존을 넘긴다(resolveBirthTimezone). 기본값은 사주 기준 존 —
    // 하드코딩 'Asia/Seoul' 대신 CALCULATION_STANDARDS 단일 출처(값은 같아 키 불변).
    timezone: string = CALCULATION_STANDARDS.saju.baseTimezone,
    lunarLeap: boolean = false,
    // 진태양시(진경도) 보정 경도. 도시별로 시주가 달라지므로 키에 포함해야
    // 다른 도시 사용자끼리 캐시가 섞이지 않는다. 경도 없으면 옛 키 형태 유지.
    longitude?: number
  ) =>
    `saju:v${SAJU_ENGINE_VERSION}:${birthDate}:${birthTime}:${gender}:${calendar}:${timezone}:${lunarLeap ? 'L' : 'N'}` +
    (typeof longitude === 'number' && Number.isFinite(longitude)
      ? `:lon=${longitude.toFixed(4)}`
      : ''),

  tarot: (userId: string, question: string, spread: string) =>
    `tarot:v1:${userId}:${safeBase64Encode(question)}:${spread}`,

  destinyMap: (birthDate: string, birthTime: string) => `destiny:v1:${birthDate}:${birthTime}`,

  grading: (date: string, sajuData: string) =>
    `grade:v1:${date}:${safeBase64Encode(sajuData).slice(0, 20)}`,

  calendar: (year: number, month: number, userId: string) => `cal:v1:${year}:${month}:${userId}`,

  /** dayCross bundle (sajuLayers + astroLayers + 18테마 cross) — birth + targetDate 기반 */
  dayCrossDateDetail: (birthDate: string, birthTime: string, date: string) =>
    `dayCross:dd:v1:${birthDate}:${birthTime}:${date}`,

  calendarAINarrative: (userId: string, date: string, payloadKey: string) =>
    `cal-ai:v1:${userId}:${date}:${safeBase64Encode(payloadKey).slice(0, 32)}`,

  calendarAIMonthly: (userId: string, yearMonth: string, payloadKey: string) =>
    `cal-ai-month:v1:${userId}:${yearMonth}:${safeBase64Encode(payloadKey).slice(0, 32)}`,

  yearlyCalendar: (
    birthDate: string,
    birthTime: string,
    gender: string,
    year: number,
    category?: string,
    birthPlace?: string
  ) =>
    `yearly:v6:${birthDate}:${birthTime}:${gender}:${year}:${category || 'all'}:${safeBase64Encode(
      birthPlace || 'Seoul'
    )}`,

  compatibility: (person1: string, person2: string) => `compat:v1:${person1}:${person2}`,

  transitChart: (latitude: number, longitude: number) => {
    const now = new Date()
    const dateHour = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${now.getUTCHours()}`
    return `transit:v1:${dateHour}:${latitude.toFixed(2)}:${longitude.toFixed(2)}`
  },

  natalChart: (
    birthDate: string,
    birthTime: string,
    latitude: number,
    longitude: number,
    timeZone: string
  ) =>
    // timeZone 은 현지시각→UT 변환(natalToJD)에 들어가 모든 행성·ASC·MC·하우스를
    // 바꾼다. 키에서 빠지면 같은 날짜/시각/좌표라도 tz 다른 두 요청이 충돌해 두
    // 번째가 첫 번째의 잘못된 차트를 받는다. v1→v2 로 기존(누락) 캐시 무효화.
    // v3: natalToJD 가 사주와 같은 RFC 5545 resolver 를 쓴다(엔진 감사 E8) — 서머타임
    //     공백·겹침 시각의 차트가 1시간 옮겨 가므로 옛 차트를 버린다.
    //     버전 = NATAL_CHART_CACHE_VERSION (@/lib/cache/engineVersions).
    `natal:v${NATAL_CHART_CACHE_VERSION}:${birthDate}:${birthTime}:${latitude.toFixed(2)}:${longitude.toFixed(2)}:${timeZone}`,
} as const

/**
 * SCAN patterns aligned with CacheKeys above — used by invalidation paths
 * (e.g. profile birth-info edits). Versions MUST be kept in sync with the
 * generators in CacheKeys, otherwise SCAN finds no matches and stale data
 * survives until TTL.
 */
export const CacheInvalidationPatterns = {
  /**
   * Matches `saju:v*:${birthDate}:*` entries across versions. Wildcarding the
   * version segment covers both currently-live keys and any not-yet-evicted
   * older-version entries after a CacheKeys.saju version bump.
   */
  sajuByBirthDate: (birthDate: string) => `saju:v*:${birthDate}:*`,
  /** Matches all `destiny:v1:${birthDate}:*` entries (any birthTime). */
  destinyByBirthDate: (birthDate: string) => `destiny:v1:${birthDate}:*`,
  /** Matches all `yearly:v6:${birthDate}:*` entries (any birthTime/gender/year/category/place). */
  yearlyByBirthDate: (birthDate: string) => `yearly:v6:${birthDate}:*`,
  /**
   * Matches all `cal:v1:${year}:${month}:${userId}` entries for one user.
   * userId is the LAST segment — wildcards stand in for year and month.
   */
  calendarByUser: (userId: string) => `cal:v1:*:*:${userId}`,
} as const

/**
 * Wrapper for cache-or-calculate pattern
 */
export async function cacheOrCalculate<T>(
  key: string,
  calculate: () => Promise<T>,
  ttl: number = 3600
): Promise<T> {
  // Try cache first
  const cached = await cacheGet<T>(key)
  if (cached !== null) {
    return cached
  }

  // Calculate
  const result = await calculate()

  // Cache the result (fire and forget)
  cacheSet(key, result, ttl).catch((err) => {
    logger.error('[Redis] Background cache set failed', { error: err })
  })

  return result
}

/**
 * 이 인스턴스 안에서만 기억하는 cacheOrCalculate — Redis 왕복이 없다.
 *
 * 계산이 왕복보다 훨씬 싼 결정적 값에 쓴다: 본명 차트 한 장은 ~0.7 ms, Hellenistic 분석은 ~5 ms
 * 인데 Redis 왕복은 (서울 함수 ↔ 먼 Redis) 0.1–0.2초이고, 쉬던 인스턴스의 첫 왕복은 새 연결까지
 * 0.5초를 넘는다. 값 의미론은 cacheOrCalculate 와 같다 — L1 은 JSON 으로 저장하고 읽을 때마다
 * 새로 parse 하므로 호출자끼리 객체를 나눠 갖지 않는다.
 */
export async function calculateOrRecall<T>(
  key: string,
  calculate: () => Promise<T>,
  ttl: number = 3600
): Promise<T> {
  const cached = l1Get<T>(key)
  if (cached !== null) return cached
  const result = await calculate()
  l1Set(key, result, ttl)
  return result
}

/**
 * Batch cache operations with result
 */
export async function cacheGetManyResult<T>(keys: string[]): Promise<CacheResult<(T | null)[]>> {
  try {
    if (!Array.isArray(keys) || keys.length === 0) {
      throw new Error('Keys must be a non-empty array')
    }

    // Validate all keys
    keys.forEach(validateCacheKey)

    const client = getRedisClient()
    if (!client) {
      return { hit: false, data: null }
    }

    const results = await client.mget<(T | null)[]>(...keys)
    return { hit: true, data: results }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    logger.error('[Redis] Batch get error', { error: errorForLog(error) })
    return { hit: false, data: null, error: err }
  }
}

/**
 * Batch cache operations (backward-compatible wrapper)
 */
export async function cacheGetMany<T>(keys: string[]): Promise<(T | null)[]> {
  const result = await cacheGetManyResult<T>(keys)
  return result.data || keys.map(() => null)
}

/**
 * Clear cache by pattern using SCAN (production-safe, non-blocking)
 */
export async function clearCacheByPattern(pattern: string): Promise<number> {
  try {
    if (!pattern || typeof pattern !== 'string') {
      throw new Error('Pattern must be a non-empty string')
    }

    const client = getRedisClient()
    if (!client) {
      return 0
    }

    let cursor = 0 as number | string
    let deletedCount = 0

    do {
      const result: [number | string, string[]] = await client.scan(cursor, {
        match: pattern,
        count: 100,
      })

      cursor = result[0]
      const keys = result[1]

      if (keys.length > 0) {
        await client.del(...keys)
        deletedCount += keys.length
      }
    } while (String(cursor) !== '0')

    if (deletedCount > 0) {
      logger.info(`[Redis] Cleared ${deletedCount} keys of kind ${cacheKeyKind(pattern)}`)
    }

    return deletedCount
  } catch (error) {
    logger.error('[Redis] Clear pattern error', {
      kind: cacheKeyKind(pattern),
      error: errorForLog(error),
    })
    return 0
  }
}

/**
 * Get cache info (simplified for Upstash — returns connection status)
 */
export async function getCacheInfo(): Promise<string | null> {
  try {
    const client = getRedisClient()
    if (!client) {
      return null
    }

    const pong = await client.ping()
    return pong === 'PONG' ? 'connected' : null
  } catch (error) {
    logger.error('[Redis] Info error', { error })
    return null
  }
}

/**
 * Generate cache key from object with optional versioning
 */
export function makeCacheKey(
  prefix: string,
  params: Record<string, unknown>,
  version: number = 1
): string {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}:${params[k]}`)
    .join('|')
  return `${prefix}:v${version}:${sorted}`
}

// Aliases for backwards compatibility
const getCache = cacheGet
const setCache = cacheSet
