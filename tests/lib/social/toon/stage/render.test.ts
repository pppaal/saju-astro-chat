// @vitest-environment node
// Real pictures of every format: the right size, not empty, small enough to post.
import { describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { renderToonPicture, toonPictureCount } from '@/lib/social/toon/stage'
import { TOON_FORMATS } from '@/lib/social/toon/types'
import { TOON_EXAMPLES } from '@/lib/social/toon/writer/examples'

const NOW = new Date('2027-01-05T12:00:00Z')

describe('pictures', () => {
  it.each(TOON_FORMATS)(
    'prints %s',
    async (format) => {
      const script = TOON_EXAMPLES.find((e) => e.script.format === format)?.script
      if (!script) throw new Error(`no example for ${format}`)
      const last = toonPictureCount(script) - 1
      const start = Date.now()
      for (const index of new Set([0, last])) {
        const jpg = await renderToonPicture(script, index, { now: NOW })
        const meta = await sharp(jpg).metadata()
        expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1350])
        expect(jpg.length).toBeLessThan(1_500_000)
        const { channels } = await sharp(jpg).stats()
        expect(Math.max(...channels.map((c) => c.stdev))).toBeGreaterThan(25)
      }
      // a real picture card is used, not the drawn stand-in
      expect(logger.warn).not.toHaveBeenCalled()
      expect(Date.now() - start).toBeLessThan(20_000)
    },
    40_000
  )

  it('can print PNG', async () => {
    const png = await renderToonPicture(TOON_EXAMPLES[0].script, 0, { now: NOW, format: 'png' })
    expect((await sharp(png).metadata()).format).toBe('png')
  }, 40_000)
})
