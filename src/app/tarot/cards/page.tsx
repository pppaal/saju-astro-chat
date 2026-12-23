// 타로 카드 의미 사전 — 78장 인덱스.
//
// 프로그램매틱 SEO 허브: "tarot card meanings", "타로 카드 의미" 의도를 받고
// 78장 상세 페이지로 내부 링크를 뿌리는 크롤 진입점. 서버 컴포넌트 + 무로그인.
// 로케일은 proxy 가 주입하는 x-locale 로 읽는다(/free 와 동일 패턴).

import type { Metadata } from 'next'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { Facts } from '@/components/site/Article'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { SmartLink } from '@/components/site/SmartLink'
import { StepSheet } from '@/components/site/StepSheet'
import { TextLink } from '@/components/site/TextLink'
import { CardFace } from '@/components/tarot/cards/CardFace'
import {
  cardAltName,
  cardDisplayName,
  cardSlug,
  cardsOfSuit,
  SUIT_LABELS,
  SUIT_ORDER,
} from '@/lib/tarot/cardPages'
import styles from './deck.module.css'
import { CARD_WORDS } from './words'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Tarot Card Meanings — All 78 Cards, Upright & Reversed',
        description:
          'Complete tarot card meanings for all 78 Rider-Waite cards. Major Arcana, Wands, Cups, Swords, and Pentacles — upright and reversed meanings, keywords, and advice.',
        keywords: [
          'tarot card meanings',
          'all 78 tarot cards',
          'major arcana meanings',
          'minor arcana meanings',
          'tarot cards list',
          'upright and reversed tarot meanings',
          'rider waite tarot meanings',
        ],
      },
      ko: {
        title: '타로 카드 의미 사전 — 78장 정방향·역방향 해석',
        description:
          '라이더-웨이트 타로 78장 전체 의미 사전. 메이저 아르카나부터 완드·컵·소드·펜타클까지, 정방향·역방향 의미와 키워드, 조언을 카드별로 정리했습니다.',
        keywords: [
          '타로 카드 의미',
          '타로 78장',
          '메이저 아르카나 의미',
          '마이너 아르카나',
          '타로 정방향 역방향',
          '타로 카드 해석',
        ],
      },
      canonicalUrl: `${baseUrl}/tarot/cards`,
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

export default async function TarotCardsIndexPage() {
  const locale = await getServerLocale()
  const { list, daily, index: w } = CARD_WORDS[locale]

  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: locale === 'ko' ? 'AI 타로' : 'Tarot', url: '/tarot' },
      { name: list, url: '/tarot/cards' },
    ],
  })

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      intro={
        <Facts
          items={[
            <TextLink key="daily" href="/tarot/daily">
              {w.daily}
            </TextLink>,
          ]}
        />
      }
    >
      <JsonLd data={breadcrumbJsonLd} />
      <nav aria-label={w.jump} className={styles.jump}>
        {SUIT_ORDER.map((suit) => (
          <SmartLink key={suit} href={`#${suit}`}>
            {w.suits[suit].short}
          </SmartLink>
        ))}
      </nav>
      {SUIT_ORDER.map((suit) => {
        const cards = cardsOfSuit(suit)
        return (
          <Section
            key={suit}
            id={suit}
            title={SUIT_LABELS[suit][locale]}
            lead={w.suits[suit].about(cards.length)}
          >
            <ul className={styles.deck}>
              {cards.map((card) => {
                const altName = cardAltName(card, locale)
                return (
                  <li key={card.id}>
                    {/* A link in view would ask the server twice, 78 times, for one tap. */}
                    <SmartLink href={`/tarot/cards/${cardSlug(card.name)}`} prefetch={false}>
                      <CardFace cardId={card.id} alt="" />
                      <span>{cardDisplayName(card, locale)}</span>
                      {/* 영어 페이지엔 한국어 이름을 함께 띄우지 않는다(FX-12). */}
                      {altName && <span>{altName}</span>}
                    </SmartLink>
                  </li>
                )
              })}
            </ul>
          </Section>
        )
      })}
      <StepSheet
        title={w.today}
        text={daily.text}
        button={{ href: '/tarot/daily', label: daily.button }}
        also={{ href: '/tarot', label: daily.reading }}
        wide
      />
    </SitePage>
  )
}
