'use client'

// The one step after a free result: the calendar, the free match, the card of the day. Which card stands
// there is the lever of the sales AI (src/lib/sales); its words are written in src/lib/sales/cards.ts.
//
// The page draws its own first card, the one it always had, at once and asks for nothing first. The answer of
// /api/next-card may replace it only while it is still below the screen, so nothing ever moves before
// somebody's eyes. No answer, an unknown card, a card that leads nowhere from here: the first card stays.
//
// Counted with the card's id as the label: seen (half of it on the screen, once in a visit) and pressed.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import type { CardGoal, CardWords, WrittenCard } from '@/lib/sales/cards'
import {
  CARDS_AT,
  FIRST_CARDS,
  NEXT_CARD_API,
  type CardId,
  type CardPlace,
  type WrittenCardId,
} from '@/lib/sales/types'
import { buttonLook } from './Button'
import type { SiteLocale } from './links'
import { SmartLink } from './SmartLink'
import styles from './nextCard.module.css'
import site from './site.module.css'

/** The cards this visit has counted as seen. Gone when the tab is closed, and never sent anywhere. */
const SEEN_KEY = 'dp-next-card-seen'
const seenHere = new Set<CardId>()

function countSeen(id: CardId): void {
  if (seenHere.has(id)) return
  seenHere.add(id)
  try {
    const seen = (sessionStorage.getItem(SEEN_KEY) ?? '').split(' ').filter(Boolean)
    if (seen.includes(id)) return
    sessionStorage.setItem(SEEN_KEY, [...seen, id].join(' '))
  } catch {
    // Blocked storage: once in this page, then.
  }
  trackFunnelEvent('next_card_shown', { source: id })
}

type Chosen = WrittenCard & { id: WrittenCardId }

/** The card that stands at this place now, with its words. null: the first card. */
async function chosenAt(place: CardPlace): Promise<Chosen | null> {
  try {
    // Nothing about the visitor is needed, so nothing is sent along.
    const res = await fetch(NEXT_CARD_API, { credentials: 'omit' })
    if (!res.ok) return null
    const json = (await res.json()) as { data?: { cards?: Partial<Record<CardPlace, unknown>> } }
    const said = json.data?.cards?.[place]
    const id = CARDS_AT[place].find((each) => each === said)
    if (!id || id === FIRST_CARDS[place]) return null
    // Most visits need no other card, so its words come only now.
    const { CARDS } = await import('@/lib/sales/cards')
    return { id: id as WrittenCardId, ...CARDS[id as WrittenCardId] }
  } catch {
    return null
  }
}

export interface ShownCard extends Pick<CardWords, 'title' | 'text' | 'button' | 'note'> {
  id: WrittenCardId
  goal: CardGoal
  href: string
}

export interface NextCardState {
  /** The card to draw. null: the first card, which the page draws itself. */
  card: ShownCard | null
  /** ref of what counts as the card, the first one too. */
  watch: (box: HTMLElement | null) => void
  /** For the button of the first card. NextCard and NextCardLink do it themselves. */
  press: () => void
}

/**
 * @param place null: no lever here (an example). Nothing is asked and nothing is counted.
 * @param to where the goals lead from this page. A card whose goal is missing is not shown.
 */
export function useNextCard(
  place: CardPlace | null,
  locale: SiteLocale,
  to: Partial<Record<CardGoal, string>>
): NextCardState {
  const { status } = useSession()
  const [answer, setAnswer] = useState<Chosen | null>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [box, watch] = useState<HTMLElement | null>(null)
  /** The place is settled: the first card was seen, or the answer came too late for it, or it was replaced. */
  const settled = useRef(false)

  useEffect(() => {
    if (!place) return
    let live = true
    void chosenAt(place).then((card) => live && setAnswer(card))
    return () => {
      live = false
    }
  }, [place])

  // The line about the cost is another one for a member, so the card waits for that answer too.
  useEffect(() => {
    if (!answer || status === 'loading' || settled.current) return
    settled.current = true
    if (box && box.getBoundingClientRect().top < window.innerHeight) return
    setChosen(answer)
  }, [answer, box, status])

  const href = chosen ? to[chosen.goal] : undefined
  const shown = chosen && href ? { chosen, href } : null
  const id = shown ? shown.chosen.id : place && FIRST_CARDS[place]

  useEffect(() => {
    if (!box || !id || typeof IntersectionObserver === 'undefined') return
    const eye = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.intersectionRatio >= 0.5)) return
        eye.disconnect()
        settled.current = true
        countSeen(id)
      },
      { threshold: 0.5 }
    )
    eye.observe(box)
    return () => eye.disconnect()
  }, [box, id])

  const press = useCallback(() => {
    if (!id) return
    // Whoever presses it has seen it, also where the browser cannot say so.
    countSeen(id)
    trackFunnelEvent('next_card_pressed', { source: id })
  }, [id])

  if (!shown) return { card: null, watch, press }
  const { title, text, button, note, memberNote } = shown.chosen[locale]
  return {
    card: {
      id: shown.chosen.id,
      goal: shown.chosen.goal,
      href: shown.href,
      title,
      text,
      button,
      note: status === 'authenticated' ? memberNote : note,
    },
    watch,
    press,
  }
}

interface CardPart {
  card: ShownCard
  press: NextCardState['press']
  /** The page's own count of this way, when it has one. */
  onPress?: (goal: CardGoal) => void
}

/** The button of a written card. */
export function NextCardLink({ card, press, onPress }: CardPart) {
  const look = {
    className: buttonLook({ wide: true }),
    onClick: () => {
      press()
      onPress?.(card.goal)
    },
  }
  if (card.goal === 'year') {
    // A full visit that names only the site it comes from: a calendar has a birthday in its address.
    return (
      <a href={card.href} data-cross="year" referrerPolicy="origin" {...look}>
        {card.button}
      </a>
    )
  }
  // Birthdays travel in the links to the counselors. Nothing is asked for before somebody presses them.
  return (
    <SmartLink href={card.href} prefetch={card.goal === 'cards' ? undefined : false} {...look}>
      {card.button}
    </SmartLink>
  )
}

/** The sheet of a written card. `wide`: for the end of a page that is not a column of text. */
export function NextCard({
  watch,
  wide = false,
  ...part
}: CardPart & Pick<NextCardState, 'watch'> & { wide?: boolean }) {
  const headingId = useId()
  const { title, text, note } = part.card
  return (
    <section
      ref={watch}
      aria-labelledby={headingId}
      data-next-card={part.card.id}
      className={`${site.card} ${styles.sheet}${wide ? ` ${styles.wide}` : ''}`}
    >
      <div>
        <h2 id={headingId} className={site.h3}>
          {title}
        </h2>
        <p className={styles.words}>{text}</p>
      </div>
      <div className={styles.act}>
        <NextCardLink {...part} />
        <p className={styles.note}>{note}</p>
      </div>
    </section>
  )
}
