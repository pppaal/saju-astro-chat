/* ============================================================
   /year-report — 내가 산 2027 신년 리포트 목록 (주인만)
   ───────────────────────────────────────────────────────────
   "계정에 보관돼 다시 읽거나 인쇄" 약속을 지키는 입구. 판매 플래그와 무관 — 판매가 끝나도 산
   사람은 여기서 리포트로 간다. 산 적 없고 판매도 닫혔으면 404.
   ============================================================ */

import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { detectServerLocale } from '@/i18n/server'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { loadYearReportList } from './loadYearReportList'
import { SignInPrompt } from './[id]/ReportClientBits'
import styles from './[id]/report.module.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const lang = await detectServerLocale()
  const year = YEAR_REPORT_TARGET_YEAR
  return {
    title: lang === 'ko' ? `내 ${year} 리포트` : `Your ${year} reports`,
    robots: { index: false, follow: false },
  }
}

const MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function purchasedLabel(iso: string, lang: 'ko' | 'en'): string {
  const d = new Date(iso)
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  const day = d.getUTCDate()
  return lang === 'ko' ? `${y}년 ${m + 1}월 ${day}일` : `${MONTHS_EN[m]} ${day}, ${y}`
}

export default async function YearReportListPage() {
  const data = await loadYearReportList()
  if (data.kind === 'missing') notFound()
  const year = YEAR_REPORT_TARGET_YEAR
  const L = (ko: string, en: string) => (data.lang === 'ko' ? ko : en)

  if (data.kind === 'login') {
    return (
      <main className={`${styles.page} ${styles.underSiteHeader}`}>
        <div className={styles.wrap}>
          <div className={styles.paper}>
            <p className={styles.status}>
              {L(
                `내 ${year} 리포트는 산 계정으로 로그인하면 보여요.`,
                `Sign in to the account that bought it to see your ${year} report.`
              )}
            </p>
            <SignInPrompt lang={data.lang} back="/year-report" />
          </div>
        </div>
      </main>
    )
  }

  const { items, lang, salesOpen } = data
  const statusText = (s: (typeof items)[number]) =>
    s.status === 'completed'
      ? L('완성', 'Ready')
      : s.status === 'failed'
        ? s.refunded
          ? L('끝내지 못함 · 크레딧 돌려드림', 'Not finished · credits returned')
          : L('끝내지 못함', 'Not finished')
        : L('쓰는 중', 'Being written')
  return (
    <main className={`${styles.page} ${styles.underSiteHeader}`}>
      <div className={styles.wrap}>
        <div className={styles.paper}>
          <h1 className={styles.status}>{L(`내 ${year} 리포트`, `Your ${year} reports`)}</h1>
          {items.length === 0 ? (
            <p className={styles.small}>
              {L('아직 산 리포트가 없어요. ', 'You don’t have a report yet. ')}
              {salesOpen && (
                <Link href="/2027" className={styles.link}>
                  {L(`${year} 미리보기 보기`, `See your free ${year} preview`)}
                </Link>
              )}
            </p>
          ) : (
            <ul className={styles.reportList}>
              {items.map((it) => (
                <li key={it.id} className={styles.reportItem}>
                  <Link href={`/year-report/${it.id}`} className={styles.link}>
                    {L(`${year} 신년 리포트`, `${year} Fire Goat Year report`)}
                  </Link>
                  <span className={styles.small}>
                    {' · '}
                    {L('구매', 'bought')} {purchasedLabel(it.createdAt, lang)} · {statusText(it)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  )
}
