import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

// Say that an AI answers, and give the free credits as credits: they are one sum for everything that costs
// credits. The same goes for compatibility/counselor/layout.tsx.
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Ask an AI Counselor About Your Birth Chart',
        description: `Ask about your life in your own words. Our code works out your Korean and Western birth charts, and an AI writes the answer. ${SIGNUP_BONUS_CREDITS} free credits to start.`,
        keywords: ['birth chart question', 'saju counselor', 'ai counselor', 'DestinyPal'],
      },
      ko: {
        title: '내 차트로 물어보기: AI 운명 상담',
        description: `궁금한 것을 편하게 물어보세요. 사주와 출생 차트는 코드가 계산하고, 답은 AI가 써요. 새 계정은 무료 크레딧 ${SIGNUP_BONUS_CREDITS}개를 받아요.`,
        keywords: ['운명 상담', 'AI 상담', '사주 상담', '점성 상담', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/destiny-counselor`,
      ogImage: '/og/destiny-counselor',
    },
    locale
  )
}

export default function DestinyMapCounselorLayout({ children }: { children: ReactNode }) {
  return children
}
