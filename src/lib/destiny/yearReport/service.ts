/**
 * 신년 리포트 — 실패한 구매 시도를 끝내는 한 곳(실패 표시 + 1회 환불).
 *
 * 돈 규칙(라우트·보기 페이지·어드민이 공유):
 *  - 상태 전이(pending|generating → failed)를 이긴 쪽만 환불한다. 스트림 콜백과 오래된 생성
 *    정리가 겹쳐도 한 번만.
 *  - 환불은 기존 refundCreditsOnce 로, 키는 행 id(`year-report:<id>`) — 한 시도 = 한 차감 = 한
 *    환불. 같은 키로 여러 번 불러도 한 번만 실제 환불된다.
 *  - 전이 기록이 DB 오류로 실패해도 환불은 시도한다(무음 과금보다 드문 중복 시도가 낫다 —
 *    중복은 refundCreditsOnce 키가 막는다).
 *
 * 차감·환불 로직 자체(src/lib/credits/**)는 건드리지 않고 부르기만 한다.
 */
import { refundCreditsOnce } from '@/lib/credits/refundOnce'
import { logger } from '@/lib/logger'
import { findStaleGenerating, markFailed, markRefunded } from './store'

/**
 * 생성 중 행을 '죽은 시도'로 볼 나이. 라우트 maxDuration(300초)보다 충분히 길어야 아직 쓰는
 * 중인 리포트를 환불하지 않는다.
 */
export const YEAR_REPORT_STALE_MS = 15 * 60 * 1000

export const YEAR_REPORT_API_ROUTE = '/api/year-report'

/** 한 시도의 환불 dedupe 키 — refundCreditsOnce 가 앞에 'refund:' 를 붙인다. */
export function yearReportRefundKey(reportId: string): string {
  return `year-report:${reportId}`
}

export interface FailAttemptResult {
  /** 이 호출이 failed 전이를 이겼다(또는 기록 실패로 이겼다고 본다). */
  failed: boolean
  refunded: boolean
}

/**
 * 시도를 실패로 끝내고, 차감됐으면(charged > 0) 한 번 환불한다. 던지지 않는다.
 *
 * @param charged 이 시도에서 실제로 차감한 크레딧(호출자가 아는 값 — DB 의 chargedCredits 가
 *   아직 안 적혔을 수 있다). 0 이면 환불하지 않는다.
 */
export async function failYearReportAttempt(
  attempt: { id: string; userId: string; charged: number },
  reason: string,
  now: Date
): Promise<FailAttemptResult> {
  let won: boolean
  try {
    won = await markFailed(attempt.id, reason)
  } catch (err) {
    logger.error('[yearReport] markFailed failed — refunding anyway (deduped by key)', {
      reportId: attempt.id,
      err: err instanceof Error ? err.message : String(err),
    })
    won = true
  }
  if (!won) return { failed: false, refunded: false }
  if (!(attempt.charged > 0)) return { failed: true, refunded: false }

  let refunded = false
  try {
    refunded = await refundCreditsOnce(yearReportRefundKey(attempt.id), {
      userId: attempt.userId,
      creditType: 'reading',
      amount: attempt.charged,
      reason: `year_report_${reason}`.slice(0, 64),
      apiRoute: YEAR_REPORT_API_ROUTE,
    })
  } catch (err) {
    logger.error('[yearReport] refund failed', {
      reportId: attempt.id,
      reason,
      err: err instanceof Error ? err.message : String(err),
    })
  }
  if (refunded) {
    try {
      await markRefunded(attempt.id, now)
    } catch (err) {
      logger.warn('[yearReport] markRefunded failed', {
        reportId: attempt.id,
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  logger.info('[yearReport] attempt failed', { reportId: attempt.id, reason, refunded })
  return { failed: true, refunded }
}

/**
 * 오래된 생성 중 시도 정리 — 서버 함수가 생성 도중 강제 종료되면 스트림 콜백(완성 저장·환불)이
 * 돌지 않아 '차감됐는데 리포트 없음'으로 남는다. 보기 페이지·같은 사용자의 새 요청·어드민 화면이
 * 이걸 불러 그런 시도를 실패 처리하고 환불한다.
 *
 * generating 행만 환불한다(차감이 기록된 행). pending 으로 오래 남은 행은 차감 전에 죽었거나
 * 차감 직후 상태 기록 전에 죽은 경우라 구분할 수 없다 — 실패로만 표시하고 경고를 남긴다
 * (CONSUME 감사행의 activityRef 가 행 id 라 대사로 찾을 수 있다).
 */
export async function settleStaleYearReports(
  now: Date,
  opts: { userId?: string; limit?: number } = {}
): Promise<number> {
  let settled = 0
  try {
    const stale = await findStaleGenerating(new Date(now.getTime() - YEAR_REPORT_STALE_MS), opts)
    for (const r of stale) {
      const charged = r.status === 'generating' ? r.chargedCredits : 0
      if (r.status === 'pending') {
        logger.warn('[yearReport] stale pending attempt — marking failed without refund', {
          reportId: r.id,
        })
      }
      const res = await failYearReportAttempt(
        { id: r.id, userId: r.userId, charged },
        r.status === 'generating' ? 'stale_generating' : 'stale_pending',
        now
      )
      if (res.failed) settled += 1
    }
  } catch (err) {
    logger.warn('[yearReport] stale settle failed', {
      err: err instanceof Error ? err.message : String(err),
    })
  }
  return settled
}
