import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

// How many questions a new account can ask before it pays. Both numbers come from the price files.
const FREE_QUESTIONS = Math.floor(SIGNUP_BONUS_CREDITS / CREDIT_COSTS.counselorTurn)

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Ask a Counselor About Your Birth Chart',
        description: `Ask about your life in your own words. Code reads your saju and birth chart, and an AI writes the answer. New accounts get ${FREE_QUESTIONS} free questions.`,
        keywords: ['birth chart question', 'saju counselor', 'ai counselor', 'DestinyPal'],
      },
      ko: {
        title: '내 차트로 물어보기: AI 운명 상담',
        description: `궁금한 것을 편하게 물어보세요. 사주와 출생 차트는 코드가 계산하고, 답은 AI가 써요. 새 계정은 ${FREE_QUESTIONS}번까지 무료로 물어볼 수 있어요.`,
        keywords: ['운명 상담', 'AI 상담', '사주 상담', '점성 상담', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/destiny-counselor`,
      ogImage: '/og-image.png',
    },
    locale
  )
}

export default function DestinyMapCounselorLayout({ children }: { children: ReactNode }) {
  return children
}
