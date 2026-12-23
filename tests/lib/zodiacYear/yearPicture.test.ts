// @vitest-environment node
/** The pictures behind the links to the yearly pages: a real PNG of the right size, small enough for every chat. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { yearPicture } from '@/lib/zodiacYear/yearPicture'

/** WhatsApp shows no picture above 300 KB. */
const LIMIT = 300 * 1024

beforeAll(() => {
  // The picture library reads one part of itself from a data: address. Everything else would be the network.
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input)
    const comma = url.indexOf(',')
    const [head, body] = [url.slice(0, comma), url.slice(comma + 1)]
    if (!head.startsWith('data:')) throw new Error(`No network in this test: ${url}`)
    const bytes = head.endsWith(';base64') ? Buffer.from(body, 'base64') : decodeURIComponent(body)
    return new Response(Buffer.from(bytes), { headers: { 'content-type': 'application/wasm' } })
  })
})
afterAll(() => vi.unstubAllGlobals())

describe('the picture behind a link', () => {
  it.each(['hub', 'rabbit', 'monkey'] as const)('%s', async (page) => {
    const answer = await yearPicture(page, 2027)
    expect(answer.headers.get('content-type')).toBe('image/png')
    expect(answer.headers.get('cache-control')).toContain('immutable')
    const png = Buffer.from(await answer.arrayBuffer())
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect(png.byteLength).toBeLessThan(LIMIT)
  })

  it('is drawn once and handed out again whole', async () => {
    const answers = [await yearPicture('goat', 2027), await yearPicture('goat', 2027)]
    const [first, second] = await Promise.all(answers.map((answer) => answer.arrayBuffer()))
    expect(first.byteLength).toBeGreaterThan(20_000)
    expect(second.byteLength).toBe(first.byteLength)
  })
})
