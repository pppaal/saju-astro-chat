/* ============================================================
   /year-report/[id] — 보관된 2027 신년 리포트 (주인만)
   ───────────────────────────────────────────────────────────
   플래그 꺼짐 · 남의 리포트 · 없는 id 는 모두 404. 읽기 좋은 한 단 레이아웃, 인쇄용 CSS,
   공유는 제목 + "한눈에" 부분만(출생 정보 없음).
   ============================================================ */

import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ReportMarkdown from '@/components/yearReport/ReportMarkdown'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { loadYearReportView } from './loadYearReportView'
import { GeneratingRefresher, ReportActions, SignInPrompt } from './ReportClientBits'
import styles from './report.module.css'

export const dynamic = 'force-dynamic'

// 개인 리포트 — 검색에 올리지 않는다.
export const metadata: Metadata = {
  title: `Your ${YEAR_REPORT_TARGET_YEAR} report`,
  robots: { index: false, follow: false },
}

export default async function YearReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await loadYearReportView(id)
  if (data.kind === 'off' || data.kind === 'missing') notFound()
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

  const { report, lang } = data
  const year = YEAR_REPORT_TARGET_YEAR
  return (
    <main className={styles.page} data-print-area>
      <div className={styles.wrap}>
        <Link href="/2027" className={styles.back} data-print-hide>
          {L(`← ${year} 미리보기`, `← ${year} preview`)}
        </Link>
        <div className={styles.paper}>
          {report.status === 'completed' && (
            <>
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
                  '리포트를 쓰는 중이에요. 보통 1~2분 걸려요 — 이 페이지가 저절로 새로고침돼요.',
                  'Your report is being written. It usually takes a minute or two — this page refreshes on its own.'
                )}
              </p>
              <GeneratingRefresher />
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
                <Link href="/2027" className={styles.link}>
                  {L('미리보기로 돌아가 다시 시도하기', 'Go back to the preview to try again')}
                </Link>
                {report.chargedCredits > 0 && !report.refunded && (
                  <>
                    {' · '}
                    <Link href="/contact" className={styles.link}>
                      {L('문의하기', 'Contact us')}
                    </Link>
                  </>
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
