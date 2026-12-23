// @vitest-environment node
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DRAWINGS } from '../../../scripts/site/ink-art'
import { readSeats } from '@/lib/zodiacYear/table'
import { PICTURE_SIZE } from '@/lib/zodiacYear/tableLayout'
import { CROPS, pictureFonts, tablePicture } from '@/lib/zodiacYear/tablePicture'
import { YEAR_ANIMALS } from '@/lib/zodiacYear/types'

const asked: string[] = []
const realFetch = globalThis.fetch
beforeAll(() => {
  // The picture library reads one part of itself from a data: address. Everything else would be the network.
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith('data:')) {
      asked.push(url)
      throw new Error('no network in this test')
    }
    const [head, body] = [url.slice(5, url.indexOf(',')), url.slice(url.indexOf(',') + 1)]
    return new Response(
      new Uint8Array(
        head.endsWith(';base64')
          ? Buffer.from(body, 'base64')
          : Buffer.from(decodeURIComponent(body))
      ),
      { headers: { 'content-type': head.replace(/;base64$/, '') || 'application/octet-stream' } }
    )
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
})

async function draw(slug: string): Promise<Buffer> {
  const picture = new ImageResponse(tablePicture(slug ? readSeats(slug)! : []), {
    ...PICTURE_SIZE,
    fonts: pictureFonts(),
  })
  return Buffer.from(await picture.arrayBuffer())
}

/** How much red ink stands in one of the 16 places, from 0 to 1. */
async function redAt(png: Buffer, column: number, row: number): Promise<number> {
  const { data, info } = await sharp(png)
    .extract({ left: column * 300, top: Math.round(row * 157.5), width: 300, height: 157 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let red = 0
  for (let i = 0; i < data.length; i += 3) if (data[i] - data[i + 1] > 70) red++
  return red / (info.width * info.height)
}

describe('the picture of a table', () => {
  it('uses the same crops as the drawings on the site', () => {
    for (const animal of YEAR_ANIMALS) expect(CROPS[animal]).toEqual(DRAWINGS[animal].crop)
  })

  it('shows who is there and nobody else, without a network call', async () => {
    const png = await draw('ox-rabbit-snake')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    // Ox below, Rabbit and Snake at the left. The Horse beside the Snake is a shadow.
    expect(await redAt(png, 1, 3)).toBeGreaterThan(0.1)
    expect(await redAt(png, 0, 2)).toBeGreaterThan(0.1)
    expect(await redAt(png, 0, 0)).toBeGreaterThan(0.05)
    expect(await redAt(png, 1, 0)).toBe(0)
    expect(await redAt(png, 3, 2)).toBe(0)
    expect(asked).toEqual([])
  }, 30_000)

  it('of an empty table shows all twelve: one of them is yours', async () => {
    const png = await draw('')
    expect(await redAt(png, 1, 0)).toBeGreaterThan(0.03)
    expect(await redAt(png, 3, 2)).toBeGreaterThan(0.03)
  }, 30_000)

  it.each(['', 'rabbit', YEAR_ANIMALS.join('-'), 'ox-ox-ox-rabbit-rabbit-snake'])(
    'stays under 300 KB, or some chats leave it out: %s',
    async (slug) => {
      const png = await draw(slug)
      expect(png.length).toBeGreaterThan(40_000)
      expect(png.length).toBeLessThan(300_000)
    },
    30_000
  )
})
