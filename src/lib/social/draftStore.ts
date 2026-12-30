// src/lib/social/draftStore.ts
//
// 소셜 초안 저장소 — Redis(cacheGet/cacheSet). 하루치 초안을 날짜 키 하나에
// 배열로 담고, 최근 날짜 인덱스를 따로 둬 어드민이 목록을 빠르게 연다.
//
// 쓰기 경로가 여럿이다(초안 크론의 슬롯별 저장, 발행 크론의 발행 기록, 성과
// 수집, 비주얼 렌더, 어드민 편집) — 통째 read-modify-write 를 락 없이 하면
// 동시 쓰기 하나가 다른 쓰기(특히 발행 기록)를 덮어쓴다. 그래서 모든 수정은
// mutateDrafts(날짜별 락 + 락 안에서 Redis 최신값 재조회)를 거친다.
//
// 서버 전용.

import {
  cacheDel,
  cacheGet,
  cacheGetManyResult,
  cacheSet,
  cacheSetNx,
} from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import {
  SOCIAL_PLATFORMS,
  draftSlotKey,
  type SocialDraftStatus,
  type SocialPostDraft,
  type SocialVariant,
} from './types'

// 초안 보존 — 마케팅 데이터라 60일이면 충분(이력은 휘발 허용).
const DRAFT_TTL_SECONDS = 60 * 24 * 60 * 60
// 인덱스는 좀 더 길게 — 목록에서 날짜가 갑자기 사라지지 않게.
const INDEX_TTL_SECONDS = 90 * 24 * 60 * 60
// 인덱스에 보관할 최근 날짜 수.
const MAX_INDEX_DATES = 60

// 날짜별 쓰기 락 — 임계구역은 Redis 왕복 2~3회(수백 ms)라 15초 TTL 은 넉넉한
// 안전망(보유 인스턴스가 죽어도 15초 뒤 자동 해제).
const LOCK_TTL_SECONDS = 15
const LOCK_TRIES = 10
const LOCK_WAIT_MS = 150
// 단건 쓰기(초안 추가·수정)는 락 경합 시 몇 번 더 기다린다 — 추가분은 Claude
// 비용이 든 결과물이고, 수정은 어드민 편집/비주얼 기록이라 잃으면 아깝다.
const MUTATE_ATTEMPTS = 3

const draftsKey = (date: string) => `social:drafts:${date}`
const lockKey = (date: string) => `social:lock:drafts:${date}`
const INDEX_KEY = 'social:draft-dates'

