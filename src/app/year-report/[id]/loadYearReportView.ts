/* ============================================================
   /year-report/[id] — 보관된 신년 리포트 로더 (주인만)
   ───────────────────────────────────────────────────────────
   - 판매 플래그와 무관하다 — 판매 기간이 끝나 플래그를 꺼도 산 사람은 계속 읽는다. 산 적 없는
     사람에겐 어떤 id 도 missing(404)이라 기능은 여전히 숨는다.
   - 비로그인 → login(로그인 모달로 이 페이지에 돌아오게).
   - 남의 리포트 · 없는 id · 형식이 틀린 id → missing(404 — 존재 여부를 드러내지 않는다).
   - 생성 중인데 오래 멈춘 시도는 먼저 정리(실패 + 1회 환불)하고 다시 읽는다.
   - 저장본이 v3 봉투({v:3, schemaVersion, cross, calendar, text, …})면 "나의 2027 달력" 화면 모델
     (buildYearCalendarView — 저장된 엔진 달력 + 글, 모자란 칸은 결정론 템플릿)을 싣는다. 엔진을 다시
     돌리지 않는다 — 산 그대로 보인다.
   - 저장본이 v4 · v5 봉투(새 리포트)면 그 글을 화면 언어 하나로 줄여 싣는다(yearly). v5 의 AI 글은 화면
     언어로 쓰였을 때만 같이 싣는다 — 아니면 표 글이 열린다.
   - 새 리포트가 쓰이는 중이면(TWO_REPORTS) 기다리는 화면이 먼저 보여 줄 것(그림 · 날)을 싣는다(waiting).
   - v2 봉투({v:2, cross, text}) · v1 마크다운 · 깨진 JSON 원문은 예전 긴 화면(폴백)으로 — 마크다운으로
     펴고(yearReportContentToMarkdown), 리포트 위 "나의 네 기둥" 카드를 엔진 사실에서 다시 계산해
     싣는다(모델 아님). 계산이 실패하면 카드만 뺀다.
   ============================================================ */

import { cookies } from 'next/headers'
import { detectServerLocale } from '@/i18n/server'
import { getServerSession } from '@/lib/auth/session'
import { logger } from '@/lib/logger'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { snapshotToFactsInput, type YearReportBirthSnapshot } from '@/lib/destiny/yearReport/input'
import { buildPillarCard, type PillarCardCell } from '@/lib/destiny/yearReport/pillarCard'
import { findForOwner, type YearReportStatus } from '@/lib/destiny/yearReport/store'
import {
  parseYearReportContent,
  yearReportContentToMarkdown,
} from '@/lib/destiny/yearReport/reportSchema'
import { buildYearCalendarView } from '@/lib/destiny/yearReport/calendarView'
import { todayInTz, type YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { settleStaleYearReports, YEAR_REPORT_STALE_MS } from '@/lib/destiny/yearReport/service'
import { aiText, type AiText } from '@/components/twoReports/aiText'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import { inLanguage, type InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { VERSION_COOKIE, versionToOpen } from '@/lib/destiny/twoReports/openVersion'
import type { Answer, VersionId, YearlyReport } from '@/lib/destiny/twoReports/types'
import { waitingTop, type WaitingTop } from '@/lib/destiny/twoReports/waitingTop'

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
  /** 완성본의 "나의 네 기둥" 카드(엔진 사실) — 폴백 화면 전용. 계산 실패·미완성·v3 면 null. */
  pillars: PillarCardCell[] | null
  /** v3 완성본의 달력 화면 모델. 그 밖(v2 · v1 · 미완성)은 null — content 마크다운 폴백. */
  calendar: { view: YearCalendarView; tz: string; serverToday: string } | null
  /** v4 · v5 완성본(새 리포트). 그 밖에는 null. */
  yearly: {
    report: InLanguage<YearlyReport>
    answer: Answer
    opens: VersionId
    ai: AiText | null
  } | null
  /** 새 리포트가 쓰이는 중. top 은 표 리포트가 이미 아는 것 — 캐시에 없으면 null. */
  waiting: { top: InLanguage<WaitingTop> | null } | null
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

  const writing = rec.status === 'pending' || rec.status === 'generating'
  const known = writing && twoReportsEnabled() ? await waitingTop(rec.id) : undefined
  const yearly = rec.status === 'completed' ? await yearlyFor(rec.content, lang) : null
  const calendar =
    rec.status === 'completed' && !yearly ? calendarFor(rec.id, rec.content, lang, now) : null
  const pillars =
    rec.status === 'completed' && !yearly && !calendar && rec.birthSnapshot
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
        rec.status === 'completed' && !yearly && !calendar
          ? yearReportContentToMarkdown(rec.content, rec.locale === 'ko' ? 'ko' : 'en')
          : '',
      chargedCredits: rec.chargedCredits,
      refunded: rec.refundedAt !== null,
      datesTz: rec.birthSnapshot?.datesTz ?? null,
      completedAt: rec.completedAt ? rec.completedAt.toISOString() : null,
      staleAt: new Date(rec.createdAt.getTime() + YEAR_REPORT_STALE_MS).toISOString(),
      pillars,
      calendar,
      yearly,
      waiting: known === undefined ? null : { top: known && inLanguage(known, lang) },
    },
  }
}

/** v4 · v5 저장본 → 화면 언어 하나의 글. 읽는 이가 바꿔 둔 글(혼자 · 둘이)은 이 리포트의 쿠키가 기억한다. */
async function yearlyFor(content: string, lang: Lang): Promise<YearReportView['yearly']> {
  const parsed = parseYearReportContent(content)
  if (parsed.kind !== 'v4') return null
  const asked = (await cookies()).get(VERSION_COOKIE)?.value
  const opens = versionToOpen(parsed.report, parsed.answer, asked)
  return (
    opens && {
      report: inLanguage(parsed.report, lang),
      answer: parsed.answer,
      opens,
      ai: aiText(parsed.ai, lang),
    }
  )
}

/** v3 저장본 → 달력 화면 모델. 화면 언어는 로케일 스위치를 거친 서버 로케일(EN 전용이면 en —
 *  글이 다른 언어로 쓰였으면 그 칸은 템플릿으로). 모양이 틀리면 null(폴백 화면). */
function calendarFor(
  id: string,
  content: string,
  lang: Lang,
  now: Date
): YearReportView['calendar'] {
  const parsed = parseYearReportContent(content)
  if (parsed.kind !== 'v3') return null
  try {
    const view = buildYearCalendarView({
      calendar: parsed.calendar,
      text: parsed.lang === lang ? parsed.text : null,
      lang,
      uidBase: id,
    })
    const tz = parsed.calendar.tz
    return { view, tz, serverToday: todayInTz(now, tz) }
  } catch (err) {
    logger.warn('[year-report/view] calendar view failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return null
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
