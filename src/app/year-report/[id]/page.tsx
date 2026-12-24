/* ============================================================
   /year-report/[id] — 보관된 2027 리포트 (주인만)
   ───────────────────────────────────────────────────────────
   남의 리포트 · 없는 id 는 404. 판매 플래그와 무관하다(판매가 끝나도 산 사람은 읽는다).
   v3 완성본 → "나의 2027 달력"(YearCalendarReport — 벽 달력 · 구간 카드 · 달마다 · 날 시트 ·
   달력에 넣기 · 공유 카드). 그 밖(v2 · v1 마크다운 · 깨진 원문)은 예전 한 단 읽기 화면(폴백):
   "나의 네 기둥" 카드 + 마크다운 + 인쇄/공유. v4 · v5(새 리포트) → YearReport, 쓰는 중이면 WaitingReport.
   예전 리포트의 생성 중 · 실패 · 로그인 상태는 폴백 화면 틀을 쓴다.
   ============================================================ */

import { cache } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SitePage } from '@/components/site/SitePage'
import { PenMark } from '@/components/yearReport/ui'
import ReportMarkdown from '@/components/yearReport/ReportMarkdown'
import YearCalendarReport from '@/components/yearReport/YearCalendarReport'
import { WaitingReport } from '@/components/twoReports/WaitingReport'
import { REPORT_WORDS } from '@/components/twoReports/words'
import { YearReport } from '@/components/twoReports/YearReport'
import { detectServerLocale } from '@/i18n/server'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { loadYearReportView } from './loadYearReportView'
import { GeneratingRefresher, ReportActions, SignInPrompt } from './ReportClientBits'
import styles from './report.module.css'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }
/** 제목과 화면이 한 번 읽은 것을 같이 쓴다. */
const load = cache((id: string) => loadYearReportView(id))

// 개인 리포트 — 검색에 올리지 않는다. 제목은 ko/en 쌍(로케일 스위치를 거친 서버 로케일).
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).id)
  const lang = data.kind === 'missing' ? await detectServerLocale() : data.lang
  const year = YEAR_REPORT_TARGET_YEAR
  // 달력이 아닌 새 리포트(v4)는 첫 화면의 붉은 줄이 이름이다: "Your 2027".
  const { yearly, waiting } = data.kind === 'ok' ? data.report : {}
  const title =
    yearly?.report.versions[yearly.opens]?.top.label ??
    (waiting && (waiting.top?.label ?? REPORT_WORDS[lang].waiting.label))
  return {
    title: title ?? (lang === 'ko' ? `나의 ${year} 달력` : `Your ${year} calendar`),
    robots: { index: false, follow: false },
  }
}

