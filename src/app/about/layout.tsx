import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

const TEXT = {
  en: {
    // The root layout puts " | DestinyPal" behind it, so the title has the name both ways, once each.
    title: 'About Destiny Pal: Who Runs It and How It Works',
    description:
      'What Destiny Pal is, who runs it, how it finds your good days from your birth date, what is free and what costs credits.',
  },
  ko: {
    title: 'DestinyPal 소개: 누가 만들고, 어떻게 계산하나요',
    description:
      'DestinyPal이 무엇인지, 누가 운영하는지, 생년월일로 좋은 날을 어떻게 찾는지, 무엇이 무료이고 무엇에 크레딧이 드는지 알려 드려요.',
  },
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        ...TEXT.en,
        keywords: [
          'about destinypal',
          'ai fortune telling',
          'saju platform',
          'astrology app',
          'tarot platform',
          'spiritual ai',
          'four pillars ai',
          'destiny platform',
        ],
      },
      ko: {
        ...TEXT.ko,
        keywords: [
          '디스티니팔 소개',
          'AI 사주',
          'AI 점성',
          'AI 타로',
          '사주 플랫폼',
          '운세 앱',
          '자기 이해',
        ],
      },
      canonicalUrl: `${baseUrl}/about`,
      ogImage: '/og-image.png',
    },
    locale
  )
}

export default async function AboutLayout({ children }: { children: ReactNode }) {
  const locale = await getServerLocale()
  const { title, description } = TEXT[locale]
  const url = `${baseUrl}/about`

  return (
    <>
      <JsonLd data={generateJsonLd({ type: 'AboutPage', name: title, description, url })} />
      <JsonLd data={generateJsonLd({ type: 'Organization', locale })} />
      {children}
    </>
  )
}
