import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

// How many questions a new account can ask before it pays. Both numbers come from the price files.
const FREE_QUESTIONS = Math.floor(SIGNUP_BONUS_CREDITS / CREDIT_COSTS.compatibilityTurn)

// The ending " | DestinyPal" is written out, as in compatibility/free/layout.tsx.
export async function generateMetadata(): Promise<Metadata> {
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Ask a Counselor About Two People | DestinyPal',
        description: `Ask about two people in your own words. The answer uses both birth charts, by Korean saju and Western astrology. New accounts get ${FREE_QUESTIONS} free questions.`,
        keywords: [
          'compatibility question',
          'saju compatibility',
          'two birth charts',
          'DestinyPal',
        ],
      },
      ko: {
        title: '두 사람에 대해 물어보기 | DestinyPal',
        description: `두 사람에 대해 궁금한 것을 편하게 물어보세요. 한국 사주와 서양 점성술로 두 사람의 차트를 함께 보고 답해요. 새 계정은 ${FREE_QUESTIONS}번까지 무료로 물어볼 수 있어요.`,
        keywords: ['궁합 상담', '사주 궁합', '커플 궁합', 'DestinyPal'],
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
