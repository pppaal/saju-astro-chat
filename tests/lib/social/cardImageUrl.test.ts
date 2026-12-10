import { describe, it, expect } from 'vitest'
import {
  publishableCardImage,
  socialBeatImageUrl,
  socialCardImageUrl,
  socialSlideImageUrl,
} from '@/lib/social/cardImageUrl'

describe('socialCardImageUrl', () => {
  it('버티컬·제목·후크·언어를 쿼리로 실은 /api/social/card 상대경로를 만든다', () => {
    const url = socialCardImageUrl({
      category: 'saju',
      title: '오늘의 일진 병인일',
      hook: '오늘은 불이 세게 붙는 날',
      locale: 'ko',
    })
    expect(url.startsWith('/api/social/card?')).toBe(true)
    const q = new URLSearchParams(url.split('?')[1])
    expect(q.get('v')).toBe('saju')
    expect(q.get('t')).toBe('오늘의 일진 병인일')
    expect(q.get('h')).toBe('오늘은 불이 세게 붙는 날')
    expect(q.get('lang')).toBe('ko')
  })

  it('제목·후크가 너무 길면 잘라 URL 폭주를 막는다', () => {
    const url = socialCardImageUrl({
      category: 'compatibility',
      title: 'ㄱ'.repeat(200),
      hook: 'ㅎ'.repeat(200),
      locale: 'en',
    })
    const q = new URLSearchParams(url.split('?')[1])
    expect(q.get('t')!.length).toBe(90)
    expect(q.get('h')!.length).toBe(140)
    expect(q.get('lang')).toBe('en')
  })
})

function query(url: string): URLSearchParams {
  expect(url.startsWith('/api/social/card?')).toBe(true)
  return new URLSearchParams(url.split('?')[1])
}

describe('socialSlideImageUrl', () => {
  it('캐러셀 슬라이드 — s=slide, 버티컬·번호(i/n)·종류·제목·본문·JPEG·EN', () => {
    const q = query(
      socialSlideImageUrl({
        category: 'tarot',
        slide: { kind: 'detail', heading: 'The Tower, reversed', body: 'Upheaval you can steer.' },
        index: 2,
        total: 6,
        glyph: '火',
        bg: 'https://x.public.blob.vercel-storage.com/bg.png',
      })
    )
    expect(q.get('s')).toBe('slide')
    expect(q.get('v')).toBe('tarot')
    expect(q.get('i')).toBe('2')
    expect(q.get('n')).toBe('6')
    expect(q.get('k')).toBe('detail')
    expect(q.get('t')).toBe('The Tower, reversed')
    expect(q.get('b')).toBe('Upheaval you can steer.')
    expect(q.get('g')).toBe('火')
    expect(q.get('bg')).toBe('https://x.public.blob.vercel-storage.com/bg.png')
    expect(q.get('fmt')).toBe('jpg')
    expect(q.get('lang')).toBe('en')
  })

  it('제목 ≤ 70 · 본문 ≤ 180 · 글리프 ≤ 4 로 자르고, 본문/글리프/bg 가 없으면 파라미터를 생략한다', () => {
    const q = query(
      socialSlideImageUrl({
        category: 'saju',
        slide: { kind: 'cover', heading: 'h'.repeat(200), body: 'b'.repeat(400) },
        index: 1,
        total: 5,
        glyph: '甲子丙寅戊辰',
      })
    )
    expect(q.get('t')!.length).toBe(70)
    expect(q.get('b')!.length).toBe(180)
    expect(q.get('g')).toBe('甲子丙寅')

    const cta = query(
      socialSlideImageUrl({
        category: 'saju',
        slide: { kind: 'cta', heading: 'free reading — link in bio' },
        index: 5,
        total: 5,
      })
    )
    expect(cta.get('k')).toBe('cta')
    expect(cta.has('b')).toBe(false)
    expect(cta.has('g')).toBe(false)
    expect(cta.has('bg')).toBe(false)
  })

  it('번호는 1..total 로 클램프한다', () => {
    const over = query(
      socialSlideImageUrl({
        category: 'zodiac',
        slide: { kind: 'detail', heading: 'x', body: 'y' },
        index: 9,
        total: 6,
      })
    )
    expect(over.get('i')).toBe('6')
    const under = query(
      socialSlideImageUrl({
        category: 'zodiac',
        slide: { kind: 'detail', heading: 'x', body: 'y' },
        index: 0,
        total: 6,
      })
    )
    expect(under.get('i')).toBe('1')
  })
})

