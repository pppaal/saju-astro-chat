/** @vitest-environment node */
import path from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import {
  GROUND,
  groundBackground,
  groundOf,
  standsAtTheRight,
} from '@/lib/destiny/twoReports/drawingGround'
import { FACE_ART_SIZE, thingSrc, type ThingName } from '@/lib/destiny/twoReports/faceArt'

const THINGS = Object.keys(GROUND) as ThingName[]

/** From the top of one column of pixels: where the red of the ground begins, and the line above it. */
async function edgeAt(thing: ThingName, left: number) {
  const { height } = FACE_ART_SIZE
  const column = await sharp(path.join(process.cwd(), 'public', thingSrc(thing)))
    .extract({ left, top: 0, width: 1, height })
    .removeAlpha()
    .raw()
    .toBuffer()
  const at = (y: number) => [column[3 * y], column[3 * y + 1]]
  let red = height
  while (red > 0 && at(red - 1)[0] > 140 && at(red - 1)[1] < 110) red -= 1
  let line = red
  while (line > 0 && at(line - 1)[0] < 140) line -= 1
  return { line, red }
}

describe('the ground beside a drawing', () => {
  it.each(THINGS)('%s: goes on where the drawing ends', async (thing) => {
    const [left, right] = await Promise.all([
      edgeAt(thing, 2),
      edgeAt(thing, FACE_ART_SIZE.width - 3),
    ])
    for (const [seen, written] of [
      [left, GROUND[thing].left],
      [right, GROUND[thing].right],
    ]) {
      expect(Math.abs(seen.line - written.line)).toBeLessThanOrEqual(3)
      expect(Math.abs(seen.red - written.red)).toBeLessThanOrEqual(3)
    }
  })

  it('a face stands on the plain field', () => {
    const face = { kind: 'face', sign: 'aries', older: false, prop: 'nametag' } as const
    expect(groundOf(face)).toBeNull()
    expect(standsAtTheRight(face)).toBe(false)
  })

  it('every thing gets its own ground, and only the leash leaves the picture', () => {
    expect(groundOf({ kind: 'cups' })).toBe(GROUND.cups)
    expect(groundOf({ kind: 'desk' })).toBe(GROUND.desk)
    expect(groundOf({ kind: 'purse' })).toBe(GROUND.purse)
    expect(groundOf({ kind: 'clock' })).toBe(GROUND.clock)
    for (const place of ['older', 'friend', 'self', 'newer', 'nobody'] as const) {
      expect(groundOf({ kind: 'thing', place })).toBe(GROUND[place])
      expect(standsAtTheRight({ kind: 'thing', place })).toBe(place === 'self')
    }
    expect(groundBackground(GROUND.cups)).toContain('transparent 73.53%')
  })
})
