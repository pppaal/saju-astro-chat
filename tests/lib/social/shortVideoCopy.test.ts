/**
 * 숏폼 키트 문구(틱톡 캡션·쇼츠 제목/설명) — 저장된 초안 텍스트에서 결정론으로 만든다.
 * 길이 상한 · 해시태그 3~5개 · 금지어/참여 유도/링크 없음 · 마지막 줄 고정 문구.
 */

import { describe, it, expect } from 'vitest'
import { bioLocation } from '@/lib/social/bioTarget'
import type { SocialPostDraft } from '@/lib/social/types'
import {
  SHORTS_CTA_LINE,
  SHORTS_TAG,
  SHORTS_TITLE_MAX,
  SHORT_BODY_MAX,
  SHORT_VIDEO_BIO_PLATFORMS,
  TIKTOK_CAPTION_MAX,
  TIKTOK_CTA_LINE,
  TIKTOK_HASHTAGS_MAX,
  TIKTOK_HASHTAGS_MIN,
  buildShortVideoCopy,
  buildShortVideoCopyFromText,
  cleanShortBody,
  shortCopyProblems,
  shortVideoBioLink,
  shortVideoHashtags,
} from '@/lib/social/shortVideoCopy'

const len = (s: string) => Array.from(s).length
const tagsIn = (s: string) => s.match(/#[\p{L}\p{N}_]+/gu) ?? []

function draft(o: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id: 'd-1',
    date: '2026-12-10',
    locale: 'en',
    category: 'saju',
    cardName: 'Water-Rat day',
    cardImage: '/api/social/card?v=saju&t=x&h=y&lang=en',
    isReversed: false,
    hook: 'A Water-Rat day rewards quiet planning',
    variants: [
      {
        platform: 'instagram',
        caption:
          'A Water-Rat day rewards quiet planning.\n\nWater days in saju favor listening over pushing. Save this for later. Tag a friend who plans everything!\n\nFree compatibility check, no sign-up — link in bio',
        hashtags: [
          '#koreanastrology',
          '#saju',
          '#astrology',
          '#dailyhoroscope',
          '#waterrat',
          '#extra',
        ],
      },
      { platform: 'threads', caption: 'threads text', hashtags: [] },
      {
        platform: 'youtube',
        caption: 'Why Water-Rat days reward quiet planning',
        script: 'script with https://destinypal.com/free (free, no sign-up)',
        hashtags: ['#Shorts'],
      },
    ],
    status: 'approved',
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
    ...o,
  }
}

describe('buildShortVideoCopy — TikTok caption', () => {
  it('ends with the fixed CTA line, stays under 2,200 chars and carries 3-5 hashtags', () => {
    const c = buildShortVideoCopy(draft())
    expect(c.tiktokCaption.endsWith(TIKTOK_CTA_LINE)).toBe(true)
    expect(TIKTOK_CTA_LINE).toBe('free reading: link in bio')
    expect(len(c.tiktokCaption)).toBeLessThanOrEqual(TIKTOK_CAPTION_MAX)
    const tags = tagsIn(c.tiktokCaption)
    expect(tags.length).toBeGreaterThanOrEqual(TIKTOK_HASHTAGS_MIN)
    expect(tags.length).toBeLessThanOrEqual(TIKTOK_HASHTAGS_MAX)
    expect(tags).toEqual(c.hashtags)
  })

  it('drops engagement bait, old CTA lines and links; keeps the real content', () => {
    const c = buildShortVideoCopy(draft())
    expect(c.tiktokCaption).toContain('Water days in saju favor listening over pushing.')
    expect(c.tiktokCaption).not.toMatch(/save this/i)
    expect(c.tiktokCaption).not.toMatch(/tag a friend/i)
    expect(c.tiktokCaption).not.toMatch(/no sign-up — link in bio/i)
    expect(c.tiktokCaption).not.toMatch(/https?:|destinypal\.com/i)
    for (const text of [c.tiktokCaption, c.shortsTitle, c.shortsDescription]) {
      expect(shortCopyProblems(text)).toEqual([])
    }
  })

  it('removes short-form bait phrases too (follow for more, part 2, comment below, link in comments)', () => {
    const c = buildShortVideoCopyFromText({
      category: 'astrology',
      hook: 'Your rising sign is the first impression',
      body: 'Your rising sign is the first impression. Follow for more! Part 2 tomorrow. Comment below your sign. Link in comments. It sets the tone of a chart.',
      hashtags: ['#astrology'],
    })
    expect(c.tiktokCaption).toContain('It sets the tone of a chart.')
    for (const bait of [/follow for more/i, /part 2/i, /comment below/i, /link in comments/i]) {
      expect(c.tiktokCaption).not.toMatch(bait)
    }
    expect(shortCopyProblems(c.tiktokCaption)).toEqual([])
  })

  it('puts the hook first when the body does not already contain it', () => {
    const c = buildShortVideoCopyFromText({
      category: 'saju',
      hook: 'The 4 pillars in 10 seconds',
      body: 'Year, month, day and hour.',
    })
    expect(
      c.tiktokCaption.startsWith('The 4 pillars in 10 seconds\n\nYear, month, day and hour.')
    ).toBe(true)
  })

  it('keeps a very long body inside the limits (body cap and 2,200 total)', () => {
    const sentence = 'Fire feeds earth in the generating cycle of the five elements. '
    const c = buildShortVideoCopyFromText({
      category: 'saju',
      hook: 'Five elements in one loop',
      body: sentence.repeat(200),
      hashtags: ['#saju'],
    })
    expect(len(c.tiktokCaption)).toBeLessThanOrEqual(TIKTOK_CAPTION_MAX)
    expect(len(c.tiktokCaption.split('\n\n#')[0])).toBeLessThanOrEqual(SHORT_BODY_MAX + 1)
    expect(c.tiktokCaption.endsWith(TIKTOK_CTA_LINE)).toBe(true)
    expect(len(c.shortsDescription)).toBeLessThanOrEqual(5000)
  })

  it('is deterministic (same draft → same copy)', () => {
    expect(buildShortVideoCopy(draft())).toEqual(buildShortVideoCopy(draft()))
  })
})

