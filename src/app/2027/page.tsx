/* ============================================================
   /2027 — "Your 2027 Calendar" 무료 미리보기 + 구매 카드
   ───────────────────────────────────────────────────────────
   판매 플래그 YEAR_REPORT_2027 는 기본 켜짐 — off · 0 · false 로 끄면 404.
   엔진만 보여 준다 — 모델 호출 없음, 과금 없음(시안 preview-A): 사주와 내 별이 만나는 횟수와 해
   막대, 나의 그림, 사주의 새해(보는 사람 시간), 첫 구간 전체(결정론 템플릿 글), 잠긴 한 장 달력,
   실제 개수로 쓴 구매 목록. 구매는 기존 UnlockYearReport(서버 돈 흐름 그대로).
   ============================================================ */

import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import BirthGate from '@/components/birth/BirthGate'
import YearPreview from '@/components/yearReport/YearPreview'
import { Topbar } from '@/components/yearReport/ui'
import styles from '@/components/yearReport/yearCalendar.module.css'
import BirthRequiredFallback from '../calendar/birth-required'
import { hasBirthQuery } from '../calendar/birthPageMeta'
import {
  isYearReportEnabled,
  YEAR_REPORT_PRICE_CREDITS,
  YEAR_REPORT_TARGET_YEAR,
} from '@/lib/destiny/yearReport/config'
import { loadYearTeaser } from './loadYearTeaser'
import ViewerTzBridge from './ViewerTzBridge'
import UnlockYearReport from './UnlockYearReport'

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
        title: 'Your 2027 Calendar',
        description:
          'Your 2027 as a real calendar: the weeks when Korean saju and your birth chart land on the same part of your life, in plain words. See your first stretch free.',
        keywords: ['2027 horoscope', 'Fire Goat 2027', 'saju 2027', 'Ipchun', 'DestinyPal'],
      },
      ko: {
        title: '나의 2027 달력',
        description:
          '사주와 내 출생 차트가 같은 삶의 쪽에 닿는 몇 주를 진짜 달력으로. 첫 구간은 무료로 봐요.',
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
          '생년월일을 넣으면 나의 2027 달력을 무료로 미리 보여 드려요',
          'Enter your birth info to see a free preview of your 2027 calendar'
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
      <div className={styles.root}>
        <div className={styles.app}>
          <Topbar lang={data.lang} year={YEAR_REPORT_TARGET_YEAR} />
          <main>
            <p className={styles.status}>
              {L(
                '지금은 2027 미리보기를 계산하지 못했어요. 잠시 뒤 다시 열어 주세요.',
                'We couldn’t compute your 2027 preview just now. Please try again in a moment.'
              )}
            </p>
          </main>
        </div>
      </div>
    )
  }

  const { preview, lang } = data
  const c = preview.counts
  const year = preview.year
  const inside = [
    ...(c.more > 0
      ? [
          L(
            `구간 ${c.more}개 더 — 구간마다 사주 쪽과 내 별 쪽의 이유`,
            `${c.more} more ${c.more === 1 ? 'stretch' : 'stretches'}, each with the reason from saju and from your stars`
          ),
        ]
      : []),
    ...(c.calls > 0
      ? [
          L(
            `내가 정하는 구간 ${c.calls}개 — 한 읽기만 바쁜 때`,
            `${c.calls} your-call ${c.calls === 1 ? 'stretch' : 'stretches'}, where only one reading is busy`
          ),
        ]
      : []),
    L(
      `표시한 날 ${c.days}개 — 달마다, 날마다 쉬운 한 문장`,
      `${c.days} marked days, month by month, each in one plain sentence`
    ),
    L(
      '모든 날짜를 달력에 넣기(Apple, Outlook, Google)',
      'Add-to-calendar for every date (Apple, Outlook, Google)'
    ),
    L('생년월일이 없는 공유 카드', 'A card to share, with no birth date on it'),
  ]

  const pay = data.owned.reportId ? (
    <section className={styles.pay} aria-labelledby="yr-pay">
      <h2 id="yr-pay">
        {L(
          `이 출생 정보로 산 ${year} 달력이 이미 계정에 있어요`,
          `You already have your ${year} calendar for this birth profile`
        )}
      </h2>
      <Link href={`/year-report/${data.owned.reportId}`} className={styles.payBtn}>
        {L(`내 ${year} 달력 열기`, `Open your ${year} calendar`)}
      </Link>
    </section>
  ) : (
    <UnlockYearReport
      lang={lang}
      price={YEAR_REPORT_PRICE_CREDITS}
      year={year}
      inside={inside}
      birth={data.birth}
      viewerTz={data.viewerTz}
    />
  )
  const ownedNote =
    !data.owned.reportId && data.owned.hasAny ? (
      <p className={styles.fine} style={{ marginTop: 40 }}>
        <Link href="/year-report">
          {L(`계정에 보관된 ${year} 달력 보기`, `See the ${year} calendars saved to your account`)}
        </Link>
      </p>
    ) : null

  return (
    <YearPreview
      view={preview}
      tz={data.tz}
      serverToday={data.serverToday}
      pay={pay}
      ownedNote={ownedNote}
    />
  )
}
