// Which picture a tarot card has. Every page, window and link preview asks here and nowhere else.
//
// 'painted' is the older deck: stills of the moving pictures, which can be set in motion.
// 'ink' is the deck drawn by hand, for the new tarot table. Its pictures are pressed by
// scripts/tarot/ink-card-pictures.ts; tests/lib/tarot/cardPicture.test.ts fails while one is missing.
//
// Which of the two is shown follows the switch of the table (TAROT_TABLE). A server component asks
// cardLookNow() in table/flag.ts; a client component asks useCardLook(), which the root layout fills.

import { getCardImagePath, getCardPosterPath } from './tarot.types'

export type CardLook = 'painted' | 'ink'

/** Where nobody passes the word on (a part drawn alone in a test): the older deck. */
export const DEFAULT_LOOK: CardLook = 'painted'

/** Browsers keep everything under public/ for a year, so a redrawn deck needs a new folder. */
export const INK_FOLDER = '/images/tarot/ink-v1'

/** The back of an ink card. The older deck has eight, chosen by the visitor (DECK_STYLE_INFO). */
export const INK_BACK = `${INK_FOLDER}/back.webp`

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
  look: CardLook = DEFAULT_LOOK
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

const ID_OF_IMAGE = new Map(
  Array.from({ length: CARD_COUNT }, (_, id) => id).flatMap((id): [string, number][] => [
    [getCardImagePath(id), id],
    [getCardPosterPath(id), id],
  ])
)

/** The card behind the address of a painted picture. Null for any other address. */
export function cardIdOfImage(address: string): number | null {
  return ID_OF_IMAGE.get(address) ?? null
}

/** Saved chats, shared links and share pictures hold an address of the older deck, not a number. */
export function inkPictureOf(
  address: string,
  look: CardLook,
  size: 'large' | 'small' = 'small'
): CardPicture | null {
  const id = look === 'ink' ? cardIdOfImage(address) : null
  return id === null ? null : cardPicture(id, size, 'ink')
}
