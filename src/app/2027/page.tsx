/* ============================================================
   /2027 — 2027 丁未(Fire Goat) 무료 미리보기 + 전체 리포트 구매 CTA
   ───────────────────────────────────────────────────────────
   판매 플래그 YEAR_REPORT_2027 는 기본 켜짐 — off · 0 · false 로 끄면 404.
   엔진 사실만 보여 준다 — 모델 호출 없음, 과금 없음. 사주에서 새해는 1월 1일이 아니라 입춘에
   시작한다는 점을, 그 사람의 시간대 날짜로 정직하게 보여 준다(미국에선 2월 3일 저녁).
   ============================================================ */

import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import BirthGate from '@/components/birth/BirthGate'
import BirthRequiredFallback from '../calendar/birth-required'
import { hasBirthQuery } from '../calendar/birthPageMeta'
import {
  isYearReportEnabled,
  YEAR_REPORT_PRICE_CREDITS,
  yearReportLengthLabel,
} from '@/lib/destiny/yearReport/config'
import { loadYearTeaser } from './loadYearTeaser'
import ViewerTzBridge from './ViewerTzBridge'
import UnlockYearReport from './UnlockYearReport'
import styles from './year.module.css'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SP>
}): Promise<Metadata> {
  if (!isYearReportEnabled()) return {}
  const sp = await searchParams
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  const meta = generateLocalizedMetadata(
    {
      en: {
        title: 'Your 2027 Fire Goat Year',
        description:
          'In Saju the new year starts at Ipchun, not January 1. See when your 2027 begins, how the Fire Goat year meets your chart, and three months to watch.',
        keywords: ['2027 horoscope', 'Fire Goat 2027', 'saju 2027', 'Ipchun', 'DestinyPal'],
      },
      ko: {
        title: '나의 2027 불의 양 해',
        description:
          '사주에서 새해는 1월 1일이 아니라 입춘에 시작해요. 나의 2027이 언제 시작하는지, 丁未년이 내 명식과 어떻게 만나는지, 눈여겨볼 세 달을 확인해요.',
        keywords: ['2027 운세', '정미년', '2027 사주', '입춘', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/2027`,
    },
    await getServerLocale()
  )
  // 출생 쿼리가 붙은 URL 은 개인 결과 — 색인하지 않는다.
  return hasBirthQuery(sp) ? { ...meta, robots: { index: false, follow: true } } : meta
}

export default async function YearTeaserPage({ searchParams }: { searchParams: Promise<SP> }) {
  const data = await loadYearTeaser(await searchParams)
  if (data.kind === 'off') notFound()
  const L = (ko: string, en: string) => (data.lang === 'ko' ? ko : en)

  if (data.kind === 'gate') {
    return (
      <BirthGate
        base="/2027"
        locale={data.lang}
        signedIn={data.signedIn}
        title={L(
          '생년월일을 넣으면 나의 2027이 언제 시작하는지 보여 드려요',
          'Enter your birth info to see when your 2027 starts'
        )}
      />
    )
  }
  if (data.kind === 'need-tz') {
    return (
      <Suspense fallback={null}>
        <ViewerTzBridge lang={data.lang} />
      </Suspense>
    )
  }
  if (data.kind === 'rate-limited') {
    return <BirthRequiredFallback reason="rate-limited" locale={data.lang} />
  }
  if (data.kind === 'error') {
    return (
      <main className={styles.page}>
        <div className={styles.wrap}>
          <p className={styles.why}>
            {L(
              '지금은 2027 미리보기를 계산하지 못했어요. 잠시 뒤 다시 열어 주세요.',
              'We couldn’t compute your 2027 preview just now. Please try again in a moment.'
            )}
          </p>
        </div>
      </main>
    )
  }

  const { teaser, lang } = data
  const tzNote = L(`(${teaser.datesTz} 기준)`, `(${teaser.datesTz} time)`)
  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <span className={styles.seal}>
          {teaser.targetYear} · {teaser.pillar.stem}
          {teaser.pillar.branch} · {teaser.pillar.name}
        </span>
        <h1 className={styles.title}>
          {L(
            `나의 ${teaser.targetYear}은 ${teaser.start.dateLabel}에 시작해요`,
            `Your ${teaser.targetYear} starts ${teaser.start.dateLabel}`
          )}
        </h1>
        <p className={styles.when}>
          {L(
            `정확히는 ${teaser.start.dateLabel} ${teaser.start.clockLabel} ${tzNote}.`,
            `${teaser.start.dateLabel} at ${teaser.start.clockLabel} ${tzNote}.`
          )}
        </p>
        <p className={styles.why}>
          {L(
            '사주에서 새해는 1월 1일도, 설날도 아닌 입춘 — 봄이 시작되는 절기 — 에 바뀌어요. 그 순간부터 해의 기둥이 丁未(불의 양)로 넘어가요.',
            'In Saju the year doesn’t turn on January 1 or at Lunar New Year — it turns at Ipchun, the solar term that opens spring. From that moment the year pillar becomes 丁未, the Fire Goat.'
          )}
        </p>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>
            {L('올해의 기운과 나의 일간', 'The year meets your day master')}
          </h2>
          <p className={styles.line}>{teaser.dayMasterLine}</p>
          {teaser.timeUnknown && (
            <p className={styles.small}>
              {L(
                '태어난 시간을 몰라 시주 없이 세 기둥으로 읽었어요.',
                'Your birth time is unknown, so this reads three pillars without the hour pillar.'
              )}
            </p>
          )}
        </section>

        {teaser.months.length > 0 && (
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>{L('눈여겨볼 세 달', 'Three months to watch')}</h2>
            <ul className={styles.months}>
              {teaser.months.map((m) => (
                <li key={m.n} className={styles.month}>
                  <span className={styles.range}>{m.range}</span>
                  <span className={styles.line}>{m.line}</span>
                </li>
              ))}
            </ul>
            <p className={styles.small}>
              {L(
                '사주의 달은 절기에서 절기까지라 달력의 달과 날짜가 달라요.',
                'Saju months run from one solar term to the next, so they don’t line up with calendar months.'
              )}
            </p>
          </section>
        )}

        {data.owned.reportId ? (
          <section className={styles.cta}>
            <p className={styles.line}>
              {L(
                `이 출생 정보로 산 ${teaser.targetYear} 리포트가 이미 계정에 있어요.`,
                `You already have the full ${teaser.targetYear} report for this birth profile.`
              )}
            </p>
            <Link href={`/year-report/${data.owned.reportId}`} className={styles.ctaButton}>
              {L(`내 ${teaser.targetYear} 리포트 열기`, `Open your ${teaser.targetYear} report`)}
            </Link>
          </section>
        ) : (
          <>
            {data.owned.hasAny && (
              <p className={styles.small}>
                <Link href="/year-report" className={styles.ownedLink}>
                  {L(
                    `계정에 보관된 ${teaser.targetYear} 리포트 보기`,
                    `See the ${teaser.targetYear} reports saved to your account`
                  )}
                </Link>
              </p>
            )}
            <UnlockYearReport
              lang={lang}
              price={YEAR_REPORT_PRICE_CREDITS}
              year={teaser.targetYear}
              lengthLabel={yearReportLengthLabel(lang)}
              birth={data.birth}
              viewerTz={data.viewerTz}
            />
          </>
        )}

        <p className={styles.footer}>
          {L(
            '사주와 점성은 되돌아보고 계획하는 데 쓰는 관점이에요 — 일어날 일을 정해 주는 예언이나 전문 조언이 아니에요.',
            'Saju and astrology are a lens for reflection and planning — not a prediction of what will happen, and not professional advice.'
          )}
        </p>
      </div>
    </main>
  )
}
