/**
 * The preview pictures behind /r links, drawn for real. What a picture says is read from the letters it asks the font
 * loader for.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShareLinkPayload } from '@/lib/tarot/shareLink'

const LIFE: ShareLinkPayload = {
  v: 1,
  kind: 'life',
  isKo: false,
  typeName: 'Late bloomer',
  rangeLabel: '1992–2076',
  headline: 'The real game starts at 58.',
  curve: [42, 48, 61, 66, 81, 66],
  axisLabels: ['1992', '2020', '2048', '2076'],
  markerIndex: 2,
  peakIndex: 4,
}
const REPORT: ShareLinkPayload = {
  v: 1,
  kind: 'report',
  isKo: false,
  emoji: '💧',
  typeName: 'Adaptive · easygoing Seer',
  oneLiner: 'You quietly fill the room you are in.',
  resonant: ['Money', 'Love'],
  clash: { category: 'Work', saju: 'sharp', astro: 'spreading' },
}
const rows: Record<string, ShareLinkPayload> = { life: LIFE, report: REPORT }

vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<typeof import('@/lib/tarot/shareLink')>()),
  getShareLink: async (token: string) => rows[token] ?? null,
}))
const loadOgFonts = vi.hoisted(() => vi.fn(async (..._texts: string[]) => []))
vi.mock('@/lib/share/ogFont', () => ({ loadOgFonts }))

import Picture from '@/app/r/[token]/opengraph-image'

const elsewhere = vi.fn(async () => {
  throw new Error('another host')
})

async function draw(token: string) {
  const picture = await Picture({ params: Promise.resolve({ token }) })
  const png = Buffer.from(await picture.arrayBuffer())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  return loadOgFonts.mock.calls[0].join(' ')
}

beforeEach(() => {
  loadOgFonts.mockClear()
  elsewhere.mockClear()
  vi.stubGlobal('fetch', elsewhere)
})

describe('preview pictures behind /r links', () => {
  it('a life curve shows ages, also when an older link holds years', async () => {
    const words = await draw('life')
    expect(words).toContain('Birth Age 28 Age 56 Age 84')
    expect(words).not.toMatch(/19\d\d|20\d\d/)
  })

  it('a report is drawn without asking another host for an emoji', async () => {
    const words = await draw('report')
    expect(words).not.toMatch(/\p{Emoji_Presentation}/u)
    expect(words).toContain('Split on Work')
    expect(elsewhere).not.toHaveBeenCalled()
  })

  it('a link that ran out says so and does not call itself a tarot reading', async () => {
    const words = await draw('gone')
    expect(words).toContain('We can’t open this shared link')
    expect(words).not.toMatch(/tarot reading|your own cards/i)
  })
})