describe('shortVideoHashtags', () => {
  it('reuses the IG publish rules: dedupe, cap 5, brand + subject tags first', () => {
    const tags = shortVideoHashtags(
      [
        '#saju',
        '#SAJU',
        '#astrology',
        '#dailyhoroscope',
        '#waterrat',
        '#extra',
        '#koreanastrology',
      ],
      'saju'
    )
    expect(tags.length).toBe(TIKTOK_HASHTAGS_MAX)
    expect(tags).toContain('#koreanastrology')
    expect(new Set(tags.map((t) => t.toLowerCase())).size).toBe(tags.length)
  })

  it('tops up to 3 from the category anchors when the draft has too few', () => {
    expect(shortVideoHashtags([], 'zodiac')).toEqual([
      '#chinesezodiac',
      '#koreanastrology',
      '#saju',
    ])
    const one = shortVideoHashtags(['#tarotreading'], 'tarot')
    expect(one.length).toBe(TIKTOK_HASHTAGS_MIN)
    expect(one[0]).toBe('#tarotreading')
  })

  it('never uses the brand tag on tarot, nor platform / fyp tags', () => {
    const tags = shortVideoHashtags(
      ['#koreanastrology', '#fyp', '#Shorts', '#viral', '#tarot'],
      'tarot'
    )
    expect(tags.map((t) => t.toLowerCase())).not.toContain('#koreanastrology')
    for (const bad of ['#fyp', '#shorts', '#viral']) {
      expect(tags.map((t) => t.toLowerCase())).not.toContain(bad)
    }
    expect(tags.length).toBeGreaterThanOrEqual(TIKTOK_HASHTAGS_MIN)
  })
})

describe('Shorts title + description', () => {
  it('title uses the draft Shorts title when clean, ends with #Shorts, ≤ 100 chars', () => {
    const c = buildShortVideoCopy(draft())
    expect(c.shortsTitle).toBe(`Why Water-Rat days reward quiet planning ${SHORTS_TAG}`)
    expect(len(c.shortsTitle)).toBeLessThanOrEqual(SHORTS_TITLE_MAX)
  })

  it('falls back to the hook when the Shorts title has a link or bait, and trims long titles on a word', () => {
    const withLink = buildShortVideoCopy(
      draft({
        variants: [
          { platform: 'instagram', caption: 'Body.', hashtags: [] },
          { platform: 'youtube', caption: 'Try destinypal.com now', hashtags: [] },
        ],
      })
    )
    expect(withLink.shortsTitle).toBe(`A Water-Rat day rewards quiet planning ${SHORTS_TAG}`)

    const long = buildShortVideoCopyFromText({
      category: 'saju',
      hook: 'word '.repeat(60).trim(),
      body: '',
    })
    expect(len(long.shortsTitle)).toBeLessThanOrEqual(SHORTS_TITLE_MAX)
    expect(long.shortsTitle.endsWith(`… ${SHORTS_TAG}`)).toBe(true)
  })

  it('description has the body, the channel-page CTA and 3 hashtags — no URL', () => {
    const c = buildShortVideoCopy(draft())
    expect(c.shortsDescription).toContain('Water days in saju favor listening over pushing.')
    expect(c.shortsDescription).toContain(SHORTS_CTA_LINE)
    expect(tagsIn(c.shortsDescription.split(SHORTS_CTA_LINE)[1])).toHaveLength(3)
    expect(c.shortsDescription).not.toMatch(/https?:|\.com/i)
    expect(c.shortsDescription).not.toMatch(/[<>]/)
  })
})

describe('cleanShortBody', () => {
  it('removes hashtags and folds blank lines', () => {
    expect(cleanShortBody('Line one. #saju\n\n\n\nLine two #astrology')).toBe(
      'Line one.\n\nLine two'
    )
  })
})

describe('shortVideoBioLink', () => {
  it('is the address that is set once: /go/<place>, which adds the marks itself', () => {
    expect(shortVideoBioLink('tiktok', 'https://destinypal.com')).toBe(
      'https://destinypal.com/go/tiktok'
    )
    expect(shortVideoBioLink('youtube', 'https://destinypal.com/')).toBe(
      'https://destinypal.com/go/youtube'
    )
    for (const place of SHORT_VIDEO_BIO_PLATFORMS) {
      expect(bioLocation(place, '2026-12-25')).toBe(
        `/calendar?utm_source=${place}&utm_medium=bio&utm_campaign=bio_cal`
      )
    }
  })
})