/** 발행 마커 키(발행 측이 기록) — 초안 쓰기가 실패해도 재발행을 막는 내구 기록. */
export function publishMarkerKey(draftId: string, platform: string): string {
  return `social:published:${draftId}:${platform}`
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function asDraftArray(v: unknown): SocialPostDraft[] {
  return Array.isArray(v) ? (v as SocialPostDraft[]) : []
}

/**
 * Redis 에서 직접 읽기(인스턴스 L1 우회). 다른 인스턴스가 방금 쓴 값을 봐야
 * 병합이 안전하다 — cacheGet 은 L1(최대 5분) 을 먼저 보므로 낡은 값일 수 있다.
 * Redis 미설정이면 저장소가 L1 뿐이라 cacheGet 으로 폴백. 읽기 오류는 ok:false.
 */
async function readDraftsFresh(
  date: string
): Promise<{ ok: true; drafts: SocialPostDraft[] } | { ok: false }> {
  const res = await cacheGetManyResult<SocialPostDraft[]>([draftsKey(date)])
  if (res.hit) return { ok: true, drafts: asDraftArray(res.data?.[0]) }
  if (res.error) return { ok: false }
  return { ok: true, drafts: asDraftArray(await cacheGet<SocialPostDraft[]>(draftsKey(date))) }
}

/** 한 날짜의 초안 배열을 가져온다(없으면 빈 배열). */
export async function getDrafts(date: string): Promise<SocialPostDraft[]> {
  const fresh = await readDraftsFresh(date)
  if (fresh.ok) return fresh.drafts
  // 직접 읽기 오류 — 읽기 전용 호출은 기존 경로(L1 → Redis)로 최선 노력.
  return asDraftArray(await cacheGet<SocialPostDraft[]>(draftsKey(date)))
}

/** 한 날짜의 초안 배열을 통째로 저장 + 날짜 인덱스 갱신. 가능하면 mutateDrafts 를 쓸 것. */
export async function saveDrafts(date: string, drafts: SocialPostDraft[]): Promise<boolean> {
  const ok = await cacheSet(draftsKey(date), drafts, DRAFT_TTL_SECONDS)
  if (!ok) {
    logger.warn('[social/draftStore] saveDrafts failed', { date })
    return false
  }
  await addDateToIndex(date)
  return true
}

type LockState = 'held' | 'unconfirmed' | 'busy'

async function acquireDraftLock(date: string): Promise<LockState> {
  for (let i = 0; i < LOCK_TRIES; i++) {
    const got = await cacheSetNx(lockKey(date), String(Date.now()), LOCK_TTL_SECONDS)
    if (got === true) return 'held'
    if (got === null) return 'unconfirmed'
    if (i < LOCK_TRIES - 1) await sleep(LOCK_WAIT_MS)
  }
  return 'busy'
}

/**
 * Read-modify-write under lock `social:lock:drafts:{date}` (cacheSetNx, TTL 15 s,
 * 10 tries × 150 ms). Re-reads fresh state inside the lock. If the lock can't be
 * confirmed (null), proceeds (single-writer fallback) and logs a warning.
 * Returns the saved array, or null when nothing was written: the mutator returned
 * null, the lock stayed busy, or the fresh read failed (never writes on top of an
 * unknown state — that could wipe the day).
 */
export async function mutateDrafts(
  date: string,
  mutator: (drafts: SocialPostDraft[]) => SocialPostDraft[] | null
): Promise<SocialPostDraft[] | null> {
  const lock = await acquireDraftLock(date)
  if (lock === 'busy') {
    logger.warn('[social/draftStore] drafts lock busy — write skipped', { date })
    return null
  }
  if (lock === 'unconfirmed') {
    logger.warn('[social/draftStore] drafts lock unavailable — single-writer fallback', { date })
  }
  try {
    const fresh = await readDraftsFresh(date)
    if (!fresh.ok) {
      logger.warn('[social/draftStore] fresh read failed — write skipped', { date })
      return null
    }
    const next = mutator(fresh.drafts)
    if (next === null) return null
    // 내구 저장 실패는 saveDrafts 가 로그 — 인스턴스 L1 엔 반영돼 있어 Redis 없는
    // 환경(개발/테스트)에서도 같은 인스턴스는 일관되게 읽는다(기존 updateDraft 의미 유지).
    await saveDrafts(date, next)
    return next
  } finally {
    if (lock === 'held') await cacheDel(lockKey(date))
  }
}

/**
 * mutateDrafts + 재시도 — 락 경합/읽기 실패로 mutator 가 아예 못 돈 경우만 잠시
 * 후 다시 시도한다(mutator 가 돌고 null 을 돌려준 "변경 없음"은 재시도 안 함).
 */
export async function mutateWithRetry(
  date: string,
  mutator: (drafts: SocialPostDraft[]) => SocialPostDraft[] | null
): Promise<{ saved: SocialPostDraft[] | null; seen: SocialPostDraft[] | null }> {
  for (let attempt = 0; attempt < MUTATE_ATTEMPTS; attempt++) {
    const box: { seen: SocialPostDraft[] | null } = { seen: null }
    const saved = await mutateDrafts(date, (current) => {
      box.seen = current
      return mutator(current)
    })
    if (saved || box.seen) return { saved, seen: box.seen }
  }
  logger.warn('[social/draftStore] write gave up after retries', { date })
  return { saved: null, seen: null }
}

/**
 * Adds drafts whose slot key is not present yet (never replaces an existing slot).
 * 배치 안의 같은 슬롯 중복도 첫 건만. 반환은 저장 후(또는 변경 없음이면 현재) 배열.
 */
export async function appendDrafts(
  date: string,
  drafts: SocialPostDraft[]
): Promise<SocialPostDraft[]> {
  const { saved, seen } = await mutateWithRetry(date, (current) => {
    const keys = new Set(current.map(draftSlotKey))
    const ids = new Set(current.map((d) => d.id))
    const add: SocialPostDraft[] = []
    for (const d of drafts) {
      const key = draftSlotKey(d)
      if (keys.has(key) || ids.has(d.id)) continue
      keys.add(key)
      add.push(d)
    }
    return add.length > 0 ? [...current, ...add] : null
  })
  return saved ?? seen ?? (await getDrafts(date))
}

/**
 * 발행 기록 필드는 덮어쓰지 않는다 — 어드민 편집 화면의 variants 는 열었던 시점의
 * 스냅샷이라, 그 사이 발행되면 externalId 가 없는 낡은 variant 로 발행 기록을
 * 지울 수 있다(재발행 위험). 발행 기록(externalId/publishedUrl/publishedAt/
 * mediaKind)은 최신 상태가 이기고, "올라갔을 수 있음"(publishUncertain)도 남는다 — 글을
 * 고쳤다고 자동 발행이 다시 고르지 않게. metrics 는 더 최근 수집분이 이긴다. 패치에
 * 빠진 플랫폼이라도 발행 기록이 있으면 보존한다.
 */
function mergeVariants(fresh: SocialVariant[], patch: SocialVariant[]): SocialVariant[] {
  const out: SocialVariant[] = patch.map((pv) => {
    const fv = fresh.find((v) => v.platform === pv.platform)
    if (!fv) return pv
    const merged: SocialVariant = { ...pv }
    if (fv.externalId) merged.externalId = fv.externalId
    if (fv.publishedUrl) merged.publishedUrl = fv.publishedUrl
    if (fv.publishedAt) merged.publishedAt = fv.publishedAt
    if (fv.mediaKind) merged.mediaKind = fv.mediaKind
    if (fv.publishUncertain) merged.publishUncertain = true
    if (fv.metrics && (!pv.metrics || fv.metrics.fetchedAt > pv.metrics.fetchedAt)) {
      merged.metrics = fv.metrics
    }
    return merged
  })
  for (const fv of fresh) {
    if (out.some((v) => v.platform === fv.platform)) continue
    if (fv.externalId || fv.publishedUrl) out.push(fv)
  }
  return out
}

export type DraftPatch = Partial<
  Pick<
    SocialPostDraft,
    | 'variants'
    | 'status'
    | 'hook'
    | 'videoUrl'
    | 'videoKind'
    | 'slides'
    | 'slideImageUrls'
    | 'beats'
    | 'cardImage'
    | 'vetoed'
    | 'visualVetoed'
    | 'tone'
  >
>

/** 단건 수정 — 텍스트 편집/상태 변경/비주얼 기록. 없으면 null. mutateDrafts 경유. */
export async function updateDraft(
  date: string,
  id: string,
  patch: DraftPatch
): Promise<SocialPostDraft | null> {
  const box: { updated: SocialPostDraft | null } = { updated: null }
  const { saved } = await mutateWithRetry(date, (drafts) => {
    box.updated = null
    const idx = drafts.findIndex((d) => d.id === id)
    if (idx < 0) return null
    const current = drafts[idx]
    const next: SocialPostDraft = {
      ...current,
      ...patch,
      ...(patch.variants ? { variants: mergeVariants(current.variants, patch.variants) } : {}),
      updatedAt: new Date().toISOString(),
    }
    box.updated = next
    const copy = [...drafts]
    copy[idx] = next
    return copy
  })
  return saved ? box.updated : null
}

/** 발행된 초안인가(발행 상태·발행 기록) — 마커는 publishedDraftIds 가 따로 본다. */
export function hasPublishRecord(d: SocialPostDraft): boolean {
  return d.status === 'published' || d.variants.some((v) => v.externalId || v.publishedUrl)
}

/**
 * 발행된 초안 id 집합 — 상태/variant 기록 + 발행 마커(`social:published:{id}:{platform}`).
 * 마커는 초안 쓰기가 실패해도 남는 내구 기록이라 재생성 시 반드시 함께 본다.
 */
export async function publishedDraftIds(drafts: SocialPostDraft[]): Promise<Set<string>> {
  const out = new Set<string>()
  const pending: SocialPostDraft[] = []
  for (const d of drafts) {
    if (hasPublishRecord(d)) out.add(d.id)
    else pending.push(d)
  }
  if (pending.length === 0) return out
  const keys: Array<{ id: string; key: string }> = []
  for (const d of pending) {
    for (const p of SOCIAL_PLATFORMS) keys.push({ id: d.id, key: publishMarkerKey(d.id, p) })
  }
  const res = await cacheGetManyResult<unknown>(keys.map((k) => k.key))
  const values: unknown[] = res.hit
    ? (res.data ?? [])
    : await Promise.all(keys.map((k) => cacheGet<unknown>(k.key)))
  keys.forEach((k, i) => {
    if (values[i] !== null && values[i] !== undefined) out.add(k.id)
  })
  return out
}

/**
 * 강제 재생성의 슬롯 교체 — 새 초안과 같은 슬롯(category:angle)의 *미발행* 초안을
 * 빼고 새 초안을 넣는다. 그 슬롯에 발행된 초안(상태·기록·마커)이 있으면 손대지
 * 않는다(false). 생성이 끝난 슬롯만 교체하므로 실패한 슬롯은 기존 초안이 남는다.
 */
export async function replaceSlotDraft(date: string, draft: SocialPostDraft): Promise<boolean> {
  const key = draftSlotKey(draft)
  // 마커는 비동기라 락 밖에서 먼저 본다(교체 직전 최신 상태 기준).
  const sameSlot = (await getDrafts(date)).filter((d) => draftSlotKey(d) === key)
  const published = await publishedDraftIds(sameSlot)
  if (sameSlot.some((d) => published.has(d.id))) return false
  const { saved } = await mutateWithRetry(date, (drafts) => {
    const slotDrafts = drafts.filter((d) => draftSlotKey(d) === key)
    if (slotDrafts.some((d) => hasPublishRecord(d) || published.has(d.id))) return null
    return [...drafts.filter((d) => draftSlotKey(d) !== key), draft]
  })
  return Boolean(saved?.some((d) => d.id === draft.id))
}

/**
 * 이미 그 날짜 초안이 있으면 건너뛰고(중복 생성 방지) 기존 걸 돌려준다.
 * 없으면 generate() 결과를 슬롯 단위로 추가한다. (호환용 — 새 코드는 fillDailyDrafts.)
 */
export async function ensureDrafts(
  date: string,
  generate: () => Promise<SocialPostDraft[]>
): Promise<{ drafts: SocialPostDraft[]; created: boolean }> {
  const existing = await getDrafts(date)
  if (existing.length > 0) return { drafts: existing, created: false }
  const drafts = await generate()
  if (drafts.length === 0) return { drafts: existing, created: false }
  const saved = await appendDrafts(date, drafts)
  return { drafts: saved, created: true }
}

/**
 * 강제 재생성(호환용) — 이미 *발행된* 초안(상태/기록/마커)은 보존하고 나머지만
 * 새 생성분으로 교체. 생성 실패(빈 배열)면 기존 초안을 그대로 둔다.
 */
export async function regenerateDrafts(
  date: string,
  generate: () => Promise<SocialPostDraft[]>
): Promise<{ drafts: SocialPostDraft[]; created: boolean }> {
  const fresh = await generate()
  if (fresh.length === 0) return { drafts: await getDrafts(date), created: false }
  const markers = await publishedDraftIds(await getDrafts(date))
  const saved = await mutateDrafts(date, (existing) => {
    const kept = existing.filter((d) => markers.has(d.id) || hasPublishRecord(d))
    return [...kept, ...fresh]
  })
  if (!saved) return { drafts: await getDrafts(date), created: false }
  return { drafts: saved, created: true }
}

/** 상태만 바꾸는 헬퍼(승인/반려/발행). */
export async function setDraftStatus(
  date: string,
  id: string,
  status: SocialDraftStatus
): Promise<SocialPostDraft | null> {
  return updateDraft(date, id, { status })
}

/** 최근 날짜 목록(내림차순). 어드민 목록 네비용. */
export async function listDraftDates(): Promise<string[]> {
  const dates = await cacheGet<string[]>(INDEX_KEY)
  return Array.isArray(dates) ? dates : []
}

async function addDateToIndex(date: string): Promise<void> {
  const dates = await listDraftDates()
  if (dates.includes(date)) return
  const next = [date, ...dates].sort((a, b) => (a < b ? 1 : -1)).slice(0, MAX_INDEX_DATES)
  await cacheSet(INDEX_KEY, next, INDEX_TTL_SECONDS)
}
