// src/app/api/admin/social/generate/route.ts
//
// 소셜 초안 생성 — 어드민이 "오늘 초안 만들기"를 누르면 그 날짜(기본: 미국 동부
// 소셜 데이)의 *없는 슬롯만* 채운다(멱등). force 는 발행된 슬롯을 보존한 채
// 나머지 슬롯을 새로 만들어 교체한다. 마감 안에 못 끝낸 슬롯은 부분 결과로
// 돌려주고, 다시 누르면 나머지를 채운다. 초안 크론과 같은 실행 락을 써서 크론과
// 겹쳐 같은 슬롯에 Claude 비용을 두 번 쓰지 않는다.
// 만화 날(SOCIAL_TOONS)에는 그날 만화의 빈 자리를 채운다 — force 는 "빼기"한 만화도 새로 만든다.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { getDrafts } from '@/lib/social/draftStore'
import { socialDayKey } from '@/lib/social/dayKey'
import { fillDailyDrafts, type FillReport } from '@/lib/social/generateDrafts'
import { toonDay } from '@/lib/social/toon/pipeline/config'
import { fillToonDay, type ToonFillReport } from '@/lib/social/toon/pipeline/make'
import type { SocialPostDraft } from '@/lib/social/types'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const FILL_DEADLINE_MS = 240_000
// 진행 중인 Claude 호출은 이때 abort — maxDuration 300 안에서 응답이 나간다.
const FILL_CALL_DEADLINE_MS = 280_000
const RUN_LOCK_TTL_SECONDS = 290
const TOON_WRITER_DEADLINE_MS = 220_000

interface GenerateResult {
  date: string
  created: boolean
  drafts: SocialPostDraft[]
  /** 이번 요청의 채움 리포트 — 락에 막혀 건너뛰었으면 null. */
  fill: FillReport | null
  /** 만화 날의 채움 리포트 (그날은 fill 이 null) */
  toons?: ToonFillReport
  skipped?: 'locked'
}

export const POST = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const start = Date.now()
    let date = socialDayKey()
    let force = false
    try {
      const body = (await req.json().catch(() => null)) as {
        date?: string
        force?: boolean
      } | null
      if (body?.date && DATE_RE.test(body.date)) date = body.date
      force = body?.force === true
    } catch {
      /* body 없음 — 오늘 날짜로 */
    }

    // 지난 만화 날에는 새로 만들지 않는다 — 올라가지도 않을 그림에 돈만 든다.
    if (toonDay(date) && date < socialDayKey()) {
      return apiError(ErrorCodes.BAD_REQUEST, 'day_is_over')
    }

    const lockKey = `social:lock:drafts-cron:${date}`
    const lock = await cacheSetNx(lockKey, String(start), RUN_LOCK_TTL_SECONDS)
    try {
      if (lock === false) {
        // 크론(또는 다른 어드민 요청)이 이미 채우는 중 — 현재 상태만 돌려준다.
        const drafts = await getDrafts(date)
        if (drafts.length === 0) {
          return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'generation_in_progress')
        }
        const result: GenerateResult = {
          date,
          created: false,
          drafts,
          fill: null,
          skipped: 'locked',
        }
        return apiSuccess(result)
      }
      if (toonDay(date)) {
        const toons = await fillToonDay(date, {
          deadlineMs: start + TOON_WRITER_DEADLINE_MS,
          replaceDropped: force,
        })
        if (toons.total === 0) {
          return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'generation_unavailable')
        }
        const result: GenerateResult = {
          date,
          created: toons.created > 0,
          drafts: await getDrafts(date),
          fill: null,
          toons,
        }
        return apiSuccess(result)
      }
      const fill = await fillDailyDrafts(date, {
        deadlineMs: start + FILL_DEADLINE_MS,
        callDeadlineMs: start + FILL_CALL_DEADLINE_MS,
        force,
      })
      const drafts = await getDrafts(date)
      if (drafts.length === 0) {
        return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'generation_unavailable')
      }
      const result: GenerateResult = { date, created: fill.created > 0, drafts, fill }
      return apiSuccess(result)
    } catch (error) {
      logger.error('[admin/social/generate] failed', { date, error })
      return apiError(ErrorCodes.INTERNAL_ERROR, 'generation_failed')
    } finally {
      if (lock === true) await cacheDel(lockKey)
    }
  },
  createAdminGuard({ route: 'admin/social/generate' })
)
