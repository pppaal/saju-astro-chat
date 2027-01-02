// Seam, builder 2: what the sales AI keeps in Redis. Until it is built, nothing is known and nothing changes.
import { FIRST_CARDS, type CardChoice, type SalesActor, type SalesStore } from './types'

export async function readSales(_now: Date = new Date()): Promise<SalesStore> {
  return { mode: 'no_store', state: null, spentUsd: null }
}

/** What the free pages show now. Never throws; FIRST_CARDS whenever the AI is not 'on'. */
export async function servedCards(): Promise<CardChoice> {
  return FIRST_CARDS
}

/** false: Redis did not take it. */
export async function setStopped(
  _stopped: boolean,
  _by: SalesActor,
  _now: Date = new Date()
): Promise<boolean> {
  return false
}

/** 'moved_on': the place no longer shows the card of this change, so there is nothing to take back. */
export async function undoChange(
  _id: string,
  _by: SalesActor,
  _now: Date = new Date()
): Promise<'done' | 'moved_on' | 'not_found' | 'no_store'> {
  return 'no_store'
}
