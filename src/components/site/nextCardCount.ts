'use client'

// What the places of the sales AI share in a page: which id stands at a place now, and how often somebody saw
// it. Used by the card after a free result (NextCard.tsx) and the line of the free 2027 result (app/2027/YearOffer.tsx).
import { useEffect } from 'react'
import { firstInTab } from '@/lib/metrics/funnelOnce'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import { NEXT_CARD_API, type CountedId, type CountedPlace } from '@/lib/sales/types'

/** Once in a visit, like the other "seen" events. */
export function countSeen(id: CountedId): void {
  if (firstInTab('next_card_shown', id)) trackFunnelEvent('next_card_shown', { source: id })
}

/** Whoever presses it has seen it, also where the browser cannot say so. */
export function countPress(id: CountedId): void {
  countSeen(id)
  trackFunnelEvent('next_card_pressed', { source: id })
}

/** What the site says stands at this place. Anything can come back, so the page looks it up in its own list. */
export async function standsAt(place: CountedPlace): Promise<unknown> {
  // Nothing about the visitor is needed, so nothing is sent along: no cookie, and not the address of the page, which
  // may hold a birthday.
  const res = await fetch(NEXT_CARD_API, { credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!res.ok) return null
  const json = (await res.json()) as { data?: { cards?: Partial<Record<CountedPlace, unknown>> } }
  return json.data?.cards?.[place]
}

/** Still below the screen: something may change here without moving before somebody's eyes. */
export const belowTheScreen = (box: HTMLElement): boolean =>
  box.getBoundingClientRect().top >= window.innerHeight

/** Counts the id as seen when half of the box is on the screen. */
export function useSeen(
  box: HTMLElement | null,
  id: CountedId | null | undefined,
  onSeen?: () => void
): void {
  useEffect(() => {
    if (!box || !id || typeof IntersectionObserver === 'undefined') return
    const eye = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.intersectionRatio >= 0.5)) return
        eye.disconnect()
        onSeen?.()
        countSeen(id)
      },
      { threshold: 0.5 }
    )
    eye.observe(box)
    return () => eye.disconnect()
  }, [box, id, onSeen])
}
