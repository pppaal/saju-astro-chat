'use client'

/**
 * Which seat is mine? The address knows who sits at the table, but not who is reading. This tab remembers it, so that a
 * reload or the way back from another page doesn't ask again. It keeps an animal per table, never a birth year, and only
 * until the tab is closed.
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
/** So many tables of one evening. */
const MOST = 12
const listeners = new Set<() => void>()
/** One seat per table, the newest last. undefined: this page hasn't looked yet. */
let kept: OwnSeat[] | undefined

function stored(): OwnSeat[] {
  try {
    const seats: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(seats) ? seats.filter((seat) => isYearAnimal(seat?.me)) : []
  } catch {
    return []
  }
}

/** Null when the table in the address isn't mine. */
export function ownSeat(): OwnSeat | null {
  kept ??= stored()
  return kept.find(({ path }) => path === window.location.pathname) ?? null
}

/** The address becomes this table, and the tab knows which seat is mine. */
export function keepSeat(seats: Seats, seat: Omit<OwnSeat, 'path'>): void {
  const path = tablePath(seats)
  const isHere = path === window.location.pathname
  const others = (kept ?? stored()).filter((one) => one.path !== path)
  kept = [...others, { path, me: seat.me, guest: seat.guest, sure: seat.sure }].slice(-MOST)
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Storage is blocked. This page still knows.
  }
  // null: Next follows the new address. The same address only loses its #me, and that may come before Next listens.
  window.history.replaceState(isHere ? window.history.state : null, '', path)
  listeners.forEach((tell) => tell())
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

export const useOwnSeat = () => useSyncExternalStore(subscribe, ownSeat, () => null)
