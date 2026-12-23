// 띠궁합 상세 — 두 띠 1쌍. "쥐띠 소띠 궁합" 류 검색을 받는 프로그램매틱 SEO 페이지.
//
// 본문은 결정론 엔진(zodiacCompat.ts)이 두 띠의 고전 지지 관계(삼합·육합·충 등)로
// 계산 — 상시(evergreen) 콘텐츠. 하단에서 개인화 제품(무료 궁합)으로 흘려보낸다.
// URL 대칭(A×B=B×A): 역순 슬러그는 정규 슬러그로 308 리다이렉트한다 — 같은 커플이
// URL 순서에 따라 다른 점수·등급을 보지 않게(재감사 CS-4). 메타데이터도 정규 순서로 만든다.

import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { animalArt } from '@/components/site/animalArt'
import { Article, Facts, Verdict } from '@/components/site/Article'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { Prose } from '@/components/site/Prose'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { YearLinks } from '@/components/zodiacYear/YearLinks'
import {
  canonicalPair,
  canonicalPairSlug,
  computeZodiacCompat,
  parsePairSlug,
} from '@/lib/compatibility/zodiacCompat'
import { dotsFor, matchesOf } from '../matches'
import { ZODIAC_WORDS } from '../words'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

type Props = {
  params: Promise<{ pair: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pair } = await params
  const parsed = parsePairSlug(pair)
  if (!parsed) {
    return { title: 'Not Found', robots: { index: false, follow: false } }
  }
  const { a, b } = canonicalPair(parsed.a, parsed.b)
  const locale = await getServerLocale()
  const c = computeZodiacCompat(a, b)
  // 역순 슬러그는 정규 슬러그로 canonical — 중복 색인 방지.
  const canonical = `${baseUrl}/compatibility/zodiac/${canonicalPairSlug(a, b)}`
  return generateLocalizedMetadata(
    {
      en: {
        title: `${a.en} & ${b.en} Compatibility — ${c.gradeLabel.en} (${c.score}/100)`,
        description: `${a.en} and ${b.en} zodiac compatibility: ${c.relationName.en}, ${c.score}/100. ${c.body.en.slice(0, 100)}`,
        keywords: [
          `${a.en.toLowerCase()} ${b.en.toLowerCase()} compatibility`,
          `${a.en.toLowerCase()} and ${b.en.toLowerCase()}`,
          'chinese zodiac compatibility',
          'korean zodiac love match',
        ],
      },
      ko: {
        title: `${a.ko} ${b.ko} 궁합 — ${c.gradeLabel.ko} (${c.score}점)`,
        description: `${a.ko}와 ${b.ko} 궁합: ${c.relationName.ko}, ${c.score}점. ${c.body.ko.slice(0, 80)}`,
        keywords: [
          `${a.ko} ${b.ko} 궁합`,
          `${b.ko} ${a.ko} 궁합`,
          '띠 궁합',
          '띠별 궁합',
          '십이지 궁합',
        ],
      },
      canonicalUrl: canonical,
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

export default async function ZodiacCompatPage({ params }: Props) {
  const { pair } = await params
  const parsed = parsePairSlug(pair)
  if (!parsed) notFound()
  const canonicalSlug = canonicalPairSlug(parsed.a, parsed.b)
  const locale = await getServerLocale()
  const isKo = locale === 'ko'
  // 한국어 요청(/ko/… 또는 KO 로케일)은 한국어 정규 URL 로 — 베어 경로로 보내면 쿠키 없는
  // 크롤러가 /ko 역순 슬러그에서 영어 페이지를 받는다(리뷰 UI-3).
  if (pair !== canonicalSlug) {
    permanentRedirect(`${isKo ? '/ko' : ''}/compatibility/zodiac/${canonicalSlug}`)
  }
  const { a, b } = canonicalPair(parsed.a, parsed.b)
  const c = computeZodiacCompat(a, b)
  const { all, next, free, pair: w } = ZODIAC_WORDS[locale]
  const title = w.title(a[locale], b[locale])

  const pageJsonLd = generateJsonLd({
    type: 'WebPage',
    name: title,
    description: c.body[locale],
    url: `${baseUrl}/compatibility/zodiac/${canonicalSlug}`,
  })
  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: all, url: '/compatibility/zodiac' },
      {
        name: isKo ? `${a.ko} ${b.ko}` : `${a.en} & ${b.en}`,
        url: `/compatibility/zodiac/${canonicalSlug}`,
      },
    ],
  })

  return (
    <SitePage
      locale={locale}
      title={title}
      art={[animalArt(a.slug)!, animalArt(b.slug)!]}
      intro={
        <Facts
          items={[
            <TextLink key="all" href="/compatibility/zodiac">
              {all}
            </TextLink>,
            c.relationName[locale],
          ]}
        />
      }
    >
      <JsonLd data={pageJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <Article
        next={
          <NextStep
            topic="match"
            locale={locale}
            text={next}
            also={{ href: '/free', label: free }}
          />
        }
        more={
          <Section title={w.others(a[locale])}>
            <NameList
              items={matchesOf(a, locale).filter(({ href }) => !href.endsWith(`/${canonicalSlug}`))}
            />
          </Section>
        }
      >
        <Prose>
          <Verdict value={dotsFor(c.score)}>
            {c.gradeLabel[locale]}, {c.score}/100
          </Verdict>
          <h2>{c.headline[locale]}</h2>
          <p>{c.body[locale]}</p>
          <p>
            <strong>{w.strengths}: </strong>
            {c.goodSide[locale]}
          </p>
          <p>
            <strong>{w.watch}: </strong>
            {c.watchSide[locale]}
          </p>
        </Prose>
        <YearLinks of={[a.slug, b.slug]} locale={locale} />
      </Article>
    </SitePage>
  )
}
