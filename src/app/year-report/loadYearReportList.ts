/* ============================================================
   /year-report — 내가 산 신년 리포트 목록 로더 (주인만)
   ───────────────────────────────────────────────────────────
   산 리포트로 돌아오는 길 — 판매 플래그와 무관하다(판매가 끝나 /2027 이 404 여도 열린다).
   - 비로그인 → login.
   - 리포트가 하나도 없고 판매도 닫혔으면 → missing(404, 기능이 보이지 않게).
   - 목록에는 상태·날짜만(출생 값·본문 없음).
   ============================================================ */

import { detectServerLocale } from '@/i18n/server'
import { getServerSession } from '@/lib/auth/session'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { listForOwner, type YearReportStatus } from '@/lib/destiny/yearReport/store'

type Lang = 'ko' | 'en'

export interface YearReportListItem {
  id: string
  status: YearReportStatus
  /** 구매 시각 ISO. */
  createdAt: string
  refunded: boolean
}

export type YearReportListLoad =
  | { kind: 'login'; lang: Lang }
  | { kind: 'missing' }
  | { kind: 'ok'; lang: Lang; salesOpen: boolean; items: YearReportListItem[] }

export async function loadYearReportList(): Promise<YearReportListLoad> {
  const lang = await detectServerLocale()
  const salesOpen = isYearReportEnabled()
  const session = await getServerSession()
  const userId = session?.user?.id
  if (!userId) return { kind: 'login', lang }
  const rows = await listForOwner(userId, YEAR_REPORT_TARGET_YEAR)
  if (!rows.length && !salesOpen) return { kind: 'missing' }
  return {
    kind: 'ok',
    lang,
    salesOpen,
    items: rows.map((r) => ({
      id: r.id,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      refunded: r.refundedAt !== null,
    })),
  }
}
