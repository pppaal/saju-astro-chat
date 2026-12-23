// The one place that decides which picture a tarot card has, for the deck of today and the ink deck.

import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { CARD_NAME_INDEX } from '@/lib/tarot/cardNameIndex'
import {
  CARD_COUNT,
  CARD_LOOK,
  cardPicture,
  INK_FOLDER,
  type CardLook,
} from '@/lib/tarot/cardPicture'

const PUBLIC = resolve(__dirname, '../../../public')
const ids = Array.from({ length: CARD_COUNT }, (_, id) => id)
const SIZES = ['large', 'small'] as const

describe('cardPicture', () => {
  it('knows every card of the deck', () => {
    expect(CARD_NAME_INDEX.map((card) => card.id)).toEqual(ids)
  })

  it('shows a still of the painted deck, and names the moving one', () => {
    expect(cardPicture(3, 'large', 'painted')).toEqual({
      src: '/images/tarot/posters/03-empress.webp',
      width: 280,
      height: 420,
      moving: '/images/tarot/03-empress.webp',
    })
  })

  it('shows the ink deck in two sizes, without a moving one', () => {
    expect(cardPicture(3, 'large', 'ink')).toEqual({
      src: `${INK_FOLDER}/03-empress.webp`,
      width: 600,
      height: 1000,
    })
    expect(cardPicture(77, 'small', 'ink')).toEqual({
      src: `${INK_FOLDER}/small/pentacles-14-king.webp`,
      width: 300,
      height: 500,
    })
  })

  it.each(['painted', 'ink'] satisfies CardLook[])('gives each card its own %s picture', (look) => {
    for (const size of SIZES) {
      expect(new Set(ids.map((id) => cardPicture(id, size, look)?.src)).size).toBe(CARD_COUNT)
    }
  })

  it.each([-1, 78, 3.5, Number.NaN])('has no picture for the card %s', (id) => {
    expect(cardPicture(id)).toBeNull()
  })

  // Turning CARD_LOOK to 'ink' before its pictures are in public/ fails here, not on the site.
  it(`has the file of every card, in the right size (${CARD_LOOK})`, async () => {
    const wrong: string[] = []
    for (const id of ids) {
      for (const size of SIZES) {
        const picture = cardPicture(id, size)
        const file = join(PUBLIC, picture?.src ?? '')
        const real = existsSync(file) ? await sharp(file).metadata() : null
        if (real?.width !== picture?.width || real?.height !== picture?.height) wrong.push(file)
        if (picture?.moving && !existsSync(join(PUBLIC, picture.moving))) wrong.push(picture.moving)
      }
    }
    expect(wrong).toEqual([])
  })
})
