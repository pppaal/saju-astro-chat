/**
 * The pictures of the kinds of days in link previews.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'
import { DAY_GROUND, SIGN_EDGE, kindArt } from '@/lib/share/kindArt'

const pixels = async (src: string) =>
  sharp(Buffer.from(src.slice(src.indexOf(',') + 1), 'base64'))
    .raw()
    .toBuffer({ resolveWithObject: true })

describe('the picture of a kind of day for a link preview', () => {
  it('has every kind as PNG, clear around the drawing, on the ground of the mark', async () => {
    for (const kind of KIND_IDS) {
      const art = (await kindArt({ kind }, 'good', 200))!
      expect(art, kind).toMatchObject({ width: 200, height: 200, ground: DAY_GROUND.good })
      expect(art.src).toMatch(/^data:image\/png;base64,/)
      const { data, info } = await pixels(art.src)
      expect([info.width, info.height, info.channels]).toEqual([200, 200, 4])
      expect(data[3], kind).toBe(0)
    }
  })

  it('puts the cross or tick of a day on the empty ground, never on the drawing', async () => {
    for (const kind of KIND_IDS) {
      const half = async (state: 'good' | 'easy') => {
        const art = (await kindArt({ kind }, state, 'half'))!
        expect(art).toMatchObject({ width: 488, height: 630 })
        const { data, info } = await pixels(art.src)
        /** Every point that is printed, [x, y], in this part of the picture. */
        const printed = (from: number, to: number) => {
          const at: Array<[number, number]> = []
          for (let y = from; y < to; y++)
            for (let x = 0; x < info.width; x++)
              if (data[(y * info.width + x) * 4 + 3] > 8) at.push([x, y])
          return at
        }
        return { data, info, printed }
      }
      const [plain, signed] = [await half('good'), await half('easy')]
      // Nothing is drawn where the sign stands, and the sign stays above the first line of the drawing.
      const first = plain.printed(0, 630)[0][1]
      const sign = signed.printed(0, first)
      expect(sign.length, kind).toBeGreaterThan(1000)
      expect(Math.max(...sign.map(([, y]) => y)), kind).toBeLessThan(first)
      expect(Math.min(...sign.map(([x]) => x)), kind).toBeGreaterThan(300)
      // The middle of a cross is ink; a day to rest has a red tick, and its drawing is not faded.
      const alpha = (h: typeof plain) =>
        h
          .printed(first + 40, 630)
          .reduce((most, [x, y]) => Math.max(most, h.data[(y * 488 + x) * 4 + 3]), 0)
      if (kind === 'rest') expect(alpha(signed)).toBe(alpha(plain))
      else expect(alpha(signed), kind).toBeLessThan(140)
    }
  })

  it('has another file under 19, none for a sun without one kind', async () => {
    const [work, school] = [
      await kindArt({ kind: 'work' }, 'good', 90),
      await kindArt({ kind: 'work', young: true }, 'good', 90),
    ]
    expect(work!.src).not.toBe(school!.src)
    expect(await kindArt({ kind: 'any' }, 'good', 90)).toBeNull()
  })

  it('uses the colours of our pages', () => {
    const css = readFileSync(join(process.cwd(), 'src/components/site/tokens.css'), 'utf8')
    const token = (name: string) => css.match(new RegExp(`--site-${name}: (#[0-9a-f]{6})`))![1]
    for (const [state, colour] of Object.entries(DAY_GROUND))
      expect(token(`day-${state}`)).toBe(colour)
    expect(token('sheet')).toBe(SIGN_EDGE)
  })
})
