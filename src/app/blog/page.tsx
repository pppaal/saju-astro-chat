import { Metadata } from 'next'
import BlogClient from './BlogClient'
import { KO_ENABLED } from '@/i18n/localeSwitch'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export const metadata: Metadata = {
  title: 'Blog - Insights on Astrology, Saju, Tarot & More',
  description:
    'Explore articles on Eastern and Western divination systems including Saju, Astrology, Tarot, I Ching, and Dream interpretation.',
  keywords: [
    'astrology blog',
    'saju articles',
    'tarot guide',
    'fortune telling',
    'divination',
    'i ching',
    'dream interpretation',
    'destiny',
    'horoscope',
  ],
  openGraph: {
    title: 'DestinyPal Blog - Insights & Guides',
    description: 'Explore the wisdom of Eastern and Western divination systems',
    type: 'website',
    // 제목·설명이 영어라 en_US. ko_KR 대체 로케일은 KO_ENABLED 일 때만(i18n/localeSwitch).
    locale: 'en_US',
    ...(KO_ENABLED ? { alternateLocale: ['ko_KR'] } : {}),
    url: `${baseUrl}/blog`,
    siteName: 'DestinyPal',
    images: [
      {
        url: `${baseUrl}/og-image.png`,
        width: 1200,
        height: 630,
        alt: 'DestinyPal Blog - Insights & Guides',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DestinyPal Blog',
    description: 'Explore the wisdom of Eastern and Western divination systems',
    images: [`${baseUrl}/og-image.png`],
  },
  alternates: {
    canonical: `${baseUrl}/blog`,
    // hreflang 은 /ko 경로 프리픽스 규약(proxy.ts·SEO.tsx) — 영어 전용 중엔 en + x-default 만.
    languages: {
      'en-US': `${baseUrl}/blog`,
      ...(KO_ENABLED ? { 'ko-KR': `${baseUrl}/ko/blog` } : {}),
      'x-default': `${baseUrl}/blog`,
    },
  },
}

export default function BlogPage() {
  return <BlogClient />
}
