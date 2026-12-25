import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { HIDDEN_FROM_SEARCH } from '@/lib/seo/hiddenPage'

// The readings of one signed-in person. Nothing here belongs in search.
export const metadata: Metadata = {
  ...HIDDEN_FROM_SEARCH,
  title: 'Your Tarot Readings | DestinyPal',
}

export default function TarotHistoryLayout({ children }: { children: ReactNode }) {
  return children
}
