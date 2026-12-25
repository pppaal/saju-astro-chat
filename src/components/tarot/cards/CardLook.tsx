'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { DEFAULT_LOOK, type CardLook } from '@/lib/tarot/cardPicture'

const Look = createContext<CardLook>(DEFAULT_LOOK)

/** The root layout says once which deck is shown (cardLookNow() in lib/tarot/table/flag.ts). */
export function CardLookProvider({ look, children }: { look: CardLook; children: ReactNode }) {
  return <Look.Provider value={look}>{children}</Look.Provider>
}

/** Which deck is shown. A browser cannot read the switch, so it is told by the server. */
export const useCardLook = () => useContext(Look)
