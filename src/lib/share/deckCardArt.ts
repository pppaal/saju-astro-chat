// A tarot card for a link preview, from the deck the site shows right now.
//
// The older look has its own small drawings (pageCardArt.ts). With the tarot table on it is the ink deck
// itself, read from public/: next.config.ts ships that folder with the pages that draw on request. A
// file that can't be read never costs the preview: then the small drawing stands in.
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { logger } from '@/lib/logger'
import { cardPicture, type CardLook } from '@/lib/tarot/cardPicture'
import { cardLookNow } from '@/lib/tarot/table/flag'
import { INK } from '@/lib/social/cardDesign/ink/tokens'
import { cardFace, oneCard, type CardArt } from './pageCardArt'

const THE_STAR = 17
const TALL = 490
/** The line around a card, as on our pages (cards/CardFace.module.css). */
const LINE = 3
const line = { top: LINE, bottom: LINE, left: LINE, right: LINE, background: INK }

/** The card with this number, ready for <img>, with its height for a width of 1. */
export async function deckCard(
  id: number,
  look: CardLook = cardLookNow()
): Promise<{ src: string; ratio: number }> {
  const picture = look === 'ink' ? cardPicture(id, 'small', look) : null
  if (picture) {
    try {
      const file = path.join(/* turbopackIgnore: true */ process.cwd(), 'public', picture.src)
      const { data, info } = await sharp(await readFile(file))
        .extend(line)
        .png()
        .toBuffer({ resolveWithObject: true })
      return {
        src: `data:image/png;base64,${data.toString('base64')}`,
        ratio: info.height / info.width,
      }
    } catch (error) {
      logger.warn('[share] ink card picture not readable', { id, error: String(error) })
    }
  }
  return { src: cardFace(id), ratio: 1.6 }
}

/** One card, The Star, for a preview that is about no card in particular. */
export async function oneDeckCard(look: CardLook = cardLookNow()): Promise<CardArt> {
  if (look === 'painted') return oneCard()
  const { src, ratio } = await deckCard(THE_STAR, look)
  return { src, width: Math.round(TALL / ratio), height: TALL }
}
