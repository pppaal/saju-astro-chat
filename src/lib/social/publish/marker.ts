// src/lib/social/publish/marker.ts
//
// 발행 마커 — 플랫폼 게시가 성공하면 *초안 기록보다 먼저* 남기는 내구 기록
// (`social:published:{draftId}:{platform}`, TTL 60일). 초안 쓰기(mutateDrafts)가
// 실패해도 마커가 남아 같은 초안이 같은 플랫폼으로 다시 나가지 않는다(중복 게시 방지).
// 게시 요청 직전에는 같은 키에 "게시 중"(pending) 표시를 먼저 쓴다: Meta 가 올린 뒤 답이 오기 전에 실행이
// 죽어도 표시가 남아 다시 올리지 않는다(어드민에는 "확인 필요"). 성공하면 진짜 기록이 덮고, 분명한 거절이면
// 지운다. 발행 대상 선택(schedule.ts)과 발행 직전 재확인(publish/index.ts)이 둘 다 본다.
//
// 서버 전용.

import { cacheDel, cacheGetManyResult, cacheGetResult, cacheSet } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { publishMarkerKey } from '../draftStore'
import type { SocialPlatform, SocialPostDraft } from '../types'

/** 초안 보존(60일)과 같게 — 초안이 남아 있는 동안은 마커도 남는다. */
export const PUBLISH_MARKER_TTL_SECONDS = 60 * 24 * 60 * 60

export interface PublishMarker {
  externalId?: string
  url?: string
  /** ISO — 게시 성공 시각(pending 이면 게시를 요청한 시각). */
  at?: string
  /** 게시를 요청했고 답을 듣지 못했다 — 올라갔는지 사람이 확인해야 한다. */
  pending?: true
}

/** 메모리 맵 키(Redis 키 아님) — `${draftId}:${platform}`. */
export function markerMapKey(draftId: string, platform: SocialPlatform): string {
  return `${draftId}:${platform}`
}

export type PublishMarkerMap = ReadonlyMap<string, PublishMarker>

function toMarker(v: unknown): PublishMarker | null {
  if (v === null || v === undefined) return null
  if (typeof v !== 'object') return {} // 형식이 달라도 "존재" 자체가 발행 증거
  const o = v as Record<string, unknown>
  return {
    externalId: typeof o.externalId === 'string' ? o.externalId : undefined,
    url: typeof o.url === 'string' ? o.url : undefined,
    at: typeof o.at === 'string' ? o.at : undefined,
    ...(o.pending === true ? { pending: true as const } : {}),
  }
}

/**
 * 한 초안×플랫폼 마커 조회. 'error' = Redis 오류로 알 수 없음 — 발행 직전 확인은
 * 이때 발행하지 않는다(fail closed). Redis 미설정(개발)은 오류가 아니라 미존재.
 */
export async function readPublishMarker(
  draftId: string,
  platform: SocialPlatform
): Promise<PublishMarker | null | 'error'> {
  const res = await cacheGetResult<unknown>(publishMarkerKey(draftId, platform))
  if (res.hit) return toMarker(res.data)
  return res.error ? 'error' : null
}

/** 여러 초안의 마커를 한 번에 — 선택(스케줄) 단계용. 일괄 조회 실패 시 키별 조회로 폴백. */
export async function readPublishMarkers(
  drafts: SocialPostDraft[],
  platforms: readonly SocialPlatform[]
): Promise<Map<string, PublishMarker>> {
  const out = new Map<string, PublishMarker>()
  const pairs: Array<{ id: string; platform: SocialPlatform }> = []
  for (const d of drafts) for (const platform of platforms) pairs.push({ id: d.id, platform })
  if (pairs.length === 0) return out
  const keys = pairs.map((p) => publishMarkerKey(p.id, p.platform))
  const res = await cacheGetManyResult<unknown>(keys)
  let values: unknown[]
  if (res.hit && Array.isArray(res.data)) {
    values = res.data
  } else {
    values = await Promise.all(
      keys.map(async (k) => {
        const r = await cacheGetResult<unknown>(k)
        return r.hit ? r.data : null
      })
    )
  }
  pairs.forEach((p, i) => {
    const m = toMarker(values[i])
    if (m) out.set(markerMapKey(p.id, p.platform), m)
  })
  return out
}

/** 게시 성공 직후 마커 기록. Redis 저장 실패여도 인스턴스 L1 엔 남는다(같은 인스턴스 재발행 차단). */
export async function writePublishMarker(
  draftId: string,
  platform: SocialPlatform,
  marker: PublishMarker
): Promise<boolean> {
  const ok = await cacheSet(publishMarkerKey(draftId, platform), marker, PUBLISH_MARKER_TTL_SECONDS)
  if (!ok) logger.warn('[social/publish] publish marker not durable', { draftId, platform })
  return ok
}

/** 분명한 거절(아무것도 올라가지 않음) 뒤 "게시 중" 표시를 지운다. 못 지우면 자동 재시도만 막힌다. */
export async function clearPublishMarker(draftId: string, platform: SocialPlatform): Promise<void> {
  await cacheDel(publishMarkerKey(draftId, platform))
}
