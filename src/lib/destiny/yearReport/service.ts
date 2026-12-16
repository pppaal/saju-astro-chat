/**
 * 신년 리포트 — 실패한 구매 시도를 끝내는 한 곳(실패 표시 + 1회 환불).
 *
 * 돈 규칙(라우트·보기 페이지·크론·어드민이 공유):
 *  - 상태 전이(pending|generating → failed)를 이긴 쪽만 환불한다. 스트림 콜백과 오래된 생성
 *    정리가 겹쳐도 한 번만.
 *  - 환불 잠금은 그 행의 refundedAt 이다(영구). 차감된 시도면 실패 전이와 같은 조건부 쓰기에서
 *    refundedAt 을 찍고 나서 환불한다 — refundCreditsOnce 의 24h 마커가 지워진 뒤에 다시 정리가
 *    돌아도 같은 시도를 두 번 환불하지 않는다. 환불 키는 행 id(`year-report:<id>`)라 마커가 살아
 *    있는 동안엔 한 번 더 막힌다.
 *  - 전이 기록이 DB 오류로 실패하면 지금은 환불하지 않는다 — 행이 pending|generating 으로 남아
 *    오래된 생성 정리(크론·보기 페이지·같은 사용자의 다음 요청)가 조건부 전이로 다시 시도한다.
 *  - 환불이 던지면 잠금 표지를 되돌린다 — 정리가 "failed · 차감됨 · 환불 표지 없음" 행을 다시
 *    환불한다.
 *
 * 차감·환불 로직 자체(src/lib/credits/**)는 건드리지 않고 부르기만 한다.
 */
import { refundCreditsOnce } from '@/lib/credits/refundOnce'
import { logger } from '@/lib/logger'
import {
  claimRefundRetry,
  findChargedCredits,
  findStaleGenerating,
  findUnrefundedFailed,
  markFailed,
  releaseRefundLock,
} from './store'

/**
 * 생성 중 행을 '죽은 시도'로 볼 나이. 라우트 maxDuration(300초)보다 충분히 길어야 아직 쓰는
 * 중인 리포트를 환불하지 않는다.
 */
export const YEAR_REPORT_STALE_MS = 15 * 60 * 1000

export const YEAR_REPORT_API_ROUTE = '/api/year-report'

/**
 * 시도를 실패로 끝내는 사유 — YearReport.failReason 에 적히고, 차감된 시도면 원장 환급 사유가
 * `year_report_<사유>` 가 된다(어드민 라벨: src/lib/admin/ledgerLabels.ts, 가드 테스트가 확인).
 */
export const YEAR_REPORT_FAIL_REASONS = [
  'incomplete',
  'facts_check_failed',
  'persist_failed',
  'empty_or_error',
  'prestream_error',
  'stale_generating',
  'stale_pending',
  'charge_error',
] as const
export type YearReportFailReason = (typeof YEAR_REPORT_FAIL_REASONS)[number]

/** 환불을 다시 시도할 때의 원장 사유(첫 환불이 던져 잠금이 풀린 시도). */
export const YEAR_REPORT_REFUND_RETRY_REASON = 'year_report_refund_retry'

/** 실패 사유 → 원장 환급 사유. */
export function yearReportLedgerReason(reason: YearReportFailReason): string {
  return `year_report_${reason}`
}

/** 한 시도의 환불 dedupe 키 — refundCreditsOnce 가 앞에 'refund:' 를 붙인다. */
export function yearReportRefundKey(reportId: string): string {
  return `year-report:${reportId}`
}

export interface FailAttemptResult {
  /** 이 호출이 failed 전이를 이겼다. */
  failed: boolean
  refunded: boolean
}

const errMsg = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** 잠금을 이미 쥔 시도의 환불 — 던지면 잠금을 되돌린다. 던지지 않는다. */
async function refundLocked(
  attempt: { id: string; userId: string; charged: number },
  ledgerReason: string,
  lockedAt: Date
): Promise<boolean> {
  try {
    const did = await refundCreditsOnce(yearReportRefundKey(attempt.id), {
      userId: attempt.userId,
      creditType: 'reading',
      amount: attempt.charged,
      reason: ledgerReason,
      apiRoute: YEAR_REPORT_API_ROUTE,
    })
    // false = 같은 키로 이미 환불됨(마커) — 표지는 그대로 둔다.
    if (!did)
      logger.info('[yearReport] refund already done for this attempt', { reportId: attempt.id })
    return true
  } catch (err) {
    logger.error('[yearReport] refund failed — releasing the lock for a later retry', {
      reportId: attempt.id,
      reason: ledgerReason,
      err: errMsg(err),
    })
    await releaseRefundLock(attempt.id, lockedAt).catch((e) =>
      logger.error('[yearReport] refund lock release failed', {
        reportId: attempt.id,
        err: errMsg(e),
      })
    )
    return false
  }
}

