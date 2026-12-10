// src/app/api/admin/social/shortkit/render/route.ts
//
// 숏폼 영상 즉석 렌더 — 초안 하나를 세로 영상(1080×1920 MP4)으로 렌더해 돌려준다. 틱톡은
// 심사받지 않은 앱의 게시를 비공개로 막아서, 사장님이 이 파일을 내려받아 앱에서 직접 올린다.
//
//  · 같은 렌더러(video.ts — ffmpeg 타임아웃·프로세스 그룹 kill 그대로), 같은 계획
//    (shortVideoKit.planShortVideo — 저장 비트 → 결정론 비트 → Ken Burns). LLM 호출 없음.
//  · 동시에 1개만: 인스턴스 안 플래그 + Redis 락(NX, TTL). 바쁘면 503 render_in_progress.
//    락 값은 요청마다 새 토큰이고, 풀 때는 그 토큰이 그대로일 때만 지운다(compare-and-delete) —
//    TTL 이 지나 다른 렌더가 다시 잡은 락을 늦게 끝난 렌더가 지우지 않는다.
//  · 결과는 저장하지 않는다(초안 videoUrl 을 바꾸면 IG 발행이 릴스로 바뀐다).
//  · 응답: MP4 바이트(Content-Disposition: attachment). 서버리스 응답 본문 상한(약 4.5MB)을
//    넘으면 Blob 이 설정돼 있을 때만 social/shortkit/ 경로에 올리고 JSON {url, downloadUrl}.
//  · 어드민 가드 + 분당 6회 레이트리밋 + 본문 4KB 상한.

import { randomUUID } from 'crypto'
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { put } from '@vercel/blob'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { formatZodErrors } from '@/lib/api/zodValidation'
import { cacheDelIfValue, cacheSetNx } from '@/lib/cache/redis-cache'
import { getDrafts } from '@/lib/social/draftStore'
import { blobDownloadUrl, buildKitItem, renderShortVideo } from '@/lib/social/shortVideoKit'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

/**
 * 렌더 전체 예산 — 키네틱(최대 120초) 실패 후 Ken Burns(최대 90초)까지 maxDuration 안에서.
 * 두 렌더 모두 프레임·카드 받기를 자기 timeoutMs 안에서 끝낸다(video.ts) — 받기가 멈춰도 예산을 넘지 않는다.
 */
const RENDER_BUDGET_MS = 240_000
/** Redis 락 TTL — 예산보다 길고 maxDuration(300초)보다 짧게(죽은 함수의 락이 오래 남지 않게). */
const RENDER_LOCK_TTL_SECONDS = 280
const SHORTKIT_RENDER_LOCK_KEY = 'social:lock:shortkit-render'
/** 이보다 크면 Blob 경유(서버리스 응답 본문 상한 약 4.5MB 아래로 여유). */
const INLINE_MAX_BYTES = 4_000_000

const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  draftId: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/),
})

// 인스턴스 안 동시 렌더 1개(ffmpeg 는 CPU·메모리를 크게 쓴다). Redis 락은 인스턴스 사이.
let localRenderBusy = false

/** 렌더 슬롯 — 못 잡으면 null. Redis 미설정/오류(null)면 인스턴스 안 플래그만으로. */
async function acquireRenderSlot(): Promise<{ release: () => Promise<void> } | null> {
  if (localRenderBusy) return null
  localRenderBusy = true
  // 이 요청만의 토큰 — 풀 때 Redis 값이 아직 이 토큰일 때만 지운다.
  const token = randomUUID()
  let redisLock: boolean | null
  try {
    redisLock = await cacheSetNx(SHORTKIT_RENDER_LOCK_KEY, token, RENDER_LOCK_TTL_SECONDS)
  } catch {
    redisLock = null
  }
  if (redisLock === false) {
    localRenderBusy = false
    return null
  }
  return {
    release: async () => {
      localRenderBusy = false
      if (redisLock) await cacheDelIfValue(SHORTKIT_RENDER_LOCK_KEY, token).catch(() => null)
    },
  }
}

function blobConfigured(): boolean {
  return (process.env.BLOB_READ_WRITE_TOKEN || '').trim() !== ''
}

export const POST = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const start = Date.now()
    const parsed = bodySchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_body', formatZodErrors(parsed.error))
    }
    const { date, draftId } = parsed.data

    const draft = (await getDrafts(date)).find((d) => d.id === draftId)
    if (!draft || draft.locale !== 'en' || draft.status === 'rejected') {
      return apiError(ErrorCodes.NOT_FOUND, 'draft_not_found')
    }
    const item = buildKitItem(draft)
    if (!item.renderKind) return apiError(ErrorCodes.BAD_REQUEST, 'nothing_to_render')

    const slot = await acquireRenderSlot()
    if (!slot) return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'render_in_progress')
    try {
      const out = await renderShortVideo(draft, { deadlineMs: start + RENDER_BUDGET_MS })
      if (!out) {
        logger.warn('[admin/social/shortkit] render failed', { draftId: draft.id.slice(0, 8) })
        return apiError(ErrorCodes.INTERNAL_ERROR, 'render_failed')
      }
      logger.info('[admin/social/shortkit] rendered', {
        draftId: draft.id.slice(0, 8),
        kind: out.kind,
        bytes: out.mp4.length,
        ms: Date.now() - start,
      })

      if (out.mp4.length > INLINE_MAX_BYTES && blobConfigured()) {
        const safeId = draft.id.replace(/[^A-Za-z0-9-]/g, '').slice(0, 64) || 'draft'
        const blob = await put(`social/shortkit/${date}-${safeId}-${out.kind}.mp4`, out.mp4, {
          access: 'public',
          contentType: 'video/mp4',
          addRandomSuffix: false,
          allowOverwrite: true,
        })
        return apiSuccess({
          url: blob.url,
          downloadUrl: blobDownloadUrl(blob.url),
          kind: out.kind,
          fileName: item.fileName,
        })
      }

      return new Response(new Uint8Array(out.mp4), {
        status: 200,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(out.mp4.length),
          'Content-Disposition': `attachment; filename="${item.fileName}"`,
          'Cache-Control': 'no-store',
          'X-Render-Kind': out.kind,
        },
      })
    } finally {
      await slot.release()
    }
  },
  {
    ...createAdminGuard({ route: 'admin/social/shortkit/render', limit: 6, windowSeconds: 60 }),
    maxBodyBytes: 4096,
  }
)
