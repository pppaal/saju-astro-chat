import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { fortuneToday } from '@/app/fortune/fortuneToday'
import { MainScreen } from '@/components/home/MainScreen'
import { homeVisitor } from '@/components/home/visitor'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { SitePage } from '@/components/site/SitePage'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { HOME_DESCRIPTION, HOME_TITLE } from '@/lib/seo/siteText'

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
      ogImage: '/og/home',
    },
    locale
  )
}

export default async function MainPage() {
  const [{ locale, ymd }, visitor, head] = await Promise.all([
    fortuneToday(),
    homeVisitor(),
    headers(),
  ])
  const two = (n: number) => String(n).padStart(2, '0')

  return (
    <SitePage locale={locale} action={null} width="full">
      <MainScreen
        locale={locale}
        visitor={visitor}
        day={`${ymd.y}-${two(ymd.m)}-${two(ymd.d)}`}
        yearOpen={isYearReportEnabled()}
        nonce={head.get('x-nonce') ?? undefined}
      />
      <SpeedInsights />
    </SitePage>
  )
}
