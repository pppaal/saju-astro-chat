import type { Metadata } from 'next'
import Link from 'next/link'
import MainPageClient from './MainPageClient'
import { getServerI18n } from '@/i18n/server'
import { FounderLine } from '@/components/seo/FounderLine'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { founder } from '@/lib/config/founder'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { ABOUT_LINK, COMPANY_DESCRIPTION, HOME_DESCRIPTION, HOME_TITLE } from '@/lib/seo/siteText'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  const sp = await searchParams
  // 레퍼럴 링크(?ref=코드)는 카톡/와츠앱 등에서 미리보기 문구가 갈리지 않게
  // 영어 초대 OG 로 통일한다 — 공유 text('Join me on DestinyPal!')와 톤 일치.
  // (카톡은 보낸 text 대신 링크 OG 로 카드를 만들기 때문.) 그 외 진입은 기존 locale 기반.
  const isReferral = typeof sp?.ref === 'string' && sp.ref.length > 0
  const locale = isReferral ? 'en' : await getServerLocale()

  const enKeywords = [
    'DestinyPal',
    'Destiny Pal',
    'destiny calendar',
    'saju reading',
    'four pillars of destiny',
    'korean astrology',
    'birth chart reading',
  ]

  const en = isReferral
    ? {
        title: 'Join me on DestinyPal — AI Korean Astrology & Tarot',
        description:
          "I'm on DestinyPal! AI reads your Saju & natal astrology for daily counsel, tarot, and compatibility. Open the link to get your own free AI reading.",
        keywords: enKeywords,
      }
    : { title: HOME_TITLE.en, description: HOME_DESCRIPTION.en, keywords: enKeywords }

  return generateLocalizedMetadata(
    {
      en,
      ko: {
        title: HOME_TITLE.ko,
        description: HOME_DESCRIPTION.ko,
        keywords: ['DestinyPal', '데스티니팔', '운세 달력', '무료 사주', '사주 풀이', '출생 차트'],
      },
      canonicalUrl: baseUrl,
      // 새 DestinyPal 헥사곤 로고 (1200×630, RGB). 카톡/와츠앱이 옛 og:image
      // URL 의 "이미지 없음" 결과를 며칠~몇 주 캐시하는 회귀를 우회하기 위해
      // 파일명을 og-card-v2 로 변경 — 크롤러 입장에서 완전 새 URL = 새 fetch.
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

export default async function MainPage() {
  const { locale, messages } = await getServerI18n()

  return (
    <MainPageClient
      initialLocale={locale}
      initialMessages={messages}
      yearOpen={isYearReportEnabled()}
      aboutLine={
        <>
          {/* The headline above doesn't say what the site is. This sentence does, with the name both ways. */}
          <p>{COMPANY_DESCRIPTION[locale]}</p>
          {founder ? (
            <FounderLine locale={locale} />
          ) : (
            <Link href="/about" prefetch={false}>
              {ABOUT_LINK[locale]}
            </Link>
          )}
        </>
      }
    />
  )
}
