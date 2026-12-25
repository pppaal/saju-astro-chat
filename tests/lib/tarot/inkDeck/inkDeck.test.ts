import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tarotDeck } from '@/lib/tarot/data'
import { cardIdOf, inkIdOf, TAROT_DECK_SIZE } from '@/lib/tarot/inkDeck/ids'
import { loadInkCard, loadInkCardByNumber } from '@/lib/tarot/inkDeck/load'
import { bakeDrawing } from '@/lib/tarot/inkDeck/ops'
import {
  circlePath,
  findSpot,
  flipSpot,
  spotFor,
  spotKey,
  spotNamedIn,
} from '@/lib/tarot/inkDeck/spots'
import {
  INK_CARD_HEIGHT,
  INK_CARD_WIDTH,
  INK_WINDOW,
  type InkCardId,
} from '@/lib/tarot/inkDeck/types'

const FOLDER = join(process.cwd(), 'src/lib/tarot/inkDeck')
const idsIn = (folder: string) =>
  readdirSync(join(FOLDER, folder)).map((f) => f.replace(/\.ts$/, ''))
const drawn = idsIn('cards') as InkCardId[]
const faces = drawn.filter((id) => id !== 'back')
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
  it('is there: 78 faces and one back', () => {
    expect(drawn).toContain('back')
    expect(new Set(faces.map(cardIdOf)).size).toBe(TAROT_DECK_SIZE)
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
    // 손떨림을 바꾸는 줄은 찍을 것이 없다.
    expect(ops.length).toBe(card.ops.filter((line) => !line.startsWith('tremor ')).length)
    expect(JSON.stringify(bakeDrawing({ ...card }))).toBe(JSON.stringify(ops))
    expect(JSON.stringify(ops)).not.toMatch(/null|NaN/)
  })
})

describe('a card that is not drawn yet', () => {
  it('is null, so the screen shows today’s picture', async () => {
    expect(await loadInkCard('m22' as InkCardId)).toBeNull()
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

  it('finds the detail a sentence is about, and leaves the reader’s own words alone', async () => {
    const hermit = await loadInkCard('m9')
    if (!hermit) throw new Error('m9 did not load')
    const named = (text: string) => spotNamedIn(hermit, text)
    expect(named('Look at his staff again. The light can wait.')).toBe('staff')
    expect(named('The Hermit’s Light is small.')).toBe('light')
    expect(named('He is staffed, and it feels lighter.')).toBeNull()
    expect(named('')).toBeNull()
    const spots = { hand: hermit.spots.staff, 'left-horse': hermit.spots.light }
    expect(spotNamedIn({ spots }, 'On the other hand, it’s in your hand now.')).toBeNull()
    expect(spotNamedIn({ spots }, 'On the other hand, his hand is open.')).toBe('hand')
    expect(spotNamedIn({ spots }, 'The left horse pulls away.')).toBe('left-horse')
  })

  // 첫 줄은 실제 답에서 나온 어긋남. 얼굴에 동그라미가 그려지고 말은 해를 가리켰다.
  it.each([
    ['w10', 'face', 'a low red sun', 'light'],
    ['m0', 'face', 'looking up at the sun', 'face'],
    ['w10', 'face', 'sun right in front of his face', 'face'],
    ['w10', 'arms', 'that bent back', 'arms'],
    ['m18', 'Dog and wolf', 'both of them howling', 'dog-and-wolf'],
    ['m18', 'moon', 'the light on the moon', 'light'],
    ['m18', 'dragon', 'something green', null],
    ['m12', 'light', '머리 둘레가 환해요', 'light'],
    ['m12', 'face', '눈을 감은 얼굴', 'face'],
    ['c2', 'cups', '컵이 거꾸로 놓였어요', 'cups'],
    ['p4', 'crown', 'the coin sitting on his head', 'crown'],
    // 실제 답에서 나온 것. 그림을 가리키지 않는 말에 동그라미가 그려졌다.
    ['w10', 'house', 'He’s close to setting it all down', null],
    ['w10', 'face', 'your eyes stay on the ground', null],
    ['m12', 'face', '손님도 눈을 감고 있죠', null],
    ['p8', 'coins', '요즘 마음이 자꾸 바뀌어요', null],
  ] as const)('%s, %s: "%s" goes to %s', async (id, spot, words, there) => {
    const card = await loadInkCard(id)
    if (!card) throw new Error(`${id} did not load`)
    expect(spotFor(card, { spot, words })).toBe(there)
  })

  it('turns the spot with a reversed card', () => {
    const spot = [100, 200, 30, 40] as const
    expect(flipSpot(spot)).toEqual([INK_CARD_WIDTH - 100, INK_CARD_HEIGHT - 200, 30, 40])
    expect(flipSpot(flipSpot(spot))).toEqual(spot)
  })
})