describe('socialBeatImageUrl', () => {
  it('릴스 비트 프레임 — s=beat, 문구 ≤ 60, PNG(fmt 없음), EN', () => {
    const q = query(
      socialBeatImageUrl({
        category: 'astrology',
        text: 'w'.repeat(100),
        index: 3,
        glyph: '水',
      })
    )
    expect(q.get('s')).toBe('beat')
    expect(q.get('v')).toBe('astrology')
    expect(q.get('i')).toBe('3')
    expect(q.get('t')!.length).toBe(60)
    expect(q.get('g')).toBe('水')
    expect(q.get('lang')).toBe('en')
    // fmt=jpg 는 슬라이드 전용 — ffmpeg 프레임은 PNG.
    expect(q.has('fmt')).toBe(false)
    expect(q.has('n')).toBe(false)
  })
})

describe('publishableCardImage — 발행 직전 JPEG 정리', () => {
  const base = { cardName: 'Three of Cups (upright)', hook: 'your group chat is the medicine' }

  it('기본 카드(상대 경로)에 fmt=jpg 를 붙인다', () => {
    const rel = socialCardImageUrl({ category: 'saju', title: 'T', hook: 'H', locale: 'en' })
    const out = publishableCardImage({ ...base, cardImage: rel })!
    expect(out).toBe(`${rel}&fmt=jpg`)
    expect(query(out).get('fmt')).toBe('jpg')
  })

  it('절대 URL 도 같은 규칙(경로 기준)', () => {
    const abs = 'https://destinypal.com/api/social/card?v=zodiac&t=x&h=y&lang=en'
    expect(publishableCardImage({ ...base, cardImage: abs })).toBe(`${abs}&fmt=jpg`)
  })

  it('슬라이드/비트 변형(s=)과 fmt 가 이미 있는 URL 은 건드리지 않는다', () => {
    const slide = socialSlideImageUrl({
      category: 'tarot',
      slide: { kind: 'cover', heading: 'x' },
      index: 1,
      total: 4,
    })
    expect(publishableCardImage({ ...base, cardImage: slide })).toBe(slide)
    const beat = socialBeatImageUrl({ category: 'tarot', text: 'x', index: 1 })
    expect(publishableCardImage({ ...base, cardImage: beat })).toBe(beat)
    const already = '/api/social/card?v=saju&fmt=jpg'
    expect(publishableCardImage({ ...base, cardImage: already })).toBe(already)
  })

  it('타로 카드 아트(webp)는 그 카드의 브랜디드 카드 JPEG 로 바꾼다', () => {
    for (const art of [
      '/images/tarot/23-three-of-cups.webp',
      'https://destinypal.com/images/tarot/23-three-of-cups.webp',
    ]) {
      const out = publishableCardImage({ ...base, cardImage: art })!
      const q = query(out)
      expect(q.get('v')).toBe('tarot')
      expect(q.get('t')).toBe('Three of Cups (upright)')
      expect(q.get('h')).toBe('your group chat is the medicine')
      expect(q.get('lang')).toBe('en')
      expect(q.get('fmt')).toBe('jpg')
      expect(q.has('s')).toBe(false)
    }
  })

  it('타로 후크가 비면 카드 이름을 헤드라인으로', () => {
    const out = publishableCardImage({
      cardImage: '/images/tarot/00-fool.webp',
      cardName: 'The Fool (reversed)',
      hook: '  ',
    })!
    expect(query(out).get('h')).toBe('The Fool (reversed)')
  })

  it('그 밖의 이미지는 그대로, 빈 값은 undefined', () => {
    expect(publishableCardImage({ ...base, cardImage: '/cards/0.jpg' })).toBe('/cards/0.jpg')
    expect(publishableCardImage({ ...base, cardImage: 'https://cdn.example.com/a.webp' })).toBe(
      'https://cdn.example.com/a.webp'
    )
    expect(publishableCardImage({ ...base, cardImage: '' })).toBeUndefined()
    expect(publishableCardImage({ ...base, cardImage: undefined })).toBeUndefined()
  })
})
