/* ============================================================
   /2027 무료 미리보기 캐시 — (출생 입력, 보는 사람 tz) 한 쌍마다 한 번 계산
   ───────────────────────────────────────────────────────────
   미리보기는 엔진 결과(사실 → 두 시계 → 달력 → 미리보기 화면)라 같은 입력 · 같은 날이면 같다.
   SNS 로 같은 링크를 여러 번 여는 경우(새로고침 · tz 리다이렉트 · 돌아오기)에 풀빌드를 다시 하지 않는다.

   키 = 'year-preview:v2:' + HMAC-SHA256(이 용도 전용 키, 정규화 스냅샷 · 대상 연도 · 언어 · 그 tz 의 오늘 ·
   배포 태그). 출생 값(날짜 · 시각 · 좌표 · tz)은 키에도, 키를 남기는 캐시 실패 로그에도 그대로 나오지
   않는다 — 생년월일 공간은 작아서 비밀값 없는 해시는 사전 대입으로 풀리므로 HMAC 이다. 전용 키는 서버
   비밀값에서 용도 이름으로 한 번 더 HMAC 해 만든다(서버 비밀값 — 특히 토큰 암호화 키 — 을 그대로 다른
   용도의 키로 쓰지 않는다).
   - 보는 사람 tz 는 스냅샷의 datesTz 로 들어간다 → 다른 tz 는 다른 키(날짜 · 시각이 그 tz 로 쓰인다).
   - 오늘(그 tz)은 ics 도장 · serverToday 에 쓰이므로 키에 넣는다(하루마다 새 키).
   - 배포 태그(VERCEL_GIT_COMMIT_SHA)가 없거나 비밀값이 없으면 캐시하지 않는다 — 문구가 바뀐 코드가
     옛 값을 읽지 않게(캘린더 plainCacheTag 와 같은 규약).
   - 로그인 사용자 몫(owned) · 오류 · 점성 빠짐(degraded)은 캐시하지 않는다 — 호출자가 null 을 돌려준다.
   - IP 요청 한도는 호출자(loadYearTeaser)가 캐시보다 먼저 그대로 건다(한도 규칙 변경 없음).
   - 값은 압축해, 응답 뒤에 남긴다(blobCodec · deferToAfter — 한 주소의 하루 저장 수도 거기서 센다).
     풀리지 않는 값은 '없음'으로 보고 다시 계산한다.
   ============================================================ */

import { createHmac } from 'crypto'
import { deferToAfter } from '@/app/calendar/deferWrite'
import { cacheGetResult, cacheSet } from '@/lib/cache/redis-cache'
import { decodeBlob, encodeBlob } from '@/lib/calendar-engine/blobCodec'
import type { YearReportBirthSnapshot } from '@/lib/destiny/yearReport/input'
import type { YearPreviewView } from '@/lib/destiny/yearReport/calendarViewTypes'

/** v2: 압축해 저장한다. 평문만 아는 배포는 v1 키만 찾으므로 압축된 값을 만나지 않는다(v1 값은 TTL 로 사라진다). */
export const YEAR_TEASER_CACHE_VERSION = 2
/** 하루 + 여유 — 키에 그날이 들어가므로 그 이상 둘 이유가 없다. */
export const YEAR_TEASER_CACHE_TTL_SECONDS = 26 * 60 * 60
const KEY_PREFIX = `year-preview:v${YEAR_TEASER_CACHE_VERSION}:`

/** 캐시에 싣는 부분 — 입력과 날짜로만 정해지는 엔진 결과(사람마다 다른 owned 는 없음). */
export interface YearTeaserCached {
  preview: YearPreviewView
  tz: string
  serverToday: string
}

type Env = Record<string, string | undefined>

/** 배포 태그 — VERCEL_GIT_COMMIT_SHA 앞 12자(없거나 모양이 틀리면 null → 캐시 안 함). */
export function yearTeaserDeployTag(env: Env = process.env): string | null {
  const sha = (env.VERCEL_GIT_COMMIT_SHA ?? '').trim()
  return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 12).toLowerCase() : null
}

/** HMAC 비밀값 — 이미 있는 서버 비밀값을 쓴다(새 env 없음). 짧거나 없으면 null → 캐시 안 함. */
export function yearTeaserCacheSecret(env: Env = process.env): string | null {
  for (const v of [env.NEXTAUTH_SECRET, env.AUTH_SECRET, env.TOKEN_ENCRYPTION_KEY]) {
    const s = (v ?? '').trim()
    if (s.length >= 16) return s
  }
  return null
}

