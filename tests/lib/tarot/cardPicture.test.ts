// The one place that decides which picture a tarot card has, for the painted deck and the ink deck.

import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { CARD_NAME_INDEX } from '@/lib/tarot/cardNameIndex'
import {
  CARD_COUNT,
  cardIdOfImage,
  cardPicture,
  DEFAULT_LOOK,
  INK_BACK,
  INK_FOLDER,
  inkPictureOf,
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

  it('shows the painted deck to whoever does not ask for a look', () => {
    expect(DEFAULT_LOOK).toBe('painted')
    expect(cardPicture(3)).toEqual(cardPicture(3, 'large', 'painted'))
  })

  it('finds the card behind an old address, and the ink picture only for the ink look', () => {
    expect(cardIdOfImage('/images/tarot/03-empress.webp')).toBe(3)
    expect(cardIdOfImage('/images/tarot/posters/03-empress.webp')).toBe(3)
    expect(cardIdOfImage('https://example.com/03-empress.webp')).toBeNull()
    expect(inkPictureOf('/images/tarot/03-empress.webp', 'painted')).toBeNull()
    expect(inkPictureOf('/images/tarot/03-empress.webp', 'ink')?.src).toBe(
      `${INK_FOLDER}/small/03-empress.webp`
    )
    expect(inkPictureOf('/images/elsewhere.webp', 'ink')).toBeNull()
  })

  it('has a back for the ink deck', async () => {
    expect(await sharp(join(PUBLIC, INK_BACK)).metadata()).toMatchObject({
      width: 300,
      height: 500,
    })
  })

  // Turning TAROT_TABLE on before its pictures are in public/ fails here, not on the site.
  it.each(['painted', 'ink'] satisfies CardLook[])(
    'has the file of every %s card, in the right size',
    async (look) => {
      const wrong: string[] = []
      for (const id of ids) {
        for (const size of SIZES) {
          const picture = cardPicture(id, size, look)
          const file = join(PUBLIC, picture?.src ?? '')
          const real = existsSync(file) ? await sharp(file).metadata() : null
          if (real?.width !== picture?.width || real?.height !== picture?.height) wrong.push(file)
          if (picture?.moving && !existsSync(join(PUBLIC, picture.moving)))
            wrong.push(picture.moving)
        }
      }
      expect(wrong).toEqual([])
    }
  )
})
