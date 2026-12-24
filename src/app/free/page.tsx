// src/app/free/page.tsx
//
// 무료 퍼널 허브 — 인스타/쓰레드/유튜브 바이오에 링크하는 단일 랜딩.
// 포지셔닝: "사주와 별자리를 따로가 아니라 겹쳐서" 본다는 교차검증 엔진이 핵심 차별점.
//
// 서버 컴포넌트 — OG/트위터 카드 + SSR 로 소셜 크롤러가 미리보기를 잡고, 검색엔진에도
// 색인된다(개인 결과가 아니라 마케팅 랜딩이라 noindex 아님). 로케일은 미들웨어가 주입하는
// x-locale 헤더로 읽는다(클라 useI18n 과 동일 SSOT).

import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { NextStep } from '@/components/site/NextStep'
import { ReadList } from '@/components/site/ReadList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { StartHere } from '@/components/site/StartHere'
import { enabledLocale } from '@/i18n/localeSwitch'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { recordCounter } from '@/lib/metrics/index'
import { FREE_RESULT_HREF, FREE_TOOLS, FREE_WORDS, YEAR_REPORT_TOOL } from './words'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function resolveLocale(): Promise<'ko' | 'en'> {
  const h = await headers()
  // 로케일 스위치를 거친다 — 영어 전용 중엔 x-locale 이 없어도(비 HTML/RSC 요청) 'en'.
  // KO 를 다시 켜면 예전 폴백('en' 이 아니면 'ko') 그대로.
  return enabledLocale(h.get('x-locale'), 'ko')
}

export async function generateMetadata(): Promise<Metadata> {
  const isKo = (await resolveLocale()) === 'ko'
  // The root layout puts the site name behind the title of a page, but not behind the one for shared links.
  const title = isKo
    ? '사주도 별자리도 너를 같은 사람이라 말해 — 무료 교차검증'
    : 'Saju and the stars describe the same person — free cross-check'
  const sharedTitle = `${title} | DestinyPal`
  const description = isKo
    ? '동양 사주와 서양 별자리를 따로가 아니라 겹쳐서. 두 체계가 같은 결론을 낸 지점만 골라 보여드려요. 생년월일 하나면 30초, 가입 없이 무료.'
    : 'Korean astrology and Western astrology, read together — we surface only where both reach the same conclusion. Just your birth date, 30 seconds, free.'
  return {
    title,
    description,
    alternates: { canonical: '/free' },
    openGraph: {
      type: 'website',
      url: '/free',
      title: sharedTitle,
      description,
      images: [{ url: '/og-card-v2.png', width: 1200, height: 630, alt: 'DestinyPal' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: sharedTitle,
      description,
      images: ['/og-card-v2.png'],
    },
  }
}

export default async function FreeFunnelHub() {
  const locale = await resolveLocale()
  const w = FREE_WORDS[locale]
  // /2027 is a 404 while its sale is switched off.
  const yearOpen = isYearReportEnabled()

  // 퍼널 측정 — 허브 도달(소셜 유입의 1차 지표). /r 페이지 패턴과 동일.
  recordCounter('funnel.free_hub.viewed', 1)

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art="rings"
      action={null}
      intro={
        <StartHere href={FREE_RESULT_HREF} note={w.note}>
          {w.button}
        </StartHere>
      }
    >
      <Section title={w.list} lead={w.listLead}>
        <ReadList
          items={FREE_TOOLS.filter(({ href }) => yearOpen || href !== '/2027').map(
            ({ href, art, [locale]: words }) => ({
              href,
              art,
              ...(href === '/2027' && twoReportsEnabled() ? YEAR_REPORT_TOOL[locale] : words),
            })
          )}
        />
      </Section>
      <NextStep topic="ask" locale={locale} also={{ href: '/', label: w.home }} wide />
    </SitePage>
  )
}
