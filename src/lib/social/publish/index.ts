// src/lib/social/publish/index.ts
//
// 발행 오케스트레이션 — 초안의 각 플랫폼 variant 를 해당 어댑터로 게시한다.
// 설정된(키 있는) 플랫폼만 발행, 나머지는 스킵. 서버 전용.
//
// 중복 게시 방지(멱등) 3중 장치 — publishAndRecord:
//   1. 초안×플랫폼 락 `social:lock:publish:{draftId}:{platform}` (동시 실행 차단)
//   2. 락 안에서 초안을 다시 읽고 + 발행 마커를 확인(이미 나갔으면 스킵)
//   3. 게시 요청 직전에 "게시 중" 표시를 남기고(실행이 죽어도 다시 올리지 않게), 성공 즉시 발행 마커를 *먼저* 쓰고, 그다음 초안에 발행 기록(mutateDrafts)
//      — 초안 쓰기가 실패해도 마커가 재발행을 막는다.

import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { getDrafts, mutateDrafts } from '../draftStore'
import { HANGUL_RE } from '../publicTextRules'
import { reachTextHits } from '../reach/rules'
import type { SocialPostDraft, SocialPlatform, SocialVariant } from '../types'
import { buildPublishInput } from './input'
import {
  clearPublishMarker,
  markerMapKey,
  readPublishMarker,
  readPublishMarkers,
  writePublishMarker,
} from './marker'
import type { PublishAdapter, PublishResult } from './types'
import { threadsAdapter } from './threads'
import { instagramAdapter } from './instagram'
import { youtubeAdapter } from './youtube'

const ADAPTERS: Record<SocialPlatform, PublishAdapter> = {
  threads: threadsAdapter,
  instagram: instagramAdapter,
  youtube: youtubeAdapter,
}

// 초안×플랫폼 발행 락 — 함수가 살 수 있는 시간(maxDuration 300초)만큼. 게시 중에 락이 먼저 풀려 다른
// 실행이 같은 글을 올리는 일이 없게. 보유 인스턴스가 죽으면 5분 안에 자동 해제.
const PUBLISH_LOCK_TTL_SECONDS = 300
// 발행 기록 쓰기 재시도 — 초안 락 경합/읽기 실패로 기록이 못 들어간 경우만.
const RECORD_ATTEMPTS = 3
const RECORD_RETRY_WAIT_MS = 300

/** 초안×플랫폼 발행 락 키. */
export function publishLockKey(draftId: string, platform: SocialPlatform): string {
  return `social:lock:publish:${draftId}:${platform}`
}

/** 자동발행이 설정된 플랫폼 목록(UI 버튼 노출 판단용). */
export function configuredPlatforms(): SocialPlatform[] {
  return (Object.keys(ADAPTERS) as SocialPlatform[]).filter((p) => ADAPTERS[p].isConfigured())
}

// 어댑터 입력 조립은 순수 모듈(./input) — 에이전트 확인 카드 미리보기도 같은 함수를 쓴다.
export { buildPublishInput }

/**
 * 영어 전용 게이트(미국 독자) — EN 이 아닌 초안이나, 공개될 문구(카드 후크·제목, 캡션, 대본,
 * 해시태그)에 한글이 있는 초안은 어떤 경로(자동 크론·어드민 버튼·에이전트 확인 카드)로도
 * 올리지 않는다. 생성·수정 검사를 지나지 않은 어드민 직접 편집도 여기서 걸린다.
 * 문제 코드('not_english') 또는 null.
 */
export function englishOnlyProblem(
  draft: Pick<SocialPostDraft, 'locale' | 'hook' | 'cardName'>,
  variant: Pick<SocialVariant, 'caption' | 'hashtags' | 'script'>
): 'not_english' | null {
  if (draft.locale !== 'en') return 'not_english'
  const texts = [
    draft.hook ?? '',
    draft.cardName ?? '',
    variant.caption ?? '',
    variant.script ?? '',
    ...(variant.hashtags ?? []),
  ]
  return texts.some((t) => HANGUL_RE.test(t)) ? 'not_english' : null
}

function variantPublished(v: SocialVariant | undefined): boolean {
  return Boolean(v && (v.publishedUrl || v.externalId || v.publishedAt))
}

/**
 * 초안을 발행만 한다(락·마커·기록 없음 — 새 코드는 publishAndRecord 를 쓸 것).
 * platforms 미지정 시 설정된 모든 플랫폼. 이미 발행 기록이 있는 variant 는 스킵.
 */
