import { Metadata } from 'next'
import { getServerLocale } from '@/components/seo/SEO'
import { Accordion } from '@/components/site/Accordion'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { ReadList } from '@/components/site/ReadList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { blogPosts } from '@/data/blog-posts'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { groupPosts, postArt, shortName, type PostGroup } from './posts'
import { BLOG_WORDS } from './words'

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

export default async function BlogPage() {
  const locale = await getServerLocale()
  const w = BLOG_WORDS[locale]
  const { guides, cards, pillars } = groupPosts(blogPosts)
  const folds = (groups: PostGroup[]) => (
    <Accordion
      items={groups.map(({ id, posts }) => ({
        title: `${w.groups[id]} (${posts.length})`,
        body: (
          <NameList
            items={posts.map((post) => ({
              href: `/blog/${post.slug}`,
              ...shortName(post, locale),
            }))}
          />
        ),
      }))}
    />
  )

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art="book"
      intro={
        <p>
          {w.jump.before}
          <TextLink href="#tarot-cards">{w.jump.cards}</TextLink>
          {w.jump.between}
          <TextLink href="#day-pillars">{w.jump.pillars}</TextLink>
          {w.jump.after}
        </p>
      }
    >
      <ReadList
        as="h2"
        items={guides.map((post) => ({
          href: `/blog/${post.slug}`,
          title: locale === 'ko' ? post.titleKo : post.title,
          facts: `${locale === 'ko' ? post.categoryKo : post.category} · ${w.minutes(post.readTime)}`,
          text: locale === 'ko' ? post.excerptKo : post.excerpt,
          art: postArt(post),
        }))}
      />
      <Section title={w.cards.title} lead={w.cards.lead} id="tarot-cards">
        {folds(cards)}
      </Section>
      <Section title={w.pillars.title} lead={w.pillars.lead} id="day-pillars">
        {folds(pillars)}
      </Section>
      <NextStep topic="calendar" locale={locale} wide />
    </SitePage>
  )
}
