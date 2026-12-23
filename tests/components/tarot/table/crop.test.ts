import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { loadInkCard } from '@/lib/tarot/inkDeck/load'
import { INK_CARD_HEIGHT, INK_CARD_WIDTH, type InkCardId } from '@/lib/tarot/inkDeck/types'

vi.mock('@/components/tarot/table/fonts', () => ({ inkSerif: {}, inkSans: {} }))

import { cropAround } from '@/components/tarot/table/CardCrop'

const drawn = readdirSync(join(process.cwd(), 'src/lib/tarot/inkDeck/cards'))
  .map((file) => file.replace(/\.ts$/, '') as InkCardId)
  .filter((id) => id !== 'back')

describe('the part of a card shown beside an answer', () => {
  it.each(drawn)('holds every spot of %s, and never the edge of the card', async (id) => {
    const card = await loadInkCard(id)
    const spots = Object.entries(card?.spots ?? {})
    expect(spots.length).toBeGreaterThan(0)
    for (const [name, spot] of spots) {
      const [x, y, w, h] = cropAround(spot)
      const [cx, cy] = spot
      expect(w / h, name).toBeCloseTo(138 / 158)
      expect(x >= 12 && y >= 12, name).toBe(true)
      expect(x + w <= INK_CARD_WIDTH - 12 && y + h <= INK_CARD_HEIGHT - 12, name).toBe(true)
      expect(cx > x && cx < x + w && cy > y && cy < y + h, name).toBe(true)
    }
  })
})
