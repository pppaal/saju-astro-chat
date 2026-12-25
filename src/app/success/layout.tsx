import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return {
    ...generateLocalizedMetadata(
      {
        en: {
          // The page finds out only after it opened whether there was a payment.
          title: 'Your payment',
          description: 'Where your DestinyPal payment stands.',
        },
        ko: {
          title: '결제',
          description: 'DestinyPal 결제가 어디까지 됐는지 보여 드려요.',
        },
        canonicalUrl: `${baseUrl}/success`,
      },
      locale
    ),
    // 결제 완료 페이지는 검색 인덱스 제외 — 개인 결제 후 화면.
    robots: {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
      },
    },
  }
}

export default function SuccessLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
