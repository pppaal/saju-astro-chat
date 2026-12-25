'use client'

import { Fragment, useEffect, useId, useRef } from 'react'
import { Accordion } from '@/components/site/Accordion'
import { Facts } from '@/components/site/Article'
import { Button } from '@/components/site/Button'
import { ArrowMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { TextLink } from '@/components/site/TextLink'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { cardSlug } from '@/lib/tarot/cardNameIndex'
import { isTableSeat } from '@/lib/tarot/table/seats'
import { mayShare } from '@/lib/tarot/table/topic'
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

/** Up to this many cards, their names stand under the pictures and every meaning is unfolded. */
const FEW = 3
/** A question longer than this gets smaller letters. */
const LONG = 90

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
  const titleRef = useRef<HTMLHeadingElement>(null)
  const top = useRef<HTMLElement>(null)

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true })
    top.current?.scrollIntoView()
  }, [reading.id])

  const { cards, interpretation } = reading
  const title = readingTitle(reading, locale)
  const few = cards.length <= FEW

  // A reading from the tarot table doesn't fit the old reading room, and a heavy one gets no picture.
  const fromTable = cards.some((card) => isTableSeat(card.position))
  const typed = [
    reading.question,
    ...(reading.followupTurns ?? []).map((turn) => (turn.role === 'user' ? turn.content : '')),
  ]
  const share = !fromTable || typed.every(mayShare)

  // Readings from this browser's storage may be older than these fields.
  const meanings = cards.map((card, i) => ({
    card,
    title: words.place(
      (locale === 'ko' && card.positionKo) || card.position,
      cardName(card, locale)
    ),
    text: interpretation.cardInsights?.[i]?.interpretation?.trim(),
  }))
  const folded = meanings.flatMap(({ card, title: name, text }, i) =>
    text
      ? { title: `${i + 1}. ${name}`, body: <Meaning card={card} text={text} locale={locale} /> }
      : []
  )

  return (
    <article ref={top} aria-labelledby={titleId} className={styles.open}>
      <Button kind="quiet" onClick={onBack}>
        <span className={styles.back}>
          <ArrowMark />
        </span>
        {words.back}
      </Button>

      <div data-long={title.length > LONG || undefined} className={styles.title}>
        <Prose>
          <h2 id={titleId} ref={titleRef} tabIndex={-1}>
            {title}
          </h2>
        </Prose>
        <Facts items={readingFacts(reading, locale, fullDay(reading.timestamp, locale))} />
      </div>

      <div className={styles.beside}>
        <ol className={styles.spread} data-few={few || undefined} data-cards={cards.length}>
          {cards.map((card, i) => (
            <li key={i}>
              <CardFace
                cardId={cardIdOf(card)}
                alt={few ? '' : cardName(card, locale)}
                reversed={card.isReversed}
              />
              {few ? (
                <p>
                  <span>{(locale === 'ko' && card.positionKo) || card.position}</span>
                  {cardName(card, locale)}
                </p>
              ) : (
                <p aria-hidden="true">{i + 1}</p>
              )}
            </li>
          ))}
        </ol>

        <div>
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
            {few &&
              meanings.map(
                ({ card, title: name, text }, i) =>
                  text && (
                    <Fragment key={i}>
                      <h3>{name}</h3>
                      <Meaning card={card} text={text} locale={locale} />
                    </Fragment>
                  )
              )}
            {!few && <h3>{words.cards}</h3>}
            {!few && folded.length === 0 && (
              <ol>
                {meanings.map(({ title: name }, i) => (
                  <li key={i}>{name}</li>
                ))}
              </ol>
            )}
          </Prose>
          {!few && folded.length > 0 && (
            <div className={styles.folded}>
              <Accordion items={folded} />
            </div>
          )}

          <FollowUps reading={reading} locale={locale} />

          <div className={styles.actions}>
            {!fromTable && <Button onClick={onAskMore}>{words.askMore}</Button>}
            {share && (
              <Button kind="second" onClick={onShare}>
                {words.share}
              </Button>
            )}
          </div>
          <div className={styles.last}>
            <Button kind="quiet" onClick={onBack}>
              {words.back}
            </Button>
            <Button kind="quiet" onClick={onDelete}>
              {words.delete}
            </Button>
          </div>
        </div>
      </div>
    </article>
  )
}

interface MeaningProps {
  card: SavedCard
  text: string
  locale: SiteLocale
}

/** What a card said here, and the way to all it can say. */
function Meaning({ card, text, locale }: MeaningProps) {
  return (
    <>
      <ReadingText text={text} />
      {cardIdOf(card) >= 0 && (
        <p className={styles.about}>
          <TextLink href={`/tarot/cards/${cardSlug(plainName(card, 'en'))}`}>
            {HISTORY_WORDS[locale].open.meaning(plainName(card, locale))}
          </TextLink>
        </p>
      )}
    </>
  )
}
