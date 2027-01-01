// The real writer checks and the real stage behind the pipeline: the writer's own finished examples go in as
// its answer (no model call), and stored drafts with real pictures come out.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import sharp from 'sharp'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/toon/pipeline/writerSeam', async () => {
  const writer = await import('@/lib/social/toon/writer')
  const { TOON_EXAMPLES } = await import('@/lib/social/toon/writer/examples')
  const { altTextOf, igCaptionOf, toonTags } = await import('@/lib/social/toon/writer/captions')
  const used = new Set<unknown>()
  const writeToonPost: typeof writer.writeToonPost = async ({ date, series }, opts) => {
    const e = TOON_EXAMPLES.find(
      (x) => x.script.series === series && !used.has(x) && !opts?.extraProblems?.(x.script).length
    )
    if (!e) return null
    used.add(e)
    return {
      script: e.script,
      igCaption: igCaptionOf(e.fact, date, series),
      threadsText: e.threads,
      tags: toonTags(e.script, date),
      altText: altTextOf(e.script),
    }
  }
  return { loadWriter: async () => ({ ...writer, writeToonPost }) }
})
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: 'full', reason: 'ok' })),
}))

import { fillToonDay } from '@/lib/social/toon/pipeline/make'
import { toonPictureJpeg } from '@/lib/social/toon/pipeline/picture'
import { TOON_SERIES } from '@/lib/social/toon/types'
import { drafts, resetFixture } from './fixture'

const DATE = '2027-01-20'

beforeEach(() => {
  resetFixture()
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-04')
})
afterEach(() => vi.unstubAllEnvs())

it('three real comics for Instagram, every picture 1080 x 1350', async () => {
  const report = await fillToonDay(DATE, { deadlineMs: Date.now() + 300_000 })
  const ig = drafts(DATE).filter((d) => d.toon?.on === 'instagram')
  expect(ig.map((d) => d.toon?.series).sort(), JSON.stringify(report.reasons)).toEqual(
    [...TOON_SERIES].sort()
  )
  for (const d of ig) {
    expect(d.variants[0].hashtags.every((t) => /^#[a-z0-9]+$/.test(t))).toBe(true)
    for (let i = 0; i < d.toon!.pictures; i++) {
      const jpg = await toonPictureJpeg(DATE, d.id, String(i))
      expect(await sharp(jpg!).metadata()).toMatchObject({
        format: 'jpeg',
        width: 1080,
        height: 1350,
      })
    }
  }
}, 120_000)
