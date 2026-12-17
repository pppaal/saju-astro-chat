import { describe, it, expect } from 'vitest'
import {
  allAnimalsPost,
  inkParamsOf,
  publishableCardImage,
  socialBeatImageUrl,
  socialCardImageUrl,
  socialReelCoverUrl,
  socialSlideImageUrl,
  socialStoryImageUrl,
  tarotArtKey,
  withTone,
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

describe('ink 파라미터 — a·tone·d·p·days·l·dl', () => {
  const q = (u: string) => new URLSearchParams(u.split('?')[1])
  const ink = {
    art: 'animal:rat:wood',
    tone: 'wood',
    design: 'legacy' as const,
    pillar: '甲子',
    days: 'Mon21己巳,Tue22庚午,Wed23辛未,Thu24壬申,Fri25癸酉,Sat26甲戌,Sun27乙亥',
    layout: 'week',
    dateLabel: 'Wed · Dec 16',
  }

  it('단일 카드 · 슬라이드 · 비트 빌더가 같은 키로 싣는다', () => {
    const urls = [
      socialCardImageUrl({ category: 'saju', title: 'T', hook: 'H', locale: 'en', ink }),
      socialSlideImageUrl({
        category: 'saju',
        slide: { kind: 'detail', heading: 'x' },
        index: 2,
        total: 5,
        ink,
      }),
      socialBeatImageUrl({ category: 'saju', text: 'x', index: 1, total: 4, ink }),
    ]
    for (const u of urls) {
      const p = q(u)
      expect(p.get('a')).toBe('animal:rat:wood')
      expect(p.get('tone')).toBe('wood')
      expect(p.get('d')).toBe('legacy')
      expect(p.get('p')).toBe('甲子')
      expect(p.get('days')).toBe(ink.days)
      expect(p.get('l')).toBe('week')
      expect(p.get('dl')).toBe('Wed · Dec 16')
      expect(inkParamsOf(u)).toEqual({
        art: ink.art,
        tone: ink.tone,
        pillar: ink.pillar,
        days: ink.days,
        layout: ink.layout,
        dateLabel: ink.dateLabel,
      })
    }
  })

  it('ink 없으면 레거시 URL 그대로(새 키 없음)', () => {
    const u = socialCardImageUrl({ category: 'saju', title: 'T', hook: 'H', locale: 'en' })
    for (const k of ['a', 'tone', 'd', 'p', 'days', 'l', 'dl']) expect(q(u).has(k)).toBe(false)
  })

  it('비트 total ⇒ n(1..99), 없으면 n 없음(레거시 계약)', () => {
    expect(
      q(socialBeatImageUrl({ category: 'tarot', text: 'x', index: 2, total: 5 })).get('n')
    ).toBe('5')
    expect(
      q(socialBeatImageUrl({ category: 'tarot', text: 'x', index: 2, total: 500 })).get('n')
    ).toBe('99')
    expect(q(socialBeatImageUrl({ category: 'tarot', text: 'x', index: 2 })).has('n')).toBe(false)
  })

  it('긴 값은 문법 길이로 잘린다(라우트가 다시 화이트리스트로 읽는다)', () => {
    const u = socialCardImageUrl({
      category: 'saju',
      title: 'T',
      hook: 'H',
      locale: 'en',
      ink: { art: 'x'.repeat(100), tone: 'y'.repeat(20), dateLabel: 'z'.repeat(50) },
    })
    expect(q(u).get('a')).toHaveLength(32)
    expect(q(u).get('tone')).toHaveLength(8)
    expect(q(u).get('dl')).toHaveLength(28)
  })
})

describe('socialStoryImageUrl · socialReelCoverUrl', () => {
  const q = (u: string) => new URLSearchParams(u.split('?')[1])

  it('스토리 = s=story(1080×1920 JPEG 은 라우트가), newpost·목록·그림', () => {
    const u = socialStoryImageUrl({
      category: 'zodiac',
      hook: 'Slow is fine today.',
      title: 'Ox rising (Wood day)',
      kind: 'newpost',
      lists: 'Good for:Calls|Walks',
      ink: { art: 'animal:ox:wood', tone: 'wood' },
    })
    expect(u.startsWith('/api/social/card?')).toBe(true)
    const p = q(u)
    expect(p.get('s')).toBe('story')
    expect(p.get('v')).toBe('zodiac')
    expect(p.get('h')).toBe('Slow is fine today.')
    expect(p.get('t')).toBe('Ox rising (Wood day)')
    expect(p.get('k')).toBe('newpost')
    expect(p.get('li')).toBe('Good for:Calls|Walks')
    expect(p.get('a')).toBe('animal:ox:wood')
    expect(p.get('lang')).toBe('en')
    expect(q(socialStoryImageUrl({ category: 'saju', hook: 'h', title: 't' })).has('k')).toBe(false)
  })

  it('스토리 본문(b)·인장(g) — 있을 때만, 잘라서', () => {
    const p = q(
      socialStoryImageUrl({
        category: 'saju',
        hook: 'h',
        title: 't',
        body: 'x'.repeat(400),
        glyph: '乙丑乙丑乙丑',
      })
    )
    expect(p.get('b')!.length).toBeLessThanOrEqual(180)
    expect(p.get('g')).toBe('乙丑乙丑')
    const bare = q(socialStoryImageUrl({ category: 'saju', hook: 'h', title: 't', body: '  ' }))
    expect(bare.has('b')).toBe(false)
    expect(bare.has('g')).toBe(false)
  })

  it('릴스 커버 = s=cover, 후크·제목은 잘라서', () => {
    const u = socialReelCoverUrl({
      category: 'tarot',
      hook: 'h'.repeat(300),
      title: 't'.repeat(300),
      ink: { art: 'tarot:17r', tone: 'night' },
    })
    const p = q(u)
    expect(p.get('s')).toBe('cover')
    expect(p.get('h')).toHaveLength(140)
    expect(p.get('t')).toHaveLength(90)
    expect(p.get('a')).toBe('tarot:17r')
    expect(p.get('tone')).toBe('night')
    expect(q(socialReelCoverUrl({ category: 'saju', hook: 'h' })).has('t')).toBe(false)
  })
})

// r3 L4 — 정규 띠운세 후크는 잘 풀리는 띠와 조심할 띠를 함께 부른다. 이미지엔 그림의 띠 하나만.
describe('띠운세 이미지 문구 — 띠 한 마리', () => {
  const q = (u: string) => new URLSearchParams(u.split('?')[1])
  const ink = { art: 'animal:ox:wood' }
  const hook =
    'Tigers, pause before you sign. Ox-years, today is for asking that favor; Tigers rest.'

  it('피드 카드·릴스 커버·스토리·슬라이드·비트 모두 그림의 띠(소)만', () => {
    const feed = q(
      socialCardImageUrl({
        category: 'zodiac',
        title: 'Ox rising (Wood day)',
        hook,
        locale: 'en',
        ink,
      })
    )
    expect(feed.get('h')).toBe('Ox-years, today is for asking that favor')
    const cover = q(
      socialReelCoverUrl({
        category: 'zodiac',
        hook,
        title: 'Ox rising · Tiger caution (Wood day)',
        ink,
      })
    )
    expect(cover.get('h')).toBe('Ox-years, today is for asking that favor')
    expect(cover.get('t')).toBe('Ox rising (Wood day)')
    const story = q(
      socialStoryImageUrl({
        category: 'zodiac',
        kind: 'newpost',
        title: 'Korean zodiac · New reel',
        hook,
        body: 'Tigers: slow down.',
        ink,
      })
    )
    expect(story.get('h')).toBe('Ox-years, today is for asking that favor')
    expect(story.has('b')).toBe(false)
    const slide = q(
      socialSlideImageUrl({
        category: 'zodiac',
        slide: { kind: 'cover', heading: 'Ox-years lead today, Tigers wait', body: 'Ask early.' },
        index: 1,
        total: 3,
        ink,
      })
    )
    expect(slide.get('t')).toBe('Ox-years lead today')
    expect(slide.get('b')).toBe('Ask early.')
    const beat = q(
      socialBeatImageUrl({ category: 'zodiac', text: 'Rats shine today, Horses go slow', index: 1 })
    )
    expect(beat.get('t')).toBe('Rats shine today')
  })

  it('후크가 다른 띠 얘기뿐이면 제목(그림의 띠)으로, 원래 비어 있던 후크는 그대로', () => {
    const p = q(
      socialCardImageUrl({
        category: 'zodiac',
        title: 'Ox rising (Wood day)',
        hook: 'Tigers, take it slow today.',
        locale: 'en',
        ink,
      })
    )
    expect(p.get('h')).toBe('Ox rising (Wood day)')
    expect(q(socialReelCoverUrl({ category: 'zodiac', hook: '', ink })).get('h')).toBe('')
  })

  it('다른 카테고리·Threads 본문은 건드리지 않는다(두 띠도 그대로)', () => {
    const two = 'Rats shine today, Horses go slow.'
    expect(
      q(socialCardImageUrl({ category: 'saju', title: 't', hook: two, locale: 'en' })).get('h')
    ).toBe(two)
    expect(q(socialReelCoverUrl({ category: 'calendar', hook: two })).get('h')).toBe(two)
  })
})

// r4 — 모든 띠 글(월요일 12띠 한눈에·입춘·설)은 띠를 나열하는 것이 내용. 한 마리 규칙이 월요일 캐러셀의
// 상세 장마다 제목을 지우고 첫 띠만 남기던 회귀.
describe('모든 띠 글 — 이미지 문구를 한 마리로 줄이지 않는다', () => {
  const q = (u: string) => new URLSearchParams(u.split('?')[1])
  const monday = { art: 'el:earth', animals: 'all' as const }
  const ipchun = { art: 'animal:goat:fire', animals: 'all' as const }

  it('allAnimalsPost — week12·y2027 의 all(또는 slug 없음)만', () => {
    expect(allAnimalsPost({ series: 'week12', seriesSlug: 'all' })).toBe(true)
    expect(allAnimalsPost({ series: 'y2027', seriesSlug: 'all' })).toBe(true)
    expect(allAnimalsPost({ series: 'week12' })).toBe(true)
    expect(allAnimalsPost({ series: 'week12', seriesSlug: 'ox' })).toBe(false)
    expect(allAnimalsPost({ series: 'y2027', seriesSlug: 'sheep' })).toBe(false)
    expect(allAnimalsPost({})).toBe(false)
  })

  it('월요일 상세 장 4개 — 세 띠 제목·본문 그대로, URL 에 za=all', () => {
    const slides = [
      ['Rat, Ox, Tiger', 'Rat: Thu Dec 24. Ox: Sat Dec 26. Tiger: Tue Dec 22.'],
      ['Rabbit, Dragon, Snake', 'Rabbit: Wed Dec 23 · Dragon: Fri Dec 25 · Snake: Sun Dec 27'],
      ['Horse · Goat · Monkey', 'Horse — Wed Dec 23\nGoat — Thu Dec 24\nMonkey — Mon Dec 21'],
      ['Rooster, Dog and Pig', 'Roosters shine Tue Dec 22, Dogs on Sat Dec 26, and Pigs on Thu.'],
    ]
    slides.forEach(([heading, body], i) => {
      const p = q(
        socialSlideImageUrl({
          category: 'zodiac',
          slide: { kind: 'detail', heading, body },
          index: i + 2,
          total: 6,
          ink: monday,
        })
      )
      expect(p.get('t')).toBe(heading)
      expect(p.get('b')).toBe(body)
      expect(p.get('za')).toBe('all')
    })
  })

  it('입춘·설(양 그림) — 후크·비트·스토리·릴스 커버도 띠 목록 그대로', () => {
    const hook = 'Rabbits, Horses and Pigs: the Fire Goat year works with you.'
    expect(
      q(
        socialCardImageUrl({ category: 'zodiac', title: 'T', hook, locale: 'en', ink: ipchun })
      ).get('h')
    ).toBe(hook)
    expect(q(socialReelCoverUrl({ category: 'zodiac', hook, ink: ipchun })).get('h')).toBe(hook)
    expect(
      q(socialStoryImageUrl({ category: 'zodiac', hook, title: 'T', ink: ipchun })).get('h')
    ).toBe(hook)
    const beat = 'Rat: Thursday. Ox: Saturday.'
    expect(
      q(socialBeatImageUrl({ category: 'zodiac', text: beat, index: 2, ink: monday })).get('t')
    ).toBe(beat)
  })

  it('za 는 inkParamsOf 로 되읽힌다(슬라이드·비트·커버가 카드 URL 에서 이어받게)', () => {
    const u = socialCardImageUrl({
      category: 'zodiac',
      title: 'T',
      hook: 'H',
      locale: 'en',
      ink: monday,
    })
    expect(inkParamsOf(u)).toEqual({ art: 'el:earth', animals: 'all' })
    expect(inkParamsOf('/api/social/card?v=zodiac&za=yes').animals).toBeUndefined()
  })

  it('한 마리 글의 비트는 그림의 띠가 기준 — 다른 띠로 시작하는 비트는 비운다', () => {
    const ink = { art: 'animal:tiger:metal' }
    const t = (text: string) =>
      q(socialBeatImageUrl({ category: 'zodiac', text, index: 1, ink })).get('t')
    expect(t('Tigers, say yes today. Rats, sleep on it.')).toBe('Tigers, say yes today.')
    expect(t('Rats: rest today.')).toBe('')
  })
})

describe('tarotArtKey · withTone · inkParamsOf', () => {
  const q = (u: string) => new URLSearchParams(u.split('?')[1])

  it('타로 소재명 → tarot:<id>[r] (덱 이름 색인), 모르는 이름은 undefined', () => {
    expect(tarotArtKey('The Star (upright)')).toBe('tarot:17')
    expect(tarotArtKey('The Star (reversed)')).toBe('tarot:17r')
    expect(tarotArtKey('the fool', true)).toBe('tarot:0r')
    expect(tarotArtKey('Three of Cups (upright)')).toMatch(/^tarot:\d+$/)
    expect(tarotArtKey('Nope')).toBeUndefined()
  })

  it('withTone — 우리 카드 라우트에만, 있으면 바꾼다, 이상한 값은 무시', () => {
    const rel = '/api/social/card?v=saju&t=x&tone=day'
    expect(new URLSearchParams(withTone(rel, 'night').split('?')[1]).get('tone')).toBe('night')
    const abs = 'https://destinypal.com/api/social/card?v=saju'
    expect(withTone(abs, 'fire')).toBe(`${abs}&tone=fire`)
    expect(withTone('https://blob.example/a.jpg?x=1', 'fire')).toBe(
      'https://blob.example/a.jpg?x=1'
    )
    expect(withTone(rel, undefined)).toBe(rel)
    expect(withTone(rel, 'NIGHT; drop')).toBe(rel)
  })

  it('inkParamsOf — 다른 URL·빈 값은 {}', () => {
    expect(inkParamsOf(undefined)).toEqual({})
    expect(inkParamsOf('https://blob.example/a.jpg?a=moon')).toEqual({})
    expect(inkParamsOf('/api/social/card?v=saju&a=moon')).toEqual({ art: 'moon' })
  })

  it('publishableCardImage — tone 을 얹고, 타로 아트 교체 시 그 카드(역방향) 그림 키', () => {
    const rel = socialCardImageUrl({ category: 'saju', title: 'T', hook: 'H', locale: 'en' })
    const out = publishableCardImage({ cardImage: rel, cardName: 'T', hook: 'H', tone: 'earth' })!
    expect(q(out).get('tone')).toBe('earth')
    expect(q(out).get('fmt')).toBe('jpg')
    // s= 변형도 tone 은 얹는다(fmt 는 그대로)
    const slide = socialSlideImageUrl({
      category: 'saju',
      slide: { kind: 'cover', heading: 'x' },
      index: 1,
      total: 3,
    })
    expect(
      q(publishableCardImage({ cardImage: slide, cardName: 'T', hook: 'H', tone: 'fire' })!).get(
        'tone'
      )
    ).toBe('fire')
    const tarot = publishableCardImage({
      cardImage: '/images/tarot/17-star.webp',
      cardName: 'The Star',
      hook: 'Rest.',
      isReversed: true,
    })!
    expect(q(tarot).get('a')).toBe('tarot:17r')
    expect(q(tarot).has('tone')).toBe(false)
  })
})
