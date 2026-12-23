import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

// The page runs in the browser, so it can't carry a title itself. The layout above sets a title of
// its own, and then Next no longer adds " | DestinyPal". That is why the ending is written out.
export async function generateMetadata(): Promise<Metadata> {
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Korean Destiny Compatibility by Birthday, Free | DestinyPal',
        description:
          'A free Korean compatibility test for two birth dates: where you get along, where you clash and why, by saju and Western astrology. No sign-in.',
        keywords: ['korean compatibility test', 'compatibility by birthday', 'saju', 'DestinyPal'],
      },
      ko: {
        title: '생일로 보는 무료 궁합 | DestinyPal',
        description:
          '두 사람의 생년월일로 어디가 잘 맞고 어디서 부딪히는지, 그 이유까지. 한국 사주와 서양 점성술로 봐요. 무료이고 로그인은 필요 없어요.',
        keywords: ['무료 궁합', '생일 궁합', '사주 궁합', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/compatibility/free`,
      ogImage: '/og/compatibility-free',
    },
    await getServerLocale()
  )
}

export default function FreeMatchLayout({ children }: { children: ReactNode }) {
  return children
}
