import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { HIDDEN_FROM_SEARCH } from '@/lib/seo/hiddenPage'

// /tarot/<topic> forwards to /tarot, and /tarot/<topic>/<spread> is the reading itself, a step inside
// the tarot page. Search should bring people to /tarot.
export const metadata: Metadata = HIDDEN_FROM_SEARCH

export default function TarotReadingLayout({ children }: { children: ReactNode }) {
  return children
}
