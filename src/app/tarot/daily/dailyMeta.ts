import type { Metadata } from 'next'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

/**
 * Title and address of the daily card. Without them the page told Google that it was a copy of /tarot.
 * The tarot layout above sets a title of its own, so the ending " | DestinyPal" is written out here.
 */
export async function generateMetadata(): Promise<Metadata> {
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Free Tarot Card of the Day | DestinyPal',
        description:
          'One tarot card for today, with a short message. Free, no sign-in. A new draw every day.',
        keywords: ['tarot card of the day', 'free daily tarot', 'one card tarot', 'DestinyPal'],
      },
      ko: {
        title: '무료 오늘의 타로 카드 | DestinyPal',
        description:
          '오늘의 타로 카드 한 장과 짧은 메시지. 무료이고 로그인은 필요 없어요. 매일 새로 뽑아요.',
        keywords: ['오늘의 타로', '무료 타로', '타로 한 장', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/tarot/daily`,
      ogImage: '/og/tarot-daily',
    },
    await getServerLocale()
  )
}
