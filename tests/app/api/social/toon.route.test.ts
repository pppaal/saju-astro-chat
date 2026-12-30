/**
 * GET /api/social/toon/[date]/[id]/[part] — public pictures of stored comics, and nothing else.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'

vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn(async () => ({ allowed: true })) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock(
  '@/lib/cache/redis-cache',
  async () => (await import('../../../lib/social/toon-pipeline/fixture')).cacheMock
)
vi.mock('@/lib/social/toon/pipeline/seams', async () => {
  const f = await import('../../../lib/social/toon-pipeline/fixture')
  return { loadStage: async () => f.stage, loadStarter: async () => f.starter }
})

import { GET } from '@/app/api/social/toon/[date]/[id]/[part]/route'
import { rateLimit } from '@/lib/rateLimit'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import { toonPictureUrls } from '@/lib/social/toon/pipeline/urls'
import type { SocialPostDraft } from '@/lib/social/types'
import { comic, putDrafts, resetFixture, stage } from '../../../lib/social/toon-pipeline/fixture'

const DATE = '2027-01-20'
let draft: SocialPostDraft

const get = (date: string, id: string, part: string) =>
  GET(new Request(`http://localhost/api/social/toon/${date}/${id}/${part}`), {
    params: Promise.resolve({ date, id, part }),
  })

beforeEach(() => {
  resetFixture()
  vi.mocked(rateLimit).mockResolvedValue({ allowed: true } as never)
  draft = buildToonDraft({
    date: DATE,
    on: 'instagram',
    series: 'sky',
    post: comic('sky', 9),
    pictures: 3,
    source: 'writer',
    now: new Date(0),
  })
  putDrafts(DATE, [draft])
})

describe('GET /api/social/toon', () => {
  it('gives every picture as JPEG, kept for a day', async () => {
    const addresses = toonPictureUrls({ date: DATE, id: draft.id, pictures: 3 })
    for (const [i, address] of addresses.entries()) {
      const [date, id, part] = address.split('/').slice(-3)
      const res = await get(date, id, part)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/jpeg')
      expect(res.headers.get('cache-control')).toBe('public, max-age=86400, s-maxage=86400')
      expect(stage.renderToonPicture.mock.lastCall?.slice(1)).toEqual([i, { format: 'jpg' }])
    }
  })

  it('the Story picture is the first one on a 9:16 sheet', async () => {
    const jpg = await sharp({
      create: { width: 108, height: 135, channels: 3, background: '#c33' },
    })
      .jpeg()
      .toBuffer()
    stage.renderToonPicture.mockResolvedValue(jpg)
    const res = await get(DATE, draft.id, 'story')
    const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata()
    expect(meta).toMatchObject({ format: 'jpeg', width: 1080, height: 1920 })
  })

  it('above and below the Story picture is plain paper, also when the cover ends in something dark', async () => {
    // a name written on a dark strip that touches the lower edge
    const strip = await sharp({
      create: { width: 60, height: 20, channels: 3, background: '#1e1a16' },
    })
      .png()
      .toBuffer()
    const jpg = await sharp({
      create: { width: 108, height: 135, channels: 3, background: '#e6b84c' },
    })
      .composite([{ input: strip, left: 20, top: 115 }])
      .jpeg()
      .toBuffer()
    stage.renderToonPicture.mockResolvedValue(jpg)
    const res = await get(DATE, draft.id, 'story')
    const story = Buffer.from(await res.arrayBuffer())
    for (const top of [0, 1920 - 270]) {
      const part = await sharp(story)
        .extract({ left: 0, top, width: 1080, height: 270 })
        .png()
        .toBuffer()
      const { channels } = await sharp(part).stats()
      for (const c of channels.slice(0, 3)) {
        expect(c.min).toBeGreaterThan(220)
        expect(c.max - c.min).toBeLessThan(6)
      }
    }
  })

  it.each([
    ['a picture that does not exist', DATE, null, '3'],
    ['a strange part', DATE, null, '../0'],
    ['a part with a sign', DATE, null, '-1'],
    ['another day', '2027-01-21', null, '0'],
    ['no date', 'today', null, '0'],
    ['a wrong id', DATE, '00000000-0000-4000-8000-000000000000', '0'],
    ['no id', DATE, 'x', '0'],
  ])('404 for %s, and nothing is drawn', async (_n, date, id, part) => {
    const res = await get(date, id ?? draft.id, part)
    expect(res.status).toBe(404)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.text()).toBe('Not found')
    expect(stage.renderToonPicture).not.toHaveBeenCalled()
  })

  it('404 for a draft that is no comic', async () => {
    const { toon: _toon, ...old } = draft
    putDrafts(DATE, [old])
    expect((await get(DATE, draft.id, '0')).status).toBe(404)
  })

  it('a failed drawing is not cached and tells nothing', async () => {
    stage.renderToonPicture.mockRejectedValue(new Error('secret path'))
    const res = await get(DATE, draft.id, '0')
    expect(res.status).toBe(500)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.text()).not.toContain('secret')
  })

  it('429 above the limit, before any work', async () => {
    vi.mocked(rateLimit).mockResolvedValue({ allowed: false } as never)
    expect((await get(DATE, draft.id, '0')).status).toBe(429)
    expect(stage.renderToonPicture).not.toHaveBeenCalled()
  })
})
