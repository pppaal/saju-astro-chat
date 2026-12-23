'use client'

import { useEffect, useId, useRef } from 'react'
import { Accordion } from '@/components/site/Accordion'
import { Button } from '@/components/site/Button'
import { ArrowMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { TextLink } from '@/components/site/TextLink'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { cardSlug } from '@/lib/tarot/cardNameIndex'
import { fullDay } from './days'
import { FollowUps } from './FollowUps'
import type { SavedTarotReading } from './historyClientUtils'
import styles from './history.module.css'
import { ReadingText } from './ReadingText'
import {
  cardIdOf,
  cardName,
  plainName,
  readingFacts,
  readingTitle,
  type SavedCard,
} from './readingWords'
import { HISTORY_WORDS } from './words'

/** Up to this many cards, their names stand under the pictures and their meanings are unfolded. */
const FEW = 3

export interface OpenReadingProps {
  reading: SavedTarotReading
  locale: SiteLocale
  onBack: () => void
  onAskMore: () => void
  onShare: () => void
  onDelete: () => void
}

/** One saved reading: the cards, the answer, each card, and what was asked afterward. */
export function OpenReading({
  reading,
  locale,
  onBack,
  onAskMore,
  onShare,
  onDelete,
}: OpenReadingProps) {
  const words = HISTORY_WORDS[locale].open
  const titleId = useId()
  const title = useRef<HTMLHeadingElement>(null)
  const top = useRef<HTMLElement>(null)

  useEffect(() => {
    title.current?.focus({ preventScroll: true })
    top.current?.scrollIntoView()
  }, [reading.id])

  const { cards, interpretation } = reading
  const few = cards.length <= FEW
  const placeOf = (card: SavedTarotReading['cards'][number]) =>
    (locale === 'ko' && card.positionKo) || card.position

  const meanings = cards.flatMap((card, i) => {
    // Readings from this browser's storage may be older than these fields.
    const text = interpretation.cardInsights?.[i]?.interpretation?.trim()
    if (!text) return []
    return {
      title: words.place(placeOf(card), cardName(card, locale)),
      open: few,
      body: (
        <>
          <ReadingText text={text} />
          <MeaningLink card={card} locale={locale} />
        </>
      ),
    }
  })

  return (
    <article ref={top} aria-labelledby={titleId} className={styles.open}>
      <Button kind="quiet" onClick={onBack}>
        <span className={styles.back}>
          <ArrowMark />
        </span>
        {words.back}
      </Button>

      <Prose>
        <h2 id={titleId} ref={title} tabIndex={-1}>
          {readingTitle(reading, locale)}
        </h2>
        <p className={styles.facts}>
          {readingFacts(reading, locale, fullDay(reading.timestamp, locale))}
        </p>
      </Prose>

      <ul className={styles.spread} data-cards={few ? cards.length : 'many'}>
        {cards.map((card, i) => (
          <li key={i}>
            <CardFace
              cardId={cardIdOf(card)}
              alt={few ? '' : cardName(card, locale)}
              reversed={card.isReversed}
            />
            {few && (
              <p>
                <span>{placeOf(card)}</span>
                {cardName(card, locale)}
              </p>
            )}
          </li>
        ))}
      </ul>

      <Prose>
        {interpretation.overallMessage && (
          <>
            <h3>{words.reading}</h3>
            <ReadingText text={interpretation.overallMessage} />
          </>
        )}
        {interpretation.guidance && (
          <>
            <h3>{words.advice}</h3>
            <blockquote>
              <ReadingText text={interpretation.guidance} />
            </blockquote>
          </>
        )}
        {meanings.length > 0 && <h3>{words.cards}</h3>}
      </Prose>
      {meanings.length > 0 && <Accordion items={meanings} />}

      <FollowUps reading={reading} locale={locale} />

      <div className={styles.actions}>
        <Button onClick={onAskMore}>{words.askMore}</Button>
        <Button kind="second" onClick={onShare}>
          {words.share}
        </Button>
        <Button kind="quiet" onClick={onDelete}>
          {words.delete}
        </Button>
      </div>
    </article>
  )
}

function MeaningLink({ card, locale }: { card: SavedCard; locale: SiteLocale }) {
  if (cardIdOf(card) < 0) return null
  return (
    <p>
      <TextLink href={`/tarot/cards/${cardSlug(plainName(card, 'en'))}`}>
        {HISTORY_WORDS[locale].open.meaning(plainName(card, locale))}
      </TextLink>
    </p>
  )
}
