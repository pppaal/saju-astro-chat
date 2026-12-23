// 띠 궁합 인덱스 — "띠 궁합" / "띠별 궁합" 헤드 검색어를 받는 허브. 띠마다 접힌 목록이 하나씩 있고,
// 그 안의 링크가 78개 상세 페이지(정규 조합)를 전부 가리켜 크롤러가 한 번에 발견하게 한다.

import type { Metadata } from 'next'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { Accordion } from '@/components/site/Accordion'
import { animalArt } from '@/components/site/animalArt'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { YearLinks } from '@/components/zodiacYear/YearLinks'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { matchesOf } from './matches'
import { ZODIAC_WORDS } from './words'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Chinese Zodiac Compatibility — All 12 Signs Love Match',
        description:
          'Free Korean zodiac (tti) compatibility for every pair of the 12 signs. Tap two animals to see their match score and reading, computed from classical branch relations.',
        keywords: [
          'chinese zodiac compatibility',
          'korean zodiac compatibility',
          'zodiac love match',
          'tti compatibility',
        ],
      },
      ko: {
        title: '띠 궁합 — 십이지 12띠 궁합 전부 무료',
        description:
          '12띠 모든 조합의 띠 궁합을 무료로. 두 띠를 고르면 고전 지지 관계(삼합·육합·충)로 계산한 궁합 점수와 풀이가 나옵니다.',
        keywords: ['띠 궁합', '띠별 궁합', '십이지 궁합', '띠 궁합표', '무료 궁합'],
      },
      canonicalUrl: `${baseUrl}/compatibility/zodiac`,
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

export default async function ZodiacCompatIndexPage() {
  const locale = await getServerLocale()
  const { index: w, next, free } = ZODIAC_WORDS[locale]
  const [before, find, after] = w.notSure

  const pageJsonLd = generateJsonLd({
    type: 'WebPage',
    name: w.title,
    description: w.about,
    url: `${baseUrl}/compatibility/zodiac`,
  })

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art={['rat', 'ox']}
      intro={
        <p>
          {before}
          <TextLink href="/fortune#find">{find}</TextLink>
          {after}
        </p>
      }
    >
      <JsonLd data={pageJsonLd} />
      <Section title={w.pick} lead={w.order}>
        <Accordion
          items={ZODIAC_ANIMALS.map((animal) => ({
            id: animal.slug,
            title: w.fold(animal[locale]),
            art: animalArt(animal.slug),
            body: <NameList items={matchesOf(animal, locale)} />,
          }))}
        />
        <YearLinks locale={locale} />
      </Section>
      <NextStep
        topic="match"
        locale={locale}
        text={next}
        also={{ href: '/free', label: free }}
        wide
      />
    </SitePage>
  )
}
