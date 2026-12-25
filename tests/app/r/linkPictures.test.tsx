/**
 * The picture a messenger shows for a shared link: one for every kind of link, also for the bare rows of
 * older links, always 1200 x 630 and without asking another company's server. A shared type has an emoji
 * in its row, and the old picture fetched that one from a public file server.
 *
 * @vitest-environment node
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShareLinkPayload } from '@/lib/tarot/shareLink'
import { BARE_ROWS, FRIENDS_ROW, KIND_ROWS, SHARED_ROWS } from './rows'

const rows: Record<string, ShareLinkPayload> = {
  ...SHARED_ROWS,
  ...BARE_ROWS,
  ...KIND_ROWS,
  friends: FRIENDS_ROW,
  'one-reversed': {
    ...SHARED_ROWS.tarot,
    cards: SHARED_ROWS.tarot.cards.slice(2),
  },
  'old-day': { ...SHARED_ROWS.day, mark: undefined, curve: [40, 60, 91, 30, 55], markerIndex: 2 },
}
vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<object>()),
  getShareLink: vi.fn(async (token: string) => rows[token] ?? null),
}))

import Picture from '@/app/r/[token]/opengraph-image'

const asked: string[] = []
const realFetch = globalThis.fetch
beforeAll(() => {
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith('data:')) {
      asked.push(url)
      throw new Error('network is off in this test')
    }
    const body = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
    return new Response(new Uint8Array(body))
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
})
beforeEach(() => void (asked.length = 0))

const draw = async (token: string) => {
  const res = await Picture({ params: Promise.resolve({ token }) })
  const png = Buffer.from(await res.arrayBuffer())
  // LINK_PICTURES=/some/folder writes them down to look at.
  const folder = process.env.LINK_PICTURES
  if (folder) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(`${folder}/${token}.png`, png)
  }
  return png
}

describe('the picture of a shared link', () => {
  it.each([...Object.keys(rows), 'gone'])(
    '%s: 1200 x 630, made without the network',
    async (token) => {
      const png = await draw(token)
      expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
      // An empty sheet of paper has far fewer bytes.
      expect(png.length).toBeGreaterThan(60_000)
      expect(asked).toEqual([])
    }
  )

  it('a day with a kind brings the drawing of that kind, on the ground of its mark', async () => {
    const [sun, cloud, plain] = await Promise.all(['kind-day', 'kind-cloud', 'day'].map(draw))
    expect(sun.equals(cloud)).toBe(false)
    expect(sun.equals(plain)).toBe(false)
    // The files are read on request, so the build has to bring them along (next.config.ts).
    const { outputFileTracingIncludes: files } = (await import('../../../next.config')).default as {
      outputFileTracingIncludes: Record<string, string[]>
    }
    expect(files['/opengraph-image']).toContain('./public/ink/kinds/v1/*-small.webp')
  })

  it('a name in another script fetches its letters, and the picture comes even without them', async () => {
    rows.korean = { ...SHARED_ROWS.compatibility, nameA: '지우' }
    const png = await draw('korean')
    expect(png.length).toBeGreaterThan(60_000)
    expect(asked.length).toBeGreaterThan(0)
    for (const url of asked) expect(new URL(url).hostname).toBe('fonts.googleapis.com')
  })
})
