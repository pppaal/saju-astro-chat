/* ============================================================
   /year-report/[id] — 보관된 신년 리포트 로더 (주인만)
   ───────────────────────────────────────────────────────────
   - 플래그 꺼짐 → off(404).
   - 비로그인 → login(로그인 모달로 이 페이지에 돌아오게).
   - 남의 리포트 · 없는 id · 형식이 틀린 id → missing(404 — 존재 여부를 드러내지 않는다).
   - 생성 중인데 오래 멈춘 시도는 먼저 정리(실패 + 1회 환불)하고 다시 읽는다.
   ============================================================ */

import { detectServerLocale } from '@/i18n/server'
import { getServerSession } from '@/lib/auth/session'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { findForOwner, type YearReportStatus } from '@/lib/destiny/yearReport/store'
import { settleStaleYearReports, YEAR_REPORT_STALE_MS } from '@/lib/destiny/yearReport/service'

type Lang = 'ko' | 'en'

export interface YearReportView {
  id: string
  status: YearReportStatus
  content: string
  /** 이 시도에서 실제로 차감된 크레딧(0 = 차감 전에 끝남). */
  chargedCredits: number
  refunded: boolean
  /** 리포트 날짜의 tz(구매 때 보는 사람 tz). */
  datesTz: string | null
  completedAt: string | null
}

export type YearReportViewLoad =
  | { kind: 'off' }
  | { kind: 'login'; lang: Lang }
  | { kind: 'missing' }
  | { kind: 'ok'; lang: Lang; report: YearReportView }

/** cuid 모양만 받는다 — 임의 문자열로 DB 를 두드리지 않게. */
const ID_RE = /^[a-z0-9]{12,40}$/i

export async function loadYearReportView(
  id: string,
  now: Date = new Date()
): Promise<YearReportViewLoad> {
  if (!isYearReportEnabled()) return { kind: 'off' }
  const lang = await detectServerLocale()
  const session = await getServerSession()
  const userId = session?.user?.id
  if (!userId) return { kind: 'login', lang }
  if (!ID_RE.test(id)) return { kind: 'missing' }

  let rec = await findForOwner(id, userId)
  if (!rec) return { kind: 'missing' }
  if (
    (rec.status === 'pending' || rec.status === 'generating') &&
    now.getTime() - rec.createdAt.getTime() > YEAR_REPORT_STALE_MS
  ) {
    await settleStaleYearReports(now, { userId, limit: 5 })
    rec = (await findForOwner(id, userId)) ?? rec
  }

  return {
    kind: 'ok',
    lang,
    report: {
      id: rec.id,
      status: rec.status,
      content: rec.status === 'completed' ? rec.content : '',
      chargedCredits: rec.chargedCredits,
      refunded: rec.refundedAt !== null,
      datesTz: rec.birthSnapshot?.datesTz ?? null,
      completedAt: rec.completedAt ? rec.completedAt.toISOString() : null,
    },
  }
}
