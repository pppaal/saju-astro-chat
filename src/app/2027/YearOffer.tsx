'use client'

// One line at the top of the free 2027 result: what the whole calendar is and what it costs, with a jump to the buy
// card further down. It is a place of the sales AI (year_top, src/lib/sales/types.ts): no line is the first value,
// 'year_price' is this one. The words are written in yearLandingCopy.ts; the AI only picks the number.
//
// It comes only while its place is still below the screen, so the page never moves before somebody's eyes, and it
// does not touch the purchase: it is a link on the same page.
import { useEffect, useState } from 'react'
import { belowTheScreen, countPress, standsAt, useSeen } from '@/components/site/nextCardCount'
import type { YearTop } from '@/lib/sales/types'
import { yearOfferWords } from './yearLandingCopy'
import styles from './yearOffer.module.css'

/** The id of the buy card (UnlockYearReport). */
export const BUY_CARD_ID = 'yr-buy'
const OFFER: YearTop = 'year_price'

export function YearOffer({
  lang,
  year,
  price,
}: {
  lang: 'ko' | 'en'
  year: number
  price: number
}) {
  const words = yearOfferWords(lang, year, price)
  const sells = words !== null
  const [place, setPlace] = useState<HTMLElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!place || !sells) return
    let live = true
    standsAt('year_top').then(
      (id) => {
        if (live && id === OFFER && belowTheScreen(place)) setShown(true)
      },
      () => undefined
    )
    return () => {
      live = false
    }
  }, [place, sells])

  useSeen(place, shown ? OFFER : null)

  return (
    <div ref={setPlace}>
      {shown && words ? (
        <p className={styles.offer} data-testid="year-offer">
          {words.what} <span className={styles.cost}>{words.cost}</span>{' '}
          <a href={`#${BUY_CARD_ID}`} className={styles.jump} onClick={() => countPress(OFFER)}>
            {words.jump}
          </a>
        </p>
      ) : null}
    </div>
  )
}
