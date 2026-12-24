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
import YearPreview from '@/components/yearReport/YearPreview'
import styles from '@/components/yearReport/yearCalendar.module.css'
import { ButtonLink } from '@/components/site/Button'
import { SitePage } from '@/components/site/SitePage'
import BirthRequiredFallback from '../calendar/birth-required'
import { hasBirthQuery } from '../calendar/birthPageMeta'
import {
  isYearReportEnabled,
  YEAR_REPORT_PRICE_CREDITS,
  YEAR_REPORT_TARGET_YEAR,
} from '@/lib/destiny/yearReport/config'
import { ipchunUtcOf } from '@/lib/destiny/yearReport/newYearInstant'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import { inLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { QUESTION } from '@/lib/destiny/twoReports/question'
import { resolveFortuneZone } from '@/lib/fortune/viewerZone'
import { pageDayZoneInput } from '../calendar/dayBasisRequest'
import { loadYearTeaser } from './loadYearTeaser'
import { yearInsideList } from './yearLandingCopy'
import { yearReportMeta } from './yearReportCopy'
import FreeYear from './FreeYear'
import ViewerTzBridge from './ViewerTzBridge'
import UnlockYearReport from './UnlockYearReport'
import YearLanding from './YearLanding'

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
          'Your 2027 as a real calendar: the weeks when Korean saju and your birth chart land on the same part of your life, in plain words. See your first key weeks free.',
        keywords: ['2027 horoscope', 'Fire Goat 2027', 'saju 2027', 'Ipchun', 'DestinyPal'],
      },
      ko: {
        title: '나의 2027 달력',
        description:
          '사주와 내 출생 차트가 같은 삶의 쪽에 닿는 몇 주를 진짜 달력으로. 첫 중요한 몇 주는 무료로 봐요.',
        keywords: ['2027 운세', '정미년', '2027 사주', '입춘', 'DestinyPal'],
      },
      ...(twoReportsEnabled() ? yearReportMeta(YEAR_REPORT_TARGET_YEAR) : {}),
      canonicalUrl: `${baseUrl}/2027`,
      // 링크 미리보기 — 입춘 순간을 이름 붙은 존으로(opengraph-image.tsx, 출생 정보 없음). 파일 OG 는 이 단계
      // 메타가 images 를 주면 안 붙으므로 경로를 직접 넘긴다.
      ogImage: `/${YEAR_REPORT_TARGET_YEAR}/opengraph-image`,
    },
    await getServerLocale()
  )
  // 출생 쿼리가 붙은 URL 은 개인 결과 — 색인하지 않는다.
  return hasBirthQuery(sp) ? { ...meta, robots: { index: false, follow: true } } : meta
}

/**
 * 첫 화면의 입춘 한 줄(성장 계획 #6) — 엔진의 입춘 순간(출생 정보 없음)과 서버가 짐작한 보는 사람 존
 * (dp_tz 쿠키 → IP 존 → 기본 존). 브라우저가 마운트 뒤 기기 존으로 바꾼다(YearLanding).
 */
async function landingNewYear(
  lang: 'ko' | 'en'
): Promise<{ utc: string; serverZone: string } | null> {
  const utc = ipchunUtcOf(YEAR_REPORT_TARGET_YEAR)
  if (!utc) return null
  const z = await pageDayZoneInput()
  return { utc, serverZone: resolveFortuneZone(z, lang).timeZone }
}

export default async function YearTeaserPage({ searchParams }: { searchParams: Promise<SP> }) {
  const data = await loadYearTeaser(await searchParams)
  if (data.kind === 'off') notFound()
  // The new yearly report (TWO_REPORTS). Off: this page is the one of before, word for word.
  const twoReports = twoReportsEnabled()
  const L = (ko: string, en: string) => (data.lang === 'ko' ? ko : en)

  // 출생 입력이 없으면 생년 모달만 띄우던 게이트 대신, 무엇을 받는지 · 무료 미리보기 · 가격(표시만)을
  // 먼저 보여 주고 버튼으로 폼을 연다. 닫으면 이 화면에 남는다(FX-07).
  if (data.kind === 'gate') {
    return (
      <SitePage locale={data.lang} action={null}>
        <YearLanding
          lang={data.lang}
          year={YEAR_REPORT_TARGET_YEAR}
          price={YEAR_REPORT_PRICE_CREDITS}
          signedIn={data.signedIn}
          newYear={twoReports ? null : await landingNewYear(data.lang)}
          report={twoReports}
        />
      </SitePage>
    )
  }
  if (data.kind === 'need-tz') {
    return (
      <SitePage locale={data.lang} action={null}>
        <div className={styles.opening}>
          <Suspense fallback={null}>
            <ViewerTzBridge lang={data.lang} />
          </Suspense>
        </div>
      </SitePage>
    )
  }
  if (data.kind === 'rate-limited') {
    return <BirthRequiredFallback reason="rate-limited" locale={data.lang} />
  }
  // 계산 실패 — 같은 안내에 '다시 시도'와 '생년 정보 고치기'를 단다(예전엔 문장 하나뿐).
  if (data.kind === 'error') {
    return (
      <SitePage locale={data.lang} action={null}>
        <YearLanding
          lang={data.lang}
          year={YEAR_REPORT_TARGET_YEAR}
          price={YEAR_REPORT_PRICE_CREDITS}
          signedIn={data.signedIn}
          mode="error"
          report={twoReports}
        />
      </SitePage>
    )
  }

  if (data.kind === 'free') {
    const { kind: _kind, lang: locale, ...rest } = data
    return (
      <SitePage locale={locale} action={null}>
        <FreeYear
          // Another birthday starts anew: no answer and no open window is carried over.
          key={JSON.stringify(data.birth)}
          {...rest}
          lang={locale}
          year={YEAR_REPORT_TARGET_YEAR}
          price={YEAR_REPORT_PRICE_CREDITS}
          question={inLanguage(QUESTION, locale)}
        />
      </SitePage>
    )
  }

  const { preview, lang } = data
  const c = preview.counts
  const year = preview.year
  const inside = yearInsideList(lang, c)

  const pay = data.owned.reportId ? (
    <section className={styles.pay} aria-labelledby="yr-pay">
      <h2 id="yr-pay">
        {L(
          `이 출생 정보로 산 ${year} 달력이 이미 계정에 있어요`,
          `You already have your ${year} calendar for this birth profile`
        )}
      </h2>
      <div className={styles.payOpen}>
        <ButtonLink wide href={`/year-report/${data.owned.reportId}`}>
          {L(`내 ${year} 달력 열기`, `Open your ${year} calendar`)}
        </ButtonLink>
      </div>
    </section>
  ) : (
    <UnlockYearReport
      lang={lang}
      price={YEAR_REPORT_PRICE_CREDITS}
      year={year}
      inside={inside}
      birth={data.birth}
      place={data.place}
      viewerTz={data.viewerTz}
    />
  )
  const ownedNote =
    !data.owned.reportId && data.owned.hasAny ? (
      <p className={styles.fineGap}>
        <Link href="/year-report">
          {L(`계정에 보관된 ${year} 달력 보기`, `See the ${year} calendars saved to your account`)}
        </Link>
      </p>
    ) : null

  return (
    <SitePage locale={lang} action={null}>
      <YearPreview
        view={preview}
        tz={data.tz}
        serverToday={data.serverToday}
        pay={pay}
        ownedNote={ownedNote}
      />
    </SitePage>
  )
}
