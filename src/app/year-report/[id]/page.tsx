/* ============================================================
   /year-report/[id] — 보관된 2027 신년 리포트 (주인만)
   ───────────────────────────────────────────────────────────
   남의 리포트 · 없는 id 는 404. 판매 플래그와 무관하다(판매가 끝나도 산 사람은 읽는다).
   읽기 좋은 한 단 레이아웃, 인쇄용 CSS, 리포트 위 "나의 네 기둥" 카드(엔진 사실 — 본문이 부르는
   기둥 이름을 볼 수 있게). 공유는 제목 + 엔진 사실 요약만(출생 정보·모델 글 없음).
   ============================================================ */

import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ReportMarkdown from '@/components/yearReport/ReportMarkdown'
import { detectServerLocale } from '@/i18n/server'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { loadYearReportView } from './loadYearReportView'
import { GeneratingRefresher, ReportActions, SignInPrompt } from './ReportClientBits'
import styles from './report.module.css'

export const dynamic = 'force-dynamic'

// 개인 리포트 — 검색에 올리지 않는다. 제목은 ko/en 쌍(로케일 스위치를 거친 서버 로케일).
export async function generateMetadata(): Promise<Metadata> {
  const lang = await detectServerLocale()
  const year = YEAR_REPORT_TARGET_YEAR
  return {
    title: lang === 'ko' ? `나의 ${year} 리포트` : `Your ${year} report`,
    robots: { index: false, follow: false },
  }
}

export default async function YearReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await loadYearReportView(id)
  if (data.kind === 'missing') notFound()
  const L = (ko: string, en: string) => (data.lang === 'ko' ? ko : en)

  if (data.kind === 'login') {
    return (
      <main className={styles.page}>
        <div className={styles.wrap}>
          <div className={styles.paper}>
            <p className={styles.status}>
              {L(
                '내 리포트는 로그인한 계정에서만 열려요.',
                'Your report opens only when you’re signed in to the account that bought it.'
              )}
            </p>
            <SignInPrompt lang={data.lang} id={id} />
          </div>
        </div>
      </main>
    )
  }

  const { report, lang, salesOpen } = data
  const year = YEAR_REPORT_TARGET_YEAR
  return (
    <main className={styles.page} data-print-area>
      <div className={styles.wrap}>
        <Link href={salesOpen ? '/2027' : '/year-report'} className={styles.back} data-print-hide>
          {salesOpen
            ? L(`← ${year} 미리보기`, `← ${year} preview`)
            : L(`← 내 ${year} 리포트`, `← Your ${year} reports`)}
        </Link>
        <div className={styles.paper}>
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
        </div>
        {report.status === 'completed' && <ReportActions lang={lang} id={report.id} />}
      </div>
    </main>
  )
}