export async function publishDraft(
  draft: SocialPostDraft,
  platforms?: SocialPlatform[]
): Promise<PublishResult[]> {
  const targets =
    platforms && platforms.length > 0 ? platforms : (Object.keys(ADAPTERS) as SocialPlatform[])
  const results: PublishResult[] = []
  for (const platform of targets) {
    const adapter = ADAPTERS[platform]
    if (!adapter.isConfigured()) {
      results.push({ ok: false, platform, skipped: 'not_configured' })
      continue
    }
    const variant = draft.variants.find((v) => v.platform === platform)
    if (!variant || !variant.caption) {
      results.push({ ok: false, platform, error: 'no caption' })
      continue
    }
    if (variantPublished(variant)) {
      results.push({ ok: false, platform, skipped: 'already_published' })
      continue
    }
    const language = englishOnlyProblem(draft, variant)
    if (language) {
      results.push({ ok: false, platform, error: language })
      continue
    }
    results.push(await adapter.publish(buildPublishInput(draft, variant, platform)))
  }
  return results
}

/**
 * 완전 자동 발행 모드 — SOCIAL_AUTO_PUBLISH env 로 켠다. 소셜은 영어 전용(미국 독자)이라
 * 켜지면 언제나 EN 초안만 자동 발행한다:
 *   'en' | 'true' | '1' | 'all' | 'ko,en' : EN 초안 자동 발행
 *   'ko' (en 없이)                         : 꺼짐 — 한국어 자동 발행은 없다
 *   미설정/그 외                            : 꺼짐(어드민 수동 승인 흐름)
 */
export function autoPublishLocales(): Array<'en'> {
  const raw = (process.env.SOCIAL_AUTO_PUBLISH || '').trim().toLowerCase()
  if (!raw) return []
  if (raw === 'true' || raw === '1' || raw === 'all') return ['en']
  return raw
    .split(',')
    .map((s) => s.trim())
    .includes('en')
    ? ['en']
    : []
}

/**
 * 한 플랫폼 발행(락 안). 락 획득 → 최신 초안 재조회 → 기록/마커 확인 → 어댑터 →
 * 성공 시 마커 기록. 락 키는 held 에 쌓아 호출부가 기록 후 해제한다.
 */
async function publishOneLocked(
  draft: SocialPostDraft,
  platform: SocialPlatform,
  held: string[],
  publishedAt: Map<SocialPlatform, string>,
  opts: PublishAndRecordOptions
): Promise<PublishResult> {
  const adapter = ADAPTERS[platform]
  if (!adapter.isConfigured()) return { ok: false, platform, skipped: 'not_configured' }

  const lockKey = publishLockKey(draft.id, platform)
  // false = 다른 실행이 같은 초안×플랫폼을 발행 중. null = 락 확인 불가(Redis 없음)
  // → 단일 실행 가정으로 진행(기존 동작) — 아래 기록/마커 확인은 그대로 한다.
  const lock = await cacheSetNx(lockKey, String(Date.now()), PUBLISH_LOCK_TTL_SECONDS)
  if (lock === false) return { ok: false, platform, skipped: 'locked' }
  if (lock === true) held.push(lockKey)

  // 락 안에서 최신 상태로 다시 판단 — 넘겨받은 draft 는 낡은 스냅샷일 수 있다.
  const fresh = (await getDrafts(draft.date)).find((d) => d.id === draft.id)
  if (!fresh) return { ok: false, platform, error: 'draft_not_found' }
  // "본 그대로" 발행(확인 카드) — 어드민이 본 스냅샷과 다르거나 건너뛴 초안이면 올리지 않는다.
  // 발행 도중의 마커 쓰기는 초안을 건드리지 않고 기록(recordResults)은 모든 플랫폼 뒤라,
  // 같은 실행 안에서 updatedAt 이 바뀌는 건 다른 경로의 쓰기뿐이다.
  if (opts.expectUpdatedAt !== undefined) {
    if (fresh.status === 'rejected') return { ok: false, platform, skipped: 'draft_skipped' }
    if (fresh.updatedAt !== opts.expectUpdatedAt) {
      return { ok: false, platform, skipped: 'draft_changed' }
    }
  }
  const variant = fresh.variants.find((v) => v.platform === platform)
  if (!variant || !variant.caption) return { ok: false, platform, error: 'no caption' }
  if (variantPublished(variant)) return { ok: false, platform, skipped: 'already_published' }
  const language = englishOnlyProblem(fresh, variant)
  if (language) return { ok: false, platform, error: language }
  // 글(만화 날)은 만들 때 본 규칙을 올리기 직전에 한 번 더 본다 — 그 사이 누가 고쳤을 수 있다.
  const hits = fresh.extra?.kind === 'text' ? reachTextHits(fresh) : []
  if (hits.length > 0) return { ok: false, platform, error: `text_rules:${hits.join(',')}` }
  const marker = await readPublishMarker(draft.id, platform)
  // 마커를 못 읽으면(Redis 오류) 발행하지 않는다 — 중복 게시보다 한 번 쉬는 게 낫다.
  if (marker === 'error') return { ok: false, platform, error: 'publish_state_unreadable' }
  if (marker && !marker.pending) return { ok: false, platform, skipped: 'already_published' }
  // 지난 실행이 게시를 요청하고 답을 듣지 못한 채 끝났다 — 올라갔을 수 있으니 올리지 않고 "확인 필요"로
  // 적는다. 이미 그렇게 적힌 초안은 자동 발행이 고르지 않으므로, 여기까지 오면 사람이 확인하고 누른 것이다.
  if (marker && !variant.publishUncertain) {
    return { ok: false, platform, error: 'publish_unconfirmed', uncertain: true }
  }

  let asked = false
  const beforePublish = async (): Promise<boolean> => {
    asked = true
    const saved = await writePublishMarker(draft.id, platform, {
      at: new Date().toISOString(),
      pending: true,
    })
    // 락을 못 쓰는 환경(Redis 없는 개발)은 표시도 저장할 곳이 없다 — 예전처럼 그대로 올린다.
    return saved || lock !== true
  }
  let result: PublishResult
  try {
    result = await adapter.publish({
      ...buildPublishInput(fresh, variant, platform),
      beforePublish,
    })
  } catch (error) {
    logger.error('[social/publish] adapter threw', { draftId: draft.id, platform, error })
    result = { ok: false, platform, error: 'publish_failed', ...(asked ? { uncertain: true } : {}) }
  }
  if (asked && !result.ok && !result.uncertain) await clearPublishMarker(draft.id, platform)
  if (result.ok) {
    const at = new Date().toISOString()
    publishedAt.set(platform, at)
    // 내구 마커를 초안 기록보다 먼저 — 아래 초안 쓰기가 실패해도 재발행 차단.
    await writePublishMarker(draft.id, platform, {
      externalId: result.externalId,
      url: result.url,
      at,
    })
  }
  return result
}

