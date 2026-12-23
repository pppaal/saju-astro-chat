import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tarotDeck } from '@/lib/tarot/data'
import { cardIdOf, inkIdOf, TAROT_DECK_SIZE } from '@/lib/tarot/inkDeck/ids'
import { loadInkCard, loadInkCardByNumber, loadInkPrint } from '@/lib/tarot/inkDeck/load'
import { bakeDrawing } from '@/lib/tarot/inkDeck/ops'
import { circlePath, findSpot, flipSpot, spotKey } from '@/lib/tarot/inkDeck/spots'
import {
  INK_CARD_HEIGHT,
  INK_CARD_WIDTH,
  INK_WINDOW,
  type InkCardId,
  type InkPrintId,
} from '@/lib/tarot/inkDeck/types'

const FOLDER = join(process.cwd(), 'src/lib/tarot/inkDeck')
const idsIn = (folder: string) =>
  readdirSync(join(FOLDER, folder)).map((f) => f.replace(/\.ts$/, ''))
const drawn = idsIn('cards') as InkCardId[]
const faces = drawn.filter((id) => id !== 'back')
const prints = idsIn('prints') as InkPrintId[]
const hangul = /[가-힣]/

describe('ink card numbers', () => {
  it('maps the 78 cards of the app both ways', () => {
    const ids = tarotDeck.map((c) => inkIdOf(c.id))
    expect(tarotDeck).toHaveLength(TAROT_DECK_SIZE)
    expect(new Set(ids).size).toBe(TAROT_DECK_SIZE)
    for (const c of tarotDeck) expect(cardIdOf(inkIdOf(c.id) as string)).toBe(c.id)
    for (const bad of [-1, 78, 1.5, NaN]) expect(inkIdOf(bad)).toBeNull()
    for (const bad of ['m22', 'w0', 'w15', 'w01', 'back', 'x1', ''])
      expect(cardIdOf(bad)).toBeNull()
  })
})

describe('every drawn card', () => {
  it('has a back and at least the first eleven', () => {
    expect(drawn).toContain('back')
    expect(faces.length).toBeGreaterThanOrEqual(11)
  })

  it.each(faces)('%s is one of the 78, and says who it is', async (id) => {
    const cardId = cardIdOf(id)
    expect(cardId).not.toBeNull()
    const card = await loadInkCard(id)
    expect(card?.id).toBe(id)
    // 파일 이름과 그림이 어긋나면 엉뚱한 카드를 읽게 된다.
    expect(card?.name).toBe(tarotDeck.find((c) => c.id === cardId)?.name)
    expect(card?.alt.en).toMatch(/[a-z]\.$/)
    expect(card?.alt.en).not.toMatch(hangul)
    expect(card?.alt.ko).toMatch(hangul)
  })

  it.each(faces)('%s has 3 to 5 spots, all inside the picture', async (id) => {
    const spots = Object.entries((await loadInkCard(id))?.spots ?? {})
    expect(spots.length).toBeGreaterThanOrEqual(3)
    expect(spots.length).toBeLessThanOrEqual(5)
    for (const [name, [cx, cy, rx, ry]] of spots) {
      expect(spotKey(name)).toBe(name)
      expect(Math.min(rx, ry)).toBeGreaterThanOrEqual(24)
      expect(cx - rx).toBeGreaterThanOrEqual(INK_WINDOW.x)
      expect(cy - ry).toBeGreaterThanOrEqual(INK_WINDOW.y)
      expect(cx + rx).toBeLessThanOrEqual(INK_WINDOW.x + INK_WINDOW.w)
      expect(cy + ry).toBeLessThanOrEqual(INK_WINDOW.y + INK_WINDOW.h)
    }
  })

  it.each(drawn)('%s can be printed, the same way every time', async (id) => {
    const card = await loadInkCard(id)
    if (!card) throw new Error(`${id} did not load`)
    const ops = bakeDrawing(card)
    expect(ops.length).toBe(card.ops.length)
    expect(JSON.stringify(bakeDrawing({ ...card }))).toBe(JSON.stringify(ops))
    expect(JSON.stringify(ops)).not.toMatch(/null|NaN/)
  })

  it.each(prints)('the small picture "%s" loads', async (id) => {
    const print = await loadInkPrint(id)
    expect(print?.alt.ko).toMatch(hangul)
    expect(print && bakeDrawing(print).length).toBeGreaterThan(3)
  })
})

describe('a card that is not drawn yet', () => {
  it('is null, so the screen shows today’s picture', async () => {
    const missing = tarotDeck.map((c) => inkIdOf(c.id)).find((id) => id && !drawn.includes(id))
    if (missing) expect(await loadInkCard(missing)).toBeNull()
    expect(await loadInkCardByNumber(99)).toBeNull()
    expect((await loadInkCardByNumber(0))?.id).toBe('m0')
  })
})

describe('red pencil', () => {
  it('finds a spot by name and nothing for a name it does not know', async () => {
    const fool = await loadInkCard('m0')
    if (!fool) throw new Error('m0 did not load')
    expect(findSpot(fool, ' Dog ')).toEqual(fool.spots.dog)
    for (const bad of ['dragon', '', 'constructor', '__proto__']) {
      expect(findSpot(fool, bad)).toBeNull()
    }
    expect(circlePath(fool.spots.dog)).toMatch(/^M[\d.\s-]/)
  })

  it('turns the spot with a reversed card', () => {
    const spot = [100, 200, 30, 40] as const
    expect(flipSpot(spot)).toEqual([INK_CARD_WIDTH - 100, INK_CARD_HEIGHT - 200, 30, 40])
    expect(flipSpot(flipSpot(spot))).toEqual(spot)
  })
})
