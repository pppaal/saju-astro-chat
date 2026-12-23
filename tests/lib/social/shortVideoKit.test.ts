/**
 * 숏폼 키트 — 초안 → 영상 계획(저장 비트 → 결정론 비트 → Ken Burns) · 목록 정렬 · 즉석 렌더.
 * ffmpeg·네트워크·Redis 없음(video.ts 렌더 본체와 draftStore 는 모킹).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { SocialPostDraft } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  getDrafts: vi.fn(),
  kineticMp4: vi.fn(),
  cardMp4: vi.fn(),
}))

vi.mock('@/lib/social/draftStore', () => ({ getDrafts: h.getDrafts, updateDraft: vi.fn() }))
vi.mock('@/lib/social/video', () => ({
  renderKineticReelMp4: h.kineticMp4,
  renderCardReelMp4: h.cardMp4,
  renderKineticReel: vi.fn(),
  renderCardReel: vi.fn(),
  isVideoConfigured: () => false,
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import {
  blobDownloadUrl,
  deriveBeats,
  kitItemsFromDrafts,
  loadShortVideoKit,
  planShortVideo,
  renderShortVideo,
  SHORT_VIDEO_CTA,
} from '@/lib/social/shortVideoKit'
import {
  BEAT_MAX_WORDS,
  BEATS_MAX,
  BEATS_MIN,
  CAROUSEL_CTA_HEADING,
  REEL_SECONDS_MAX,
  REEL_SECONDS_MIN,
  textProblem,
  validateBeats,
} from '@/lib/social/visuals'

const BASE = 'https://destinypal.com'

function draft(id: string, o: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id,
    date: '2026-12-10',
    locale: 'en',
    category: 'saju',
    cardName: 'Water-Rat day',
    cardImage: '/api/social/card?v=saju&t=Water-Rat%20day&h=hook&lang=en&g=%E5%A3%AC%E5%AD%90',
    isReversed: false,
    hook: 'A Water-Rat day rewards quiet planning',
    variants: [
      {
        platform: 'instagram',
        caption:
          'Water days in saju favor listening over pushing. Rat is the first of the twelve branches. It marks the start of a new cycle. Free reading — link in bio',
        hashtags: ['#saju'],
      },
    ],
    status: 'approved',
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
    ...o,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('deriveBeats (deterministic, no LLM)', () => {
  it('hook → caption sentences → CTA, 4-6 beats, ≤ 8 words each, 8-12 s total', () => {
    const beats = deriveBeats(draft('a'))
    expect(beats).not.toBeNull()
    const b = beats!
    expect(b.length).toBeGreaterThanOrEqual(BEATS_MIN)
    expect(b.length).toBeLessThanOrEqual(BEATS_MAX)
    expect(b[0].text).toBe('A Water-Rat day rewards quiet planning')
    expect(b[b.length - 1].text).toBe(SHORT_VIDEO_CTA)
    for (const beat of b) {
      expect(beat.text.split(' ').filter(Boolean).length).toBeLessThanOrEqual(BEAT_MAX_WORDS)
      expect(beat.text).not.toMatch(/https?:|#/)
    }
    const total = b.reduce((a, x) => a + x.seconds, 0)
    expect(total).toBeGreaterThanOrEqual(REEL_SECONDS_MIN - 0.01)
    expect(total).toBeLessThanOrEqual(REEL_SECONDS_MAX + 0.01)
    expect(deriveBeats(draft('a'))).toEqual(b)
  })

  it('skips sentences that break the visual text rules (brand, URL) instead of failing', () => {
    const beats = deriveBeats(
      draft('b', {
        variants: [
          {
            platform: 'instagram',
            caption:
              'Water days favor listening. Seen it on TikTok? Visit destinypal.com today. Rat opens the twelve branches. It marks a new cycle.',
            hashtags: [],
          },
        ],
      })
    )!
    const texts = beats.map((x) => x.text).join(' | ')
    expect(texts).not.toMatch(/tiktok/i)
    expect(texts.replace(SHORT_VIDEO_CTA, '')).not.toMatch(/destinypal\.com/i)
    expect(texts).toContain('Rat opens the twelve branches')
  })

  it('ends on an address one can type (a small TikTok account has no profile link), shown longest', () => {
    expect(SHORT_VIDEO_CTA).toBe('free reading — destinypal.com/free')
    // The rule against addresses stays as it is. Only this fixed line of ours is let through.
    expect(textProblem(SHORT_VIDEO_CTA)).toBe('url')
    const b = deriveBeats(draft('cta'))!
    const cta = b[b.length - 1]
    expect(cta.text).toBe(SHORT_VIDEO_CTA)
    for (const beat of b.slice(0, -1)) expect(cta.seconds).toBeGreaterThan(beat.seconds)
    expect(cta.seconds).toBeGreaterThanOrEqual(2.2)
  })

  it('strips emoji leftovers (VS16, ZWJ, skin tone) instead of drawing them on a frame', () => {
    const b = deriveBeats(draft('emoji', { hook: 'Rest today ❤️' }))!
    expect(b[0].text).toBe('Rest today')
    expect(b[0].text).not.toMatch(/[\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]/u)
    const zwj = deriveBeats(draft('zwj', { hook: 'Quiet planning wins 👩‍💻 today' }))!
    expect(zwj[0].text).toBe('Quiet planning wins today')
    const tone = deriveBeats(draft('tone', { hook: 'Wave hello 👋🏽 to the Rat' }))!
    expect(tone[0].text).toBe('Wave hello to the Rat')
  })

  it('does not split after abbreviations or initials (no one-word "Mr." frame)', () => {
    const b = deriveBeats(draft('abbr', { hook: 'Mr. Rat says hi' }))!
    expect(b[0].text).toBe('Mr. Rat says hi')
    expect(b.map((x) => x.text)).not.toContain('Mr.')
    const caption = deriveBeats(
      draft('abbr2', {
        variants: [
          {
            platform: 'instagram',
            caption:
              'Water days favor listening, e.g. a slow walk. Rat opens the twelve branches. It marks a new cycle.',
            hashtags: [],
          },
        ],
      })
    )!
    const texts = caption.map((x) => x.text)
    expect(texts).not.toContain('Water days favor listening, e.g.')
    expect(texts).toContain('Water days favor listening, e.g. a slow walk.')
  })

  it('keeps the original clause separator when a long line is split (a colon stays a colon)', () => {
    const b = deriveBeats(
      draft('colon', { hook: 'Water-Rat day: listen first, then act on what you hear today' })
    )!
    expect(b[0].text).toBe('Water-Rat day: listen first')
    expect(b[1].text).toBe('then act on what you hear today')
    const dash = deriveBeats(
      draft('dash', { hook: 'Water-Rat day — listen first, then act on what you hear today' })
    )!
    expect(dash[0].text).toBe('Water-Rat day — listen first')
    const semi = deriveBeats(
      draft('semi', { hook: 'Slow down today; listen first, then act on what you hear' })
    )!
    expect(semi[0].text).toBe('Slow down today; listen first')
  })

  it('returns null when there is not enough clean text for 4 beats', () => {
    expect(
      deriveBeats(
        draft('c', { variants: [{ platform: 'instagram', caption: 'Short.', hashtags: [] }] })
      )
    ).toBeNull()
    // 후크가 8단어 안으로 안 나뉘면(쉼표 없는 긴 후크) 결정론 비트를 포기한다.
    expect(
      deriveBeats(draft('d', { hook: 'one two three four five six seven eight nine ten eleven' }))
    ).toBeNull()
  })
})

describe('planShortVideo', () => {
  it('prefers stored, validated beats', () => {
    const beats = [
      { text: 'Your 2027 starts at Ipchun', seconds: 2 },
      { text: 'Feb 4 in Korea', seconds: 2 },
      { text: 'Not on January 1', seconds: 2 },
      { text: CAROUSEL_CTA_HEADING, seconds: 2 },
    ]
    const plan = planShortVideo(draft('e', { beats }))
    expect(plan).toMatchObject({ kind: 'kinetic', beatsSource: 'draft' })
  })

  it('swaps the stored IG CTA ("link in bio") for our address and makes it the longest line', () => {
    const beats = [
      { text: 'Your 2027 starts at Ipchun', seconds: 2.2 },
      { text: 'Feb 4 in Korea', seconds: 2 },
      { text: 'Not on January 1', seconds: 2 },
      { text: CAROUSEL_CTA_HEADING, seconds: 1.6 },
    ]
    const plan = planShortVideo(draft('e2', { beats }))
    if (plan.kind !== 'kinetic') throw new Error('expected kinetic')
    expect(plan.beats.map((b) => b.text)).toEqual([
      'Your 2027 starts at Ipchun',
      'Feb 4 in Korea',
      'Not on January 1',
      SHORT_VIDEO_CTA,
    ])
    const cta = plan.beats[3].seconds
    for (const b of plan.beats.slice(0, 3)) expect(cta).toBeGreaterThan(b.seconds)
    const total = plan.beats.reduce((sum, b) => sum + b.seconds, 0)
    expect(total).toBeGreaterThanOrEqual(8)
    expect(total).toBeLessThanOrEqual(12)
  })

  it('leaves stored beats without a CTA as they are', () => {
    const beats = [
      { text: 'Your 2027 starts at Ipchun', seconds: 2 },
      { text: 'Feb 4 in Korea', seconds: 2 },
      { text: 'Not on January 1', seconds: 2 },
      { text: 'Fire Goat year begins', seconds: 2 },
    ]
    const plan = planShortVideo(draft('e3', { beats }))
    if (plan.kind !== 'kinetic') throw new Error('expected kinetic')
    expect(plan.beats).toEqual(beats)
  })

  it('derives beats when none are stored, else falls back to the card (Ken Burns)', () => {
    expect(planShortVideo(draft('f'))).toMatchObject({ kind: 'kinetic', beatsSource: 'derived' })
    const noText = draft('g', {
      variants: [{ platform: 'instagram', caption: 'Short.', hashtags: [] }],
    })
    expect(planShortVideo(noText)).toEqual({ kind: 'kenburns' })
    expect(planShortVideo({ ...noText, cardImage: '' })).toEqual({ kind: 'none' })
  })
})

describe('kitItemsFromDrafts', () => {
  it('lists English, non-rejected drafts; stored videos first, then IG judge score', () => {
    const items = kitItemsFromDrafts([
      draft('low', { judge: { instagram: 3, threads: 3, candidates: 1 } }),
      draft('rej', { status: 'rejected' }),
      draft('ko', { locale: 'ko' }),
      draft('high', { judge: { instagram: 9, threads: 9, candidates: 1 } }),
      draft('vid', {
        videoUrl:
          'https://abc.public.blob.vercel-storage.com/social/reel/2026-12-10-vid-kinetic.mp4',
        videoKind: 'kinetic',
      }),
    ])
    expect(items.map((i) => i.draftId)).toEqual(['vid', 'high', 'low'])
    expect(items[0].storedVideo).toEqual({
      url: 'https://abc.public.blob.vercel-storage.com/social/reel/2026-12-10-vid-kinetic.mp4',
      downloadUrl:
        'https://abc.public.blob.vercel-storage.com/social/reel/2026-12-10-vid-kinetic.mp4?download=1',
      kind: 'kinetic',
    })
    expect(items[1].renderKind).toBe('kinetic')
    expect(items[1].fileName).toMatch(/^destinypal-2026-12-10-saju-a-high\.mp4$/)
    expect(items[1].copy.tiktokCaption.endsWith('free reading: destinypal.com/free')).toBe(true)
  })

  it('loadShortVideoKit reads that date from the draft store', async () => {
    h.getDrafts.mockResolvedValue([draft('x')])
    const items = await loadShortVideoKit('2026-12-09')
    expect(h.getDrafts).toHaveBeenCalledWith('2026-12-09')
    expect(items).toHaveLength(1)
  })
})

describe('blobDownloadUrl', () => {
  it('adds download=1 only for Vercel Blob URLs', () => {
    expect(blobDownloadUrl('https://x.public.blob.vercel-storage.com/a.mp4')).toBe(
      'https://x.public.blob.vercel-storage.com/a.mp4?download=1'
    )
    expect(blobDownloadUrl('https://example.org/a.mp4')).toBe('https://example.org/a.mp4')
    expect(blobDownloadUrl('not a url')).toBe('not a url')
  })
})

describe('renderShortVideo', () => {
  const far = () => Date.now() + 200_000

  it('renders the kinetic reel from absolute beat-frame URLs (card look carried over)', async () => {
    h.kineticMp4.mockResolvedValue(Buffer.from('mp4'))
    const out = await renderShortVideo(draft('k'), { deadlineMs: far(), baseUrl: BASE })
    expect(out).toEqual({ mp4: Buffer.from('mp4'), kind: 'kinetic' })
    const arg = h.kineticMp4.mock.calls[0][0]
    expect(arg.frameUrls.length).toBe(arg.seconds.length)
    for (const u of arg.frameUrls) {
      expect(u.startsWith(`${BASE}/api/social/card?s=beat&v=saju`)).toBe(true)
      expect(u).toContain('g=%E5%A3%AC%E5%AD%90')
    }
    expect(arg.timeoutMs).toBeLessThanOrEqual(120_000)
    expect(h.cardMp4).not.toHaveBeenCalled()
  })

  it('falls back to the Ken Burns card reel when the kinetic render fails', async () => {
    h.kineticMp4.mockResolvedValue(null)
    h.cardMp4.mockResolvedValue(Buffer.from('kb'))
    const out = await renderShortVideo(draft('k2'), { deadlineMs: far(), baseUrl: BASE })
    expect(out).toEqual({ mp4: Buffer.from('kb'), kind: 'kenburns' })
    const arg = h.cardMp4.mock.calls[0][0]
    expect(arg.cardImageUrl.startsWith(`${BASE}/api/social/card?`)).toBe(true)
    expect(arg.cardImageUrl).toContain('fmt=jpg')
    expect(arg.timeoutMs).toBeLessThanOrEqual(90_000)
  })

  it('maps tarot WebP art to the branded card for Ken Burns', async () => {
    h.cardMp4.mockResolvedValue(Buffer.from('kb'))
    const tarot = draft('t', {
      category: 'tarot',
      cardName: 'The Star',
      cardImage: '/images/tarot/major/17.webp',
      variants: [{ platform: 'instagram', caption: 'Short.', hashtags: [] }],
    })
    await renderShortVideo(tarot, { deadlineMs: far(), baseUrl: BASE })
    expect(h.kineticMp4).not.toHaveBeenCalled()
    expect(h.cardMp4.mock.calls[0][0].cardImageUrl).toMatch(
      /^https:\/\/destinypal\.com\/api\/social\/card\?v=tarot&t=The\+Star/
    )
  })

  it('does not start a render without time left', async () => {
    const out = await renderShortVideo(draft('late'), {
      deadlineMs: Date.now() + 5_000,
      baseUrl: BASE,
    })
    expect(out).toBeNull()
    expect(h.kineticMp4).not.toHaveBeenCalled()
    expect(h.cardMp4).not.toHaveBeenCalled()
  })
})