/**
 * 시도를 실패로 끝내고, 차감됐으면(charged > 0) 한 번 환불한다. 던지지 않는다.
 *
 * @param charged 이 시도에서 실제로 차감한 크레딧(호출자가 아는 값 — DB 의 chargedCredits 가
 *   아직 안 적혔을 수 있다). 0 이면 환불하지 않는다.
 */
export async function failYearReportAttempt(
  attempt: { id: string; userId: string; charged: number },
  reason: YearReportFailReason,
  now: Date
): Promise<FailAttemptResult> {
  const lockAt = attempt.charged > 0 ? now : undefined
  let won: boolean
  try {
    won = await markFailed(attempt.id, reason, lockAt, lockAt ? attempt.charged : undefined)
  } catch (err) {
    // 전이를 못 적었다 — 지금 환불하면 잠금 없이 환불하게 된다. 행은 pending|generating 으로
    // 남고, 오래된 생성 정리가 조건부 전이(=잠금)로 다시 끝낸다.
    logger.error('[yearReport] markFailed failed — leaving the attempt for the stale settler', {
      reportId: attempt.id,
      reason,
      err: errMsg(err),
    })
    return { failed: false, refunded: false }
  }
  if (!won) return { failed: false, refunded: false }
  if (!lockAt) return { failed: true, refunded: false }
  const refunded = await refundLocked(attempt, yearReportLedgerReason(reason), lockAt)
  logger.info('[yearReport] attempt failed', { reportId: attempt.id, reason, refunded })
  return { failed: true, refunded }
}

/**
 * 오래된 시도 정리 — 서버 함수가 생성 도중 강제 종료되면 스트림 콜백(완성 저장·환불)이 돌지 않아
 * '차감됐는데 리포트 없음'으로 남는다. 크론(/api/cron/year-report-settle)·보기 페이지·같은
 * 사용자의 새 요청·어드민 화면이 이걸 불러 그런 시도를 실패 처리하고 환불한다. 판매 플래그와
 * 무관하게 돈다(판매를 닫아도 이미 받은 돈은 정리돼야 한다).
 *
 * generating 행은 기록된 차감액을 환불한다. pending 으로 오래 남은 행은 차감 전에 죽었거나 차감
 * 직후 상태 기록 전에 죽은(또는 차감 응답을 잃은) 경우다 — 원장(CONSUME 감사행의 activityRef =
 * 행 id)을 읽어 차감이 있었으면 그만큼 한 번 환불하고, 없으면 실패로만 표시한다. 원장을 못 읽으면
 * 그 행은 건드리지 않고 다음 정리로 미룬다.
 * 환불이 던져 표지 없이 failed 로 남은 차감 시도도 여기서 다시 환불한다.
 *
 * @returns 이번에 끝낸(실패 처리 또는 환불 재시도한) 시도 수.
 */
export async function settleStaleYearReports(
  now: Date,
  opts: { userId?: string; limit?: number } = {}
): Promise<number> {
  let settled = 0
  const olderThan = new Date(now.getTime() - YEAR_REPORT_STALE_MS)
  try {
    const stale = await findStaleGenerating(olderThan, opts)
    for (const r of stale) {
      let charged = r.status === 'generating' ? r.chargedCredits : 0
      if (r.status === 'pending') {
        try {
          charged = await findChargedCredits(r.userId, r.id)
        } catch (err) {
          logger.warn('[yearReport] stale pending attempt — ledger check failed, retrying later', {
            reportId: r.id,
            err: errMsg(err),
          })
          continue
        }
        logger.warn(
          charged > 0
            ? '[yearReport] stale pending attempt was charged — failing it with a refund'
            : '[yearReport] stale pending attempt was never charged — marking failed',
          { reportId: r.id, charged }
        )
      }
      const res = await failYearReportAttempt(
        { id: r.id, userId: r.userId, charged },
        r.status === 'generating' ? 'stale_generating' : 'stale_pending',
        now
      )
      if (res.failed) settled += 1
    }
  } catch (err) {
    logger.warn('[yearReport] stale settle failed', { err: errMsg(err) })
  }
  try {
    const unrefunded = await findUnrefundedFailed(olderThan, opts)
    for (const r of unrefunded) {
      if (!(await claimRefundRetry(r.id, now))) continue
      await refundLocked(
        { id: r.id, userId: r.userId, charged: r.chargedCredits },
        YEAR_REPORT_REFUND_RETRY_REASON,
        now
      )
      settled += 1
    }
  } catch (err) {
    logger.warn('[yearReport] refund retry failed', { err: errMsg(err) })
  }
  return settled
}