export default async function YearReportPage({ params }: Props) {
  const { id } = await params
  const data = await load(id)
  if (data.kind === 'missing') notFound()
  const L = (ko: string, en: string) => (data.lang === 'ko' ? ko : en)

  if (data.kind === 'login') {
    return (
      <SitePage locale={data.lang} action={null} width="text">
        <p className={styles.status}>
          {L(
            '내 리포트는 로그인한 계정에서만 열려요.',
            'Your report opens only when you’re signed in to the account that bought it.'
          )}
        </p>
        <SignInPrompt lang={data.lang} id={id} />
      </SitePage>
    )
  }

  const { report, lang, salesOpen } = data
  if (report.yearly) {
    return (
      <SitePage locale={lang} action={null}>
        <YearReport {...report.yearly} reportId={report.id} locale={lang} />
      </SitePage>
    )
  }
  if (report.waiting) {
    return (
      <SitePage locale={lang} action={null}>
        <WaitingReport top={report.waiting.top} locale={lang} />
        <GeneratingRefresher staleAt={report.staleAt} />
      </SitePage>
    )
  }
  if (report.status === 'completed' && report.calendar) {
    const c = report.calendar
    return (
      <SitePage locale={lang} action={null}>
        <YearCalendarReport
          view={c.view}
          reportId={report.id}
          tz={c.tz}
          serverToday={c.serverToday}
        />
      </SitePage>
    )
  }
  const year = YEAR_REPORT_TARGET_YEAR
  return (
    <SitePage locale={lang} action={null} width="text">
      <div data-print-area>
        <Link
          href={salesOpen ? '/2027' : '/year-report'}
          className={`${styles.link} ${styles.back}`}
          data-print-hide
        >
          <PenMark id="left" />
          {salesOpen
            ? L(`${year} 미리보기`, `${year} preview`)
            : L(`내 ${year} 리포트`, `Your ${year} reports`)}
        </Link>
        {report.status === 'completed' && (
          <>
            {report.pillars && (
              <section
                className={styles.pillars}
                aria-label={L('나의 네 기둥', 'Your four pillars')}
              >
                <p className={styles.pillarsTitle}>
                  {L('나의 네 기둥 (사주)', 'Your four pillars (Saju)')}
                </p>
                <dl className={styles.pillarGrid}>
                  {report.pillars.map((p) => (
                    <div key={p.key} className={styles.pillarCell}>
                      <dt className={styles.pillarLabel}>{p.label}</dt>
                      <dd className={styles.pillarWords}>
                        {p.words ?? L('모름 (출생 시각 미상)', 'unknown (no birth time)')}
                        {p.words && p.hanja ? (
                          <span className={styles.pillarHanja} aria-hidden="true">
                            {p.hanja}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className={styles.small}>
                  {L(
                    '리포트가 "연주의 개", "일주의 닭"처럼 부르는 기둥이 이 표예요. 일주는 나를 나타내요.',
                    'When the report says “the Dog in your year pillar” or “your day pillar”, it means this table. Your day pillar stands for you.'
                  )}
                </p>
              </section>
            )}
            <ReportMarkdown content={report.content} />
            <p className={styles.meta}>
              {report.datesTz
                ? L(
                    `날짜는 ${report.datesTz} 시간 기준이에요. `,
                    `Dates are in ${report.datesTz} time. `
                  )
                : ''}
              {L(
                '사주와 점성은 되돌아보고 계획하는 데 쓰는 관점이에요 — 예언이나 전문 조언이 아니에요.',
                'Saju and astrology are a lens for reflection and planning — not a prediction, and not professional advice.'
              )}
            </p>
          </>
        )}
        {(report.status === 'pending' || report.status === 'generating') && (
          <>
            <p className={styles.status}>
              {L(
                '리포트를 쓰는 중이에요. 보통 1~2분 걸려요 — 이 페이지가 저절로 새로고침돼요. 끝내지 못하면 크레딧은 자동으로 돌아가고, 이 페이지에 그렇게 표시돼요.',
                'Your report is being written. It usually takes a minute or two — this page refreshes on its own. If it can’t be finished, the credits go back to your balance automatically and this page will say so.'
              )}
            </p>
            <GeneratingRefresher staleAt={report.staleAt} />
          </>
        )}
        {report.status === 'failed' && (
          <>
            <p className={styles.status}>
              {L('이 리포트는 끝까지 쓰지 못했어요.', 'This report couldn’t be finished.')}{' '}
              {report.chargedCredits > 0
                ? report.refunded
                  ? L(
                      `${report.chargedCredits}크레딧은 돌려드렸어요.`,
                      `The ${report.chargedCredits} credits were returned to your balance.`
                    )
                  : L(
                      `${report.chargedCredits}크레딧 환불이 아직 확인되지 않았어요. 잔액에 돌아오지 않았으면 문의해 주세요.`,
                      `We couldn’t confirm the refund of ${report.chargedCredits} credits yet. If they aren’t back in your balance, please contact us.`
                    )
                : L('크레딧은 차감되지 않았어요.', 'No credits were taken.')}
            </p>
            <p className={styles.small}>
              {salesOpen && (
                <Link href="/2027" className={styles.link}>
                  {L('미리보기로 돌아가 다시 시도하기', 'Go back to the preview to try again')}
                </Link>
              )}
              {salesOpen && report.chargedCredits > 0 && !report.refunded && ' · '}
              {report.chargedCredits > 0 && !report.refunded && (
                <Link href="/contact" className={styles.link}>
                  {L('문의하기', 'Contact us')}
                </Link>
              )}
            </p>
          </>
        )}
        {report.status === 'completed' && <ReportActions lang={lang} id={report.id} />}
      </div>
    </SitePage>
  )
}
