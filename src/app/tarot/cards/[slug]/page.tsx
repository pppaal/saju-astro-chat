// 타로 카드 상세 — 카드 1장의 정·역방향 의미/키워드/조언.
//
// 프로그램매틱 SEO 상세 페이지(78장): "the fool tarot meaning", "타로 바보
// 카드 의미" 류 롱테일을 받는다. 데이터는 덱 SSOT(@/lib/tarot/data)에서
// 그대로 렌더 — 별도 콘텐츠 관리 없음. 하단 prev/next + 인덱스 링크로
// 크롤러가 78장을 모두 순회한다. 무로그인 · 서버 컴포넌트.

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { Facts } from '@/components/site/Article'
import { LinkList } from '@/components/site/LinkList'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { StepSheet } from '@/components/site/StepSheet'
import { TextLink } from '@/components/site/TextLink'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { MovingCard } from '@/components/tarot/cards/MovingCard'
import {
  cardAltName,
  cardDisplayName,
  cardSlug,
  getCardBySlug,
  neighborCards,
  SUIT_LABELS,
} from '@/lib/tarot/cardPages'
import { cardPicture } from '@/lib/tarot/cardPicture'
import { CARD_WORDS } from '../words'
import styles from './card.module.css'
import { meaningParts } from './meaningParts'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

type Props = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const card = getCardBySlug(slug)
  if (!card) {
    return { title: 'Card Not Found', robots: { index: false, follow: false } }
  }
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        title: `${card.name} Tarot Card Meaning — Upright & Reversed`,
        description: `${card.name} tarot card meaning. Upright: ${card.upright.keywords
          .slice(0, 3)
          .join(', ')}. Reversed: ${card.reversed.keywords
          .slice(0, 3)
          .join(', ')}. Full interpretation, love & career insights, and advice.`,
        keywords: [
          `${card.name.toLowerCase()} tarot card`,
          `${card.name.toLowerCase()} meaning`,
          `${card.name.toLowerCase()} reversed`,
          `${card.name.toLowerCase()} upright`,
          `${card.name.toLowerCase()} love meaning`,
          'tarot card meanings',
        ],
      },
      ko: {
        title: `${card.nameKo}(${card.name}) 타로 카드 의미 — 정방향·역방향`,
        description: `타로 ${card.nameKo} 카드 의미. 정방향: ${card.upright.keywordsKo
          .slice(0, 3)
          .join(', ')}. 역방향: ${card.reversed.keywordsKo
          .slice(0, 3)
          .join(', ')}. 연애·직업 해석과 조언까지 한 페이지에.`,
        keywords: [
          `${card.nameKo} 타로`,
          `${card.nameKo} 카드 의미`,
          `타로 ${card.nameKo} 정방향`,
          `타로 ${card.nameKo} 역방향`,
          '타로 카드 의미',
        ],
      },
      canonicalUrl: `${baseUrl}/tarot/cards/${slug}`,
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

/** One way up of the card: its picture, five words for it, and what it says. */
function Side({
  title,
  keywords,
  meaning,
  advice,
  locale,
  turned = false,
  children,
}: {
  title: string
  keywords: readonly string[]
  meaning: string
  advice: string
  locale: SiteLocale
  turned?: boolean
  children: ReactNode
}) {
  return (
    <div className={turned ? `${styles.side} ${styles.turned}` : styles.side}>
      <div className={styles.picture}>{children}</div>
      <Section title={title}>
        <ul className={styles.words}>
          {keywords.map((word) => (
            <li key={word}>{word}</li>
          ))}
        </ul>
        <div className={styles.meaning}>
          <Prose>
            {meaningParts(meaning, locale).map(({ about, text }) => (
              <p key={text}>
                {about && <strong>{about} </strong>}
                {text}
              </p>
            ))}
            <blockquote>
              <strong>{CARD_WORDS[locale].card.advice} · </strong>
              {advice}
            </blockquote>
          </Prose>
        </div>
      </Section>
    </div>
  )
}

export default async function TarotCardPage({ params }: Props) {
  const { slug } = await params
  const card = getCardBySlug(slug)
  if (!card) {
    notFound()
  }
  const locale = await getServerLocale()
  const isKo = locale === 'ko'
  const { list, all, daily, card: w } = CARD_WORDS[locale]
  const { prev, next } = neighborCards(card)
  const altName = cardAltName(card, locale)
  const title = w.title(card)
  const picture = cardPicture(card.id)

  const articleJsonLd = generateJsonLd({
    type: 'Article',
    name: title,
    description: isKo
      ? `타로 ${card.nameKo} 카드의 정방향·역방향 의미와 조언`
      : `Upright and reversed meanings and advice for the ${card.name} tarot card`,
    image: `${baseUrl}${picture?.moving ?? picture?.src ?? card.image}`,
    url: `${baseUrl}/tarot/cards/${slug}`,
    author: { name: 'DestinyPal', url: baseUrl },
  })
  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: isKo ? 'AI 타로' : 'Tarot', url: '/tarot' },
      { name: list, url: '/tarot/cards' },
      { name: cardDisplayName(card, locale), url: `/tarot/cards/${slug}` },
    ],
  })

  const face = <CardFace cardId={card.id} alt={w.picture(card)} size="large" first />
  const link = (to: typeof card, note: string) => ({
    href: `/tarot/cards/${cardSlug(to.name)}`,
    label: cardDisplayName(to, locale),
    note,
  })

  return (
    <SitePage
      locale={locale}
      title={title}
      intro={
        <Facts
          items={[
            // 영어 페이지엔 한국어 이름(바보·죽음…)을 띄우지 않는다(FX-12). KO 일 때만 영어 원명.
            ...(altName ? [altName] : []),
            <TextLink key="suit" href={`/tarot/cards#${card.suit}`}>
              {SUIT_LABELS[card.suit][locale]}
            </TextLink>,
            <TextLink key="list" href="/tarot/cards">
              {list}
            </TextLink>,
          ]}
        />
      }
    >
      <JsonLd data={articleJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <Side
        title={w.upright}
        keywords={isKo ? card.upright.keywordsKo : card.upright.keywords}
        meaning={isKo ? card.upright.meaningKo : card.upright.meaning}
        advice={isKo ? card.upright.adviceKo : card.upright.advice}
        locale={locale}
      >
        {picture?.moving ? (
          <MovingCard moving={picture.moving} words={w.motion}>
            {face}
          </MovingCard>
        ) : (
          face
        )}
      </Side>
      <Side
        title={w.reversed}
        keywords={isKo ? card.reversed.keywordsKo : card.reversed.keywords}
        meaning={isKo ? card.reversed.meaningKo : card.reversed.meaning}
        advice={isKo ? card.reversed.adviceKo : card.reversed.advice}
        locale={locale}
        turned
      >
        <CardFace cardId={card.id} alt={w.turned(card)} size="large" reversed />
      </Side>
      {/* 전환 훅 — 의미 검색으로 온 방문자를 무료 데일리 → AI 리딩으로 */}
      <StepSheet
        title={w.today(card)}
        text={daily.text}
        button={{ href: '/tarot/daily', label: daily.button }}
        also={{ href: '/tarot', label: daily.reading }}
        wide
      />
      <Section title={w.more}>
        <LinkList items={[link(prev, w.before), link(next, w.after)]} />
        <Facts
          items={[
            <TextLink key="all" href="/tarot/cards">
              {all}
            </TextLink>,
          ]}
        />
      </Section>
    </SitePage>
  )
}
