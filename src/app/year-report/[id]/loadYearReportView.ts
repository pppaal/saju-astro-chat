/* ============================================================
   /year-report/[id] — 보관된 신년 리포트 로더 (주인만)
   ───────────────────────────────────────────────────────────
   - 판매 플래그와 무관하다 — 판매 기간이 끝나 플래그를 꺼도 산 사람은 계속 읽는다. 산 적 없는
     사람에겐 어떤 id 도 missing(404)이라 기능은 여전히 숨는다.
   - 비로그인 → login(로그인 모달로 이 페이지에 돌아오게).
   - 남의 리포트 · 없는 id · 형식이 틀린 id → missing(404 — 존재 여부를 드러내지 않는다).
   - 생성 중인데 오래 멈춘 시도는 먼저 정리(실패 + 1회 환불)하고 다시 읽는다.
   - 저장본이 v3 봉투({v:3, schemaVersion, cross, calendar, text, …}) · v2 봉투({v:2, cross, text})면 엔진
     날짜와 함께 마크다운으로 편다(yearReportContentToMarkdown — 새 화면 전까지의 다리). v1 마크다운·깨진
     JSON 원문도 읽을 수 있게 편다.
   - 완성본이면 리포트 위 "나의 네 기둥" 카드를 엔진 사실에서 다시 계산해 싣는다(모델 아님 —
     본문이 "연주의 개"처럼 부르는 기둥을 읽는 사람이 볼 수 있게). 계산이 실패하면 카드만 뺀다.
   ============================================================ */

import { detectServerLocale } from '@/i18n/server'
import { getServerSession } from '@/lib/auth/session'
import { logger } from '@/lib/logger'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { snapshotToFactsInput, type YearReportBirthSnapshot } from '@/lib/destiny/yearReport/input'
import { buildPillarCard, type PillarCardCell } from '@/lib/destiny/yearReport/pillarCard'
import { findForOwner, type YearReportStatus } from '@/lib/destiny/yearReport/store'
import { yearReportContentToMarkdown } from '@/lib/destiny/yearReport/reportSchema'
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
  /** 생성 중 페이지가 언제까지 스스로 새로고침할지(이 시각이 지나면 정리가 끝낸다) — ISO. */
  staleAt: string
  /** 완성본의 "나의 네 기둥" 카드(엔진 사실). 계산 실패·미완성이면 null. */
  pillars: PillarCardCell[] | null
}

export type YearReportViewLoad =
  | { kind: 'login'; lang: Lang }
  | { kind: 'missing' }
  | { kind: 'ok'; lang: Lang; report: YearReportView; salesOpen: boolean }

/** cuid 모양만 받는다 — 임의 문자열로 DB 를 두드리지 않게. */
const ID_RE = /^[a-z0-9]{12,40}$/i

export async function loadYearReportView(
  id: string,
  now: Date = new Date()
): Promise<YearReportViewLoad> {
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

  const pillars =
    rec.status === 'completed' && rec.birthSnapshot
      ? await pillarCardFor(rec.birthSnapshot, lang, now)
      : null

  return {
    kind: 'ok',
    lang,
    salesOpen: isYearReportEnabled(),
    report: {
      id: rec.id,
      status: rec.status,
      content:
        rec.status === 'completed'
          ? yearReportContentToMarkdown(rec.content, rec.locale === 'ko' ? 'ko' : 'en')
          : '',
      chargedCredits: rec.chargedCredits,
      refunded: rec.refundedAt !== null,
      datesTz: rec.birthSnapshot?.datesTz ?? null,
      completedAt: rec.completedAt ? rec.completedAt.toISOString() : null,
      staleAt: new Date(rec.createdAt.getTime() + YEAR_REPORT_STALE_MS).toISOString(),
      pillars,
    },
  }
}

async function pillarCardFor(
  snapshot: YearReportBirthSnapshot,
  lang: Lang,
  now: Date
): Promise<PillarCardCell[] | null> {
  try {
    const facts = await buildYearReportFacts(snapshotToFactsInput(snapshot), {
      now,
      targetYear: YEAR_REPORT_TARGET_YEAR,
      astro: false,
    })
    return buildPillarCard(facts, lang)
  } catch (err) {
    // 출생 값은 남기지 않는다 — 오류 메시지만.
    logger.warn('[year-report/view] pillar card failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}
