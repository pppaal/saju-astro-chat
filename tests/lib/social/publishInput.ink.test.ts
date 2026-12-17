// 발행 입력의 ink 부분 — 그날 종이(draft.tone)가 카드·슬라이드·릴스 커버 URL 에 얹히고, IG 릴스엔
// cover_url 용 s=cover JPEG 가 같은 그림 키로 실린다. 어댑터·네트워크 없음(순수 조립).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { buildPublishInput, publishCardImage } from '@/lib/social/publish/input'
import { socialCardImageUrl, socialSlideImageUrl } from '@/lib/social/cardImageUrl'
import type { SocialPostDraft, SocialVariant } from '@/lib/social/types'

const savedBase = process.env.NEXT_PUBLIC_BASE_URL
beforeEach(() => {
  process.env.NEXT_PUBLIC_BASE_URL = 'https://destinypal.com'
})
afterEach(() => {
  if (savedBase === undefined) delete process.env.NEXT_PUBLIC_BASE_URL
  else process.env.NEXT_PUBLIC_BASE_URL = savedBase
})

const CARD = socialCardImageUrl({
  category: 'saju',
  title: 'Wood-Rat day (甲子)',
  hook: 'Start small and finish it.',
  locale: 'en',
  glyph: '甲子',
  ink: { art: 'animal:rat:wood', pillar: '甲子', dateLabel: 'Wed · Dec 16' },
})

function draft(over: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id: 'd1',
    date: '2026-12-16',
    locale: 'en',
    category: 'saju',
    cardName: 'Wood-Rat day (甲子)',
    cardImage: CARD,
    isReversed: false,
    hook: 'Start small and finish it.',
    variants: [],
    status: 'approved',
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
    ...over,
  } as SocialPostDraft
}

const ig: SocialVariant = { platform: 'instagram', caption: 'cap', hashtags: ['#saju'] }
const threads: SocialVariant = { platform: 'threads', caption: 'cap', hashtags: [] }
const qOf = (u: string | undefined) => new URLSearchParams((u ?? '').split('?')[1] ?? '')

describe('buildPublishInput — ink 종이·커버', () => {
  it('단일 카드: tone 이 얹히고 JPEG(fmt=jpg), 그림·일주·날짜 파라미터는 그대로', () => {
    const input = buildPublishInput(draft({ tone: 'wood' }), ig, 'instagram')
    expect(input.imageUrl!.startsWith('https://destinypal.com/api/social/card?')).toBe(true)
    const q = qOf(input.imageUrl)
    expect(q.get('tone')).toBe('wood')
    expect(q.get('fmt')).toBe('jpg')
    expect(q.get('a')).toBe('animal:rat:wood')
    expect(q.get('p')).toBe('甲子')
    expect(q.get('dl')).toBe('Wed · Dec 16')
    expect(input.coverUrl).toBeUndefined() // 릴스 아님
  })

  it('tone 없는 초안(ink 이전)은 tone 파라미터 없음 — 그림의 기본 종이', () => {
    const q = qOf(buildPublishInput(draft(), ig, 'instagram').imageUrl)
    expect(q.has('tone')).toBe(false)
  })

  it('캐러셀 슬라이드 URL 에도 같은 tone — 표지·본문·CTA 가 한 종이', () => {
    const slides = [1, 2, 3].map((i) =>
      socialSlideImageUrl({
        category: 'saju',
        slide: { kind: i === 1 ? 'cover' : i === 3 ? 'cta' : 'detail', heading: `Slide ${i}` },
        index: i,
        total: 3,
        ink: { art: 'animal:rat:wood' },
      })
    )
    const input = buildPublishInput(
      draft({ tone: 'night', slideImageUrls: slides }),
      ig,
      'instagram'
    )
    expect(input.carouselImageUrls).toHaveLength(3)
    for (const u of input.carouselImageUrls!) {
      expect(u.startsWith('https://destinypal.com/api/social/card?')).toBe(true)
      expect(qOf(u).get('tone')).toBe('night')
      expect(qOf(u).get('a')).toBe('animal:rat:wood')
    }
  })

  it('IG 릴스 ⇒ coverUrl = s=cover(후크 + 카드와 같은 그림·종이·날짜)', () => {
    const input = buildPublishInput(
      draft({ tone: 'fire', videoUrl: 'https://blob.example/r.mp4' }),
      ig,
      'instagram'
    )
    expect(input.videoUrl).toBe('https://blob.example/r.mp4')
    const q = qOf(input.coverUrl)
    expect(input.coverUrl!.startsWith('https://destinypal.com/api/social/card?')).toBe(true)
    expect(q.get('s')).toBe('cover')
    expect(q.get('v')).toBe('saju')
    expect(q.get('h')).toBe('Start small and finish it.')
    expect(q.get('a')).toBe('animal:rat:wood')
    expect(q.get('tone')).toBe('fire')
    expect(q.get('dl')).toBe('Wed · Dec 16')
  })

  it('후크가 비면 커버 없음(IG 가 첫 프레임) — 빈 커버를 보내지 않는다', () => {
    const input = buildPublishInput(
      draft({ hook: '  ', videoUrl: 'https://blob.example/r.mp4' }),
      ig,
      'instagram'
    )
    expect(input.coverUrl).toBeUndefined()
  })

  it('Threads 는 커버·캐러셀 없음(이미지에는 같은 tone)', () => {
    const input = buildPublishInput(
      draft({ tone: 'day', videoUrl: 'https://blob.example/r.mp4' }),
      threads,
      'threads'
    )
    expect(input.coverUrl).toBeUndefined()
    expect(input.carouselImageUrls).toBeUndefined()
    expect(qOf(input.imageUrl).get('tone')).toBe('day')
  })

  it('타로 아트(webp) ⇒ 브랜디드 카드로 교체 — 그 카드(역방향) 그림 키 + tone', () => {
    const card = publishCardImage(
      draft({
        category: 'tarot',
        cardName: 'The Star',
        cardImage: '/images/tarot/major/17-star.webp',
        isReversed: true,
        tone: 'night',
        hook: 'Rest first.',
      })
    )
    const q = qOf(card)
    expect(card!.startsWith('/api/social/card?')).toBe(true)
    expect(q.get('v')).toBe('tarot')
    expect(q.get('a')).toBe('tarot:17r')
    expect(q.get('tone')).toBe('night')
    expect(q.get('fmt')).toBe('jpg')
  })

  it('외부 이미지 URL 엔 tone 을 붙이지 않는다', () => {
    const ext = 'https://blob.example/x.jpg'
    expect(
      buildPublishInput(draft({ cardImage: ext, tone: 'wood' }), ig, 'instagram').imageUrl
    ).toBe(ext)
  })
})
