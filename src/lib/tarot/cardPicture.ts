// Which picture a tarot card has. The card pages, the list of all cards and the saved readings ask
// here and nowhere else, so changing the deck means changing one word: CARD_LOOK.
//
// 'painted' is the deck of today: stills of the moving pictures, which can be set in motion.
// 'ink' is the deck drawn by hand. Its pictures are pressed by scripts/tarot/ink-card-pictures.mjs;
// tests/lib/tarot/cardPicture.test.ts fails while the word below is 'ink' and one of them is missing.

import { getCardImagePath, getCardPosterPath } from './tarot.types'

export type CardLook = 'painted' | 'ink'

export const CARD_LOOK: CardLook = 'painted'

/** Browsers keep everything under public/ for a year, so a redrawn deck needs a new folder. */
export const INK_FOLDER = '/images/tarot/ink-v1'

export const CARD_COUNT = 78

export interface CardPicture {
  src: string
  width: number
  height: number
  /** The same card in motion, 0.3 to 2.2 MB: load it only when a visitor asks for it. */
  moving?: string
}

/** 'small' is for lists. Null when there is no such card: show an empty sheet, not another card. */
export function cardPicture(
  cardId: number,
  size: 'large' | 'small' = 'large',
  look: CardLook = CARD_LOOK
): CardPicture | null {
  if (!Number.isInteger(cardId) || cardId < 0 || cardId >= CARD_COUNT) return null
  const still = getCardPosterPath(cardId)
  if (look === 'painted') {
    return { src: still, width: 280, height: 420, moving: getCardImagePath(cardId) }
  }
  // The same file names in both decks, for people who find a card in a picture search.
  const file = still.slice(still.lastIndexOf('/') + 1)
  return size === 'small'
    ? { src: `${INK_FOLDER}/small/${file}`, width: 300, height: 500 }
    : { src: `${INK_FOLDER}/${file}`, width: 600, height: 1000 }
}
