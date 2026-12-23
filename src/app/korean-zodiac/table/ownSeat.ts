'use client'

/**
 * Which seat is mine? The address knows who sits at the table, but not who is reading. This tab remembers it, so that a
 * reload or the way back from another page doesn't ask again. It keeps an animal, never a birth year, and only until the
 * tab is closed.
 */
import { useSyncExternalStore } from 'react'
import { isYearAnimal } from '@/lib/zodiacYear/animals'
import { tablePath, type Seats } from '@/lib/zodiacYear/table'
import type { YearAnimal } from '@/lib/zodiacYear/types'

export interface OwnSeat {
  /** The table it belongs to. Another table is somebody else's. */
  path: string
  me: YearAnimal
  /** I sat down at a table that somebody sent me. */
  guest: boolean
  /** I named the animal myself. A birth year alone is wrong for one birthday in ten, in January and February. */
  sure: boolean
}

const KEY = 'dp-zodiac-seat'
const listeners = new Set<() => void>()
/** undefined: this page hasn't looked yet. */
let kept: OwnSeat | null | undefined

function stored(): OwnSeat | null {
  try {
    const seat = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null')
    return seat && isYearAnimal(seat.me) ? seat : null
  } catch {
    return null
  }
}

/** Null when the table in the address isn't mine. */
export function ownSeat(): OwnSeat | null {
  if (kept === undefined) kept = stored()
  return kept?.path === window.location.pathname ? kept : null
}

/** The address becomes this table, and the tab knows which seat is mine. */
export function keepSeat(seats: Seats, seat: Omit<OwnSeat, 'path'>): void {
  const isHere = tablePath(seats) === window.location.pathname
  kept = { path: tablePath(seats), me: seat.me, guest: seat.guest, sure: seat.sure }
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Storage is blocked. This page still knows.
  }
  // null: Next follows the new address. The same address only loses its #me, and that may come before Next listens.
  window.history.replaceState(isHere ? window.history.state : null, '', kept.path)
  listeners.forEach((tell) => tell())
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

export const useOwnSeat = () => useSyncExternalStore(subscribe, ownSeat, () => null)
