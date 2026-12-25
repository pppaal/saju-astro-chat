import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

// "Counselor" alone sounds like a trained person. Say that an AI answers, in the title and in the text.
// The free credits are one sum for everything that costs credits, so don't turn them into questions here.
//
// The ending " | DestinyPal" is written out, as in compatibility/free/layout.tsx.
export async function generateMetadata(): Promise<Metadata> {
  return generateLocalizedMetadata(
    {
      en: {
        title: 'AI Compatibility Counselor for Two People | DestinyPal',
        description: `Ask about two people in your own words. An AI answers from both birth charts, by Korean saju and Western astrology. New accounts get ${SIGNUP_BONUS_CREDITS} free credits.`,
        keywords: [
          'ai compatibility counselor',
          'saju compatibility',
          'two birth charts',
          'DestinyPal',
        ],
      },
      ko: {
        title: 'AI 궁합 상담: 두 사람에 대해 물어보기 | DestinyPal',
        description: `두 사람에 대해 궁금한 것을 편하게 물어보세요. 한국 사주와 서양 점성술로 본 두 사람의 차트로 AI가 답해요. 새 계정은 무료 크레딧 ${SIGNUP_BONUS_CREDITS}개를 받아요.`,
        keywords: ['AI 궁합 상담', '사주 궁합', '커플 궁합', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/compatibility/counselor`,
      ogImage: '/og/compatibility-counselor',
    },
    await getServerLocale()
  )
}

export default function CoupleCounselorLayout({ children }: { children: ReactNode }) {
  return children
}
