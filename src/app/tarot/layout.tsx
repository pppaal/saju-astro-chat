import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        title: 'AI Tarot Reading: Ask a Question, Draw Cards | DestinyPal',
        description:
          'Ask about love, career, or life, pick your own cards from a full 78-card deck, and get an online tarot reading that answers your question. Powered by AI.',
        keywords: [
          'ai tarot reading',
          'free tarot reading',
          'online tarot',
          'tarot cards',
          'tarot spread',
          'love tarot',
          'career tarot',
          'daily tarot',
        ],
      },
      ko: {
        title: 'AI 타로: 질문하고 카드를 뽑아 보세요 | DestinyPal',
        description:
          '연애, 커리어, 인생 고민을 묻고 78장 타로 카드에서 직접 골라 보세요. 내 질문에 답하는 AI 타로 리딩을 지금 바로 온라인에서 받아보세요.',
        keywords: [
          'AI 타로',
          '무료 타로',
          '온라인 타로',
          '타로 카드',
          '타로 스프레드',
          '연애 타로',
          '커리어 타로',
          '타로점',
        ],
      },
      canonicalUrl: `${baseUrl}/tarot`,
      ogImage: '/og/tarot',
    },
    locale
  )
}

export default function TarotLayout({ children }: { children: ReactNode }) {
  return children
}