/** 서버 비밀값 → 이 캐시 키 전용 HMAC 키(용도 분리 — 같은 비밀값이 다른 데서 쓰는 키와 겹치지 않게). */
const KEY_PURPOSE = 'destinypal/year-preview-cache-key/v1'
function purposeKey(secret: string): Buffer {
  return createHmac('sha256', secret).update(KEY_PURPOSE).digest()
}

export interface YearTeaserKeyParts {
  /** normalizeYearReportInput 의 스냅샷(정규화된 출생 값 + 날짜 tz = 보는 사람 tz). */
  snapshot: YearReportBirthSnapshot
  targetYear: number
  lang: string
  /** 날짜 tz 의 오늘 'YYYY-MM-DD'. */
  asOf: string
}

/**
 * 캐시 키(불투명). 같은 입력 → 같은 키, tz · 날 · 언어 · 배포가 다르면 다른 키.
 * 태그나 비밀값이 없으면 null(캐시하지 않음). 반환 키에는 출생 값이 없다.
 */
export function yearTeaserCacheKey(
  parts: YearTeaserKeyParts,
  opts: { tag?: string | null; secret?: string | null } = {}
): string | null {
  const tag = opts.tag === undefined ? yearTeaserDeployTag() : opts.tag
  const secret = opts.secret === undefined ? yearTeaserCacheSecret() : opts.secret
  if (!tag || !secret) return null
  const s = parts.snapshot
  const material = JSON.stringify([
    YEAR_TEASER_CACHE_VERSION,
    tag,
    parts.targetYear,
    parts.lang,
    parts.asOf,
    s.birthDate,
    s.birthTime,
    s.timeUnknown,
    s.gender,
    s.latitude,
    s.longitude,
    s.birthTz,
    s.cityUnknown,
    s.datesTz,
  ])
  return (
    KEY_PREFIX +
    createHmac('sha256', purposeKey(secret)).update(material).digest('hex').slice(0, 40)
  )
}

function isCached(v: unknown): v is YearTeaserCached {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  return (
    typeof r.tz === 'string' &&
    typeof r.serverToday === 'string' &&
    !!r.preview &&
    typeof r.preview === 'object'
  )
}

/** 저장된 미리보기 — 없거나 · 풀리지 않거나 · 모양이 다르면 null. */
async function readCached(key: string): Promise<YearTeaserCached | null> {
  const got = await cacheGetResult<unknown>(key)
  if (!got.hit) return null
  try {
    const v = decodeBlob<unknown>(got.data)
    return isCached(v) ? v : null
  } catch {
    return null
  }
}

// 같은 인스턴스에서 같은 키를 동시에 계산하지 않는다(같은 링크를 여러 명이 동시에 열 때).
const inflight = new Map<string, Promise<YearTeaserCached | null>>()

/**
 * 캐시에 있으면 그 값, 없으면 build() 로 계산해 저장. build 가 null(degraded)이면 저장하지 않는다.
 * build 의 예외는 그대로 던진다(호출자가 정직한 실패 화면으로 바꾼다). key 가 null 이면 캐시 없이 계산.
 */
export async function cachedYearTeaser(
  key: string | null,
  build: () => Promise<YearTeaserCached | null>
): Promise<{ value: YearTeaserCached | null; hit: boolean }> {
  if (!key) return { value: await build(), hit: false }
  const cached = await readCached(key)
  if (cached) return { value: cached, hit: true }

  let running = inflight.get(key)
  if (!running) {
    running = (async () => {
      const v = await build()
      if (v) {
        deferToAfter(async () => {
          await cacheSet(key, encodeBlob(v), YEAR_TEASER_CACHE_TTL_SECONDS)
        })
      }
      return v
    })()
    inflight.set(key, running)
    const mine = running
    void mine.then(
      () => inflight.get(key) === mine && inflight.delete(key),
      () => inflight.get(key) === mine && inflight.delete(key)
    )
  }
  return { value: await running, hit: false }
}

/** 테스트 전용 — 진행 중 표를 비운다. */
export function resetYearTeaserInflightForTests(): void {
  inflight.clear()
}