// 기록에 반영하지 않는 스킵 — 기존 발행 기록/상태를 절대 건드리지 않는다.
const UNRECORDED_SKIPS = new Set<PublishResult['skipped']>([
  'not_configured',
  'already_published',
  'locked',
  'draft_changed',
  'draft_skipped',
])

function applyResults(
  current: SocialPostDraft,
  results: PublishResult[],
  publishedAt: Map<SocialPlatform, string>
): SocialPostDraft {
  const variants = current.variants.map((v) => {
    const r = results.find((x) => x.platform === v.platform)
    if (!r || (r.skipped && UNRECORDED_SKIPS.has(r.skipped))) return v
    if (r.ok) {
      return {
        ...v,
        publishedUrl: r.url ?? v.publishedUrl,
        externalId: r.externalId ?? v.externalId,
        publishedAt: publishedAt.get(v.platform) ?? v.publishedAt ?? new Date().toISOString(),
        mediaKind: r.mediaKind ?? v.mediaKind,
        publishError: undefined,
        publishUncertain: undefined,
      }
    }
    // 그 사이 다른 경로가 발행에 성공했다면 실패 표시로 덮지 않는다.
    if (variantPublished(v)) return v
    // 결과 불명은 한 번 기록되면 어드민이 성공시키기 전까지 유지(자동 재시도 금지).
    const uncertain = r.uncertain === true || v.publishUncertain === true
    return {
      ...v,
      publishError: r.error || r.skipped || 'failed',
      ...(uncertain ? { publishUncertain: true } : {}),
    }
  })
  const anyOk = results.some((r) => r.ok)
  return {
    ...current,
    variants,
    ...(anyOk ? { status: 'published' as const } : {}),
    updatedAt: new Date().toISOString(),
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 결과를 최신 초안에 병합 저장(mutateDrafts). 락 경합 등으로 못 쓴 경우만 재시도. */
async function recordResults(
  draft: SocialPostDraft,
  results: PublishResult[],
  publishedAt: Map<SocialPlatform, string>
): Promise<SocialPostDraft | null> {
  for (let attempt = 0; attempt < RECORD_ATTEMPTS; attempt++) {
    if (attempt > 0) await sleep(RECORD_RETRY_WAIT_MS)
    const box: { ran: boolean; updated: SocialPostDraft | null } = { ran: false, updated: null }
    const saved = await mutateDrafts(draft.date, (drafts) => {
      box.ran = true
      box.updated = null
      const idx = drafts.findIndex((d) => d.id === draft.id)
      if (idx < 0) return null
      const next = applyResults(drafts[idx], results, publishedAt)
      box.updated = next
      const copy = [...drafts]
      copy[idx] = next
      return copy
    })
    if (saved) return box.updated
    if (box.ran) break // 초안이 사라짐 — 재시도해도 같다
  }
  if (results.some((r) => r.ok)) {
    // 마커가 이미 재발행을 막고 있다 — 기록 누락만 경고(어드민 화면에 미발행처럼 보일 수 있음).
    logger.error('[social/publish] publish succeeded but draft record was not saved', {
      draftId: draft.id,
      date: draft.date,
      platforms: results.filter((r) => r.ok).map((r) => r.platform),
    })
  }
  return null
}

/** 이만큼 지난 "게시 중" 표시는 아무도 올리고 있지 않다(함수 상한 300초 + 여유). */
const UNCONFIRMED_AFTER_MS = 6 * 60_000

/**
 * 지난 실행이 답을 못 듣고 끝난 게시를 초안에 "확인 필요"(publishUncertain)로 적는다 — 올리지는 않는다.
 * 표시만 남은 초안은 자동 발행이 고르지 않으므로, 이걸 부르지 않으면 어드민에는 그냥 안 나간 글로 보인다.
 * 새로 적은 `초안:플랫폼` 을 돌려준다.
 */
export async function recordUnconfirmed(date: string, now: Date = new Date()): Promise<string[]> {
  const platforms = Object.keys(ADAPTERS) as SocialPlatform[]
  const markers = await readPublishMarkers(await getDrafts(date), platforms)
  const old = new Set(
    [...markers]
      .filter(([, m]) => m.pending && now.getTime() - Date.parse(m.at ?? '') > UNCONFIRMED_AFTER_MS)
      .map(([key]) => key)
  )
  if (old.size === 0) return []
  const open = (d: SocialPostDraft, v: SocialVariant) =>
    old.has(markerMapKey(d.id, v.platform)) && !variantPublished(v) && !v.publishUncertain
  const found: string[] = []
  await mutateDrafts(date, (drafts) => {
    found.length = 0
    for (const d of drafts) {
      for (const v of d.variants) if (open(d, v)) found.push(markerMapKey(d.id, v.platform))
    }
    if (found.length === 0) return null
    return drafts.map((d) => ({
      ...d,
      variants: d.variants.map((v) =>
        open(d, v) ? { ...v, publishUncertain: true, publishError: 'publish_unconfirmed' } : v
      ),
    }))
  })
  return found
}

/**
 * 발행 + 결과 기록 원스톱 — 어드민 발행 라우트와 자동 발행 크론이 같은 규칙을 쓴다.
 * 플랫폼마다 락 → 재확인 → 게시 → 마커, 끝으로 variant 에 URL/externalId/발행시각/
 * 미디어 종류/에러를 반영해 저장하고, 하나라도 성공하면 상태를 published 로.
 */
export interface PublishAndRecordOptions {
  /**
   * 주면 플랫폼마다 락 안에서 다시 읽은 초안의 updatedAt 이 이 값과 같고 건너뛴(rejected)
   * 초안이 아닐 때만 게시한다(아니면 skipped draft_changed / draft_skipped). 확인 카드용 —
   * 첫 플랫폼을 올리는 사이 초안이 고쳐져도 두 번째 플랫폼이 어드민이 못 본 글을 올리지 않게.
   */
  expectUpdatedAt?: string
}

export async function publishAndRecord(
  draft: SocialPostDraft,
  platforms?: SocialPlatform[],
  opts: PublishAndRecordOptions = {}
): Promise<{ draft: SocialPostDraft | null; results: PublishResult[] }> {
  const targets =
    platforms && platforms.length > 0 ? platforms : (Object.keys(ADAPTERS) as SocialPlatform[])
  const held: string[] = []
  const publishedAt = new Map<SocialPlatform, string>()
  const results: PublishResult[] = []
  try {
    for (const platform of targets) {
      try {
        results.push(await publishOneLocked(draft, platform, held, publishedAt, opts))
      } catch (error) {
        // 어댑터는 자체적으로 잡지만, 재조회/마커 단계의 예외도 다른 플랫폼을 막지 않게.
        logger.error('[social/publish] publish step threw', { draftId: draft.id, platform, error })
        results.push({ ok: false, platform, error: 'publish_failed' })
      }
    }
    const recordable = results.some((r) => r.ok || !r.skipped || !UNRECORDED_SKIPS.has(r.skipped))
    if (!recordable) {
      const current = (await getDrafts(draft.date)).find((d) => d.id === draft.id) ?? null
      return { draft: current, results }
    }
    const updated = await recordResults(draft, results, publishedAt)
    return { draft: updated, results }
  } finally {
    // 기록까지 끝난 뒤 해제 — 다음 실행은 기록(또는 마커)을 보고 스킵한다.
    await Promise.all(held.map((k) => cacheDel(k)))
  }
}
