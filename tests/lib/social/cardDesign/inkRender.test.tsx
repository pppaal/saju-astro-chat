// @vitest-environment node
//
// ink 카드 실제 렌더 스모크 — next/og(satori + resvg)로 모든 변형·레이아웃을 진짜 PNG 로 그린다.
// 확인: 크기(IHDR), 빈 이미지 아님(픽셀 분산), 종이 색, 그리고 네트워크 fetch 0
// (번들 폰트만 — 이상한 글자가 와도 @vercel/og 가 Google Fonts 폴백을 받으러 나가지 않는다).
// 라우트의 끝단(JPEG 변환·Content-Type)은 마지막 묶음에서 실제 GET 으로 본다.
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { ImageResponse } from 'next/og'
import sharp from 'sharp'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn(async () => ({ allowed: true })) }))

import { logger } from '@/lib/logger'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { inkCardFromQuery } from '@/lib/social/cardDesign/ink/request'
import { ANIMALS } from '@/lib/social/cardDesign/ink/art/zodiac'
import { GET } from '@/app/api/social/card/route'
import { buildStoryFrame } from '@/lib/social/stories'
import type { SocialPostDraft } from '@/lib/social/types'

const fetches: string[] = []
const realFetch = globalThis.fetch

beforeAll(() => {
  // 원격 fetch 는 기록하고 실패시킨다 — 렌더가 원격 자원(폰트 폴백·이미지)을 부르면 테스트가 잡는다.
  // data: URI 는 네트워크가 아니다(satori 가 처음 한 번 yoga wasm 을 data: 로 읽는다) — 여기서 풀어 준다.
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.startsWith('data:')) {
      const comma = url.indexOf(',')
      const meta = url.slice(5, comma)
      const body = meta.endsWith(';base64')
        ? Buffer.from(url.slice(comma + 1), 'base64')
        : Buffer.from(decodeURIComponent(url.slice(comma + 1)))
      return new Response(new Uint8Array(body), {
        headers: { 'content-type': meta.replace(/;base64$/, '') || 'application/octet-stream' },
      })
    }
    fetches.push(url)
    throw new Error('network is off in this test')
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
})
beforeEach(() => {
  vi.mocked(logger.warn).mockClear()
})

function pngSize(b: Buffer): { width: number; height: number } {
  expect(b.subarray(1, 4).toString('latin1')).toBe('PNG')
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

async function render(
  qs: string
): Promise<{ png: Buffer; card: ReturnType<typeof inkCardFromQuery> }> {
  const card = inkCardFromQuery(new URLSearchParams(qs))
  const res = new ImageResponse(card.element, {
    width: card.width,
    height: card.height,
    fonts: inkFonts(),
  })
  const png = Buffer.from(await res.arrayBuffer())
  return { png, card }
}

/** 렌더가 비지 않았는지(글자·그림이 있으면 채널 표준편차가 크다) + 모서리 종이 색. */
async function looksDrawn(png: Buffer, paper: string): Promise<void> {
  const stats = await sharp(png).stats()
  const spread = Math.max(...stats.channels.slice(0, 3).map((c) => c.stdev))
  expect(spread).toBeGreaterThan(12)
  const { data } = await sharp(png)
    .extract({ left: 6, top: 6, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  const want = [1, 3, 5].map((i) => parseInt(paper.slice(i, i + 2), 16))
  for (let c = 0; c < 3; c++) expect(Math.abs(data[c] - want[c])).toBeLessThan(24)
}

const ENC = encodeURIComponent
const WEEK = ENC('Mon21己巳,Tue22庚午,Wed23辛未,Thu24壬申,Fri25癸酉,Sat26甲戌,Sun27乙亥')

const CASES: Array<[string, string, number, number]> = [
  [
    '피드 일진 + 일주 블록(낮)',
    `v=saju&t=${ENC('Wood-Rat day (甲子)')}&h=${ENC('Start small and finish it.')}&a=animal%3Arat%3Awood&p=${ENC('甲子')}&dl=${ENC('Wed · Dec 16')}&tone=day`,
    1080,
    1350,
  ],
  [
    '피드 일진 + 도장(색지 wood)',
    `v=calendar&t=x&h=${ENC('A slow, steady day.')}&g=${ENC('丙午')}&a=el%3Afire&tone=wood`,
    1080,
    1350,
  ],
  [
    '피드 타로(밤, 역방향)',
    `v=tarot&t=x&h=${ENC('Rest before the next push.')}&a=tarot%3A17r&tone=night`,
    1080,
    1350,
  ],
  [
    '피드 표지 + 여덟 글자 차트',
    `v=saju&l=cover&h=${ENC('Your chart has eight characters.')}&a=pillars&tone=earth`,
    1080,
    1350,
  ],
  [
    '피드 주간 띠',
    `v=zodiac&t=x&h=${ENC('The week ahead, day by day.')}&days=${WEEK}&a=el%3Aearth&tone=day`,
    1080,
    1350,
  ],
  [
    '피드 점성 행성',
    `v=astrology&t=x&h=${ENC('Venus slows down this week.')}&a=planet%3Avenus%3Ametal&tone=night`,
    1080,
    1350,
  ],
  [
    '피드 달·하지',
    `v=astrology&h=${ENC('The longest night of the year.')}&a=solstice&tone=night`,
    1080,
    1350,
  ],
  [
    '슬라이드 표지',
    `s=slide&k=cover&i=1&n=5&v=saju&t=${ENC('Three things a Fire day asks for')}&a=el%3Afire&tone=fire`,
    1080,
    1350,
  ],
  [
    '슬라이드 본문',
    `s=slide&k=detail&i=2&n=5&v=saju&t=${ENC('Finish one thing')}&b=${ENC('Pick the smallest open task and close it before noon.')}&a=animal%3Ahorse%3Afire&tone=day`,
    1080,
    1350,
  ],
  ['슬라이드 CTA(차트)', 's=slide&k=cta&i=5&n=5&v=saju&tone=water', 1080, 1350],
  ['슬라이드 CTA(타로)', 's=slide&k=cta&i=5&n=5&v=tarot&a=tarot%3A40&tone=night', 1080, 1350],
  [
    '스토리 오늘',
    `s=story&v=saju&t=${ENC('Wood-Rat day (甲子)')}&h=${ENC('Start small.')}&a=animal%3Arat%3Awood&g=${ENC('甲子')}&dl=${ENC('Wed · Dec 16')}`,
    1080,
    1920,
  ],
  [
    '스토리 새 게시물',
    `s=story&k=newpost&v=zodiac&h=${ENC('New post: the Ox in a Wood week.')}&a=animal%3Aox%3Awood&tone=wood`,
    1080,
    1920,
  ],
  [
    '스토리 타로',
    `s=story&v=tarot&h=${ENC('One card for today.')}&a=tarot%3A0&tone=night`,
    1080,
    1920,
  ],
  [
    '스토리 60갑자 고리 + 목록',
    `s=story&v=calendar&h=${ENC('Day 1 of the cycle.')}&a=ring%3A0&li=${ENC('Good for:Short calls|A walk;Go easy on:Big promises')}&tone=day`,
    1080,
    1920,
  ],
  [
    '릴스 커버',
    `s=cover&v=saju&h=${ENC('What a Fire day asks of you')}&a=animal%3Ahorse%3Afire&dl=${ENC('Wed · Dec 16')}&tone=fire`,
    1080,
    1920,
  ],
  [
    '비트(PNG)',
    `s=beat&v=saju&t=${ENC('Finish one thing before noon.')}&i=2&n=5&a=el%3Awood&tone=day`,
    1080,
    1920,
  ],
]

describe('ink 실제 렌더 — 모든 변형·레이아웃', () => {
  it.each(CASES)('%s', async (_, qs, w, hh) => {
    const { png, card } = await render(qs)
    expect(pngSize(png)).toEqual({ width: w, height: hh })
    expect(card.plan.over).toBe(false)
    await looksDrawn(png, card.background)
  })

  it('12 동물 모두 그려진다(종이 돌려가며)', async () => {
    const tones = ['day', 'night', 'wood', 'fire', 'earth', 'water']
    for (const [i, animal] of ANIMALS.entries()) {
      const { png, card } = await render(
        `v=zodiac&t=x&h=${ENC('One animal, one line.')}&a=animal%3A${animal}%3Aearth&tone=${tones[i % tones.length]}`
      )
      expect(pngSize(png), animal).toEqual({ width: 1080, height: 1350 })
      await looksDrawn(png, card.background)
    }
  })

  it('이상한 입력(이모지·한글·CJK·결합문자·2000자·틀린 파라미터)도 렌더 — fetch 0', async () => {
    const long = 'Lorem ipsum dolor sit amet '.repeat(75)
    const odd = [
      `h=${ENC('🔥🐉 Fire day 불 火 中文 ÿ Ω ﬁ — “quoted”')}&t=${ENC('한글 제목')}`,
      `h=${ENC(long)}&t=${ENC(long)}&b=${ENC(long)}`,
      `h=${ENC('x'.repeat(2000))}`,
      `s=story&h=${ENC(long)}&b=${ENC(long)}&li=${ENC(`A:${long}|b;B:c`)}`,
      `s=cover&h=${ENC('Zalgo t̷̢e̸x̵t̶ e\u0301 ')}&a=tarot%3A99&tone=purple`,
      `s=slide&k=detail&i=3&n=4&t=${ENC(long)}&b=${ENC(long)}&a=animal%3Acat%3Afire`,
      `s=beat&t=${ENC('\u0000\u0007 tab\tnew\nline 🙂')}&i=0&n=0`,
      `g=${ENC('龍鳳🐲甲')}&p=${ENC('甲甲')}&days=${ENC('Mon1甲子')}&dl=${ENC('<script>')}`,
    ]
    for (const qs of odd) {
      const { png } = await render(qs)
      const { width } = pngSize(png)
      expect(width, qs.slice(0, 60)).toBe(1080)
    }
    expect(fetches).toEqual([])
  })

  it('지금까지 모든 렌더에서 네트워크 fetch 0(원격 폰트·이미지 없음)', () => {
    expect(fetches).toEqual([])
  })
})

describe('라우트 끝단(실제 렌더 + sharp)', () => {
  const prev = process.env.SOCIAL_CARD_DESIGN
  beforeAll(() => {
    delete process.env.SOCIAL_CARD_DESIGN
  })
  afterAll(() => {
    if (prev === undefined) delete process.env.SOCIAL_CARD_DESIGN
    else process.env.SOCIAL_CARD_DESIGN = prev
  })
  const get = (qs: string) => GET(new Request(`http://localhost/api/social/card?${qs}`))

  it('s=story · s=cover ⇒ 1080×1920 JPEG, fmt=jpg 피드 ⇒ JPEG, s=beat ⇒ PNG', async () => {
    for (const [qs, type, w, hh] of [
      [`s=story&v=saju&h=${ENC('Start small.')}&a=el%3Awood`, 'image/jpeg', 1080, 1920],
      [`s=cover&v=tarot&h=${ENC('One card.')}&a=tarot%3A17`, 'image/jpeg', 1080, 1920],
      [`v=saju&h=${ENC('Start small.')}&fmt=jpg&tone=night`, 'image/jpeg', 1080, 1350],
      [`s=beat&v=saju&t=${ENC('One line.')}&i=1&n=3`, 'image/png', 1080, 1920],
    ] as const) {
      const res = await get(qs)
      expect(res.status, qs).toBe(200)
      expect(res.headers.get('content-type'), qs).toBe(type)
      const buf = Buffer.from(await res.arrayBuffer())
      const meta = await sharp(buf).metadata()
      expect(meta.format, qs).toBe(type === 'image/jpeg' ? 'jpeg' : 'png')
      expect([meta.width, meta.height], qs).toEqual([w, hh])
    }
    expect(fetches).toEqual([])
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('IG 스토리 3 프레임(stories.buildStoryFrame) ⇒ 1080×1920 JPEG ≤ 8MB, 문구가 줄임 없이 들어간다', async () => {
    const date = '2026-12-17'
    const variants = (published?: 'carousel') => [
      {
        platform: 'instagram' as const,
        caption: 'A calm read for the day.',
        hashtags: [],
        ...(published
          ? { publishedAt: `${date}T19:06:00Z`, externalId: 'ig1', mediaKind: published }
          : {}),
      },
    ]
    const base = {
      date,
      locale: 'en' as const,
      cardImage: '/api/social/card?v=saju',
      isReversed: false,
      status: 'pending' as const,
      createdAt: '',
      updatedAt: '',
    }
    const drafts: SocialPostDraft[] = [
      {
        ...base,
        id: 's1',
        category: 'saju',
        cardName: 'Wood Ox day',
        hook: 'Slow and steady wins the Wood Ox day.',
        variants: variants(),
      },
      {
        ...base,
        id: 'c1',
        category: 'zodiac',
        cardName: 'Ox rising',
        hook: 'The Ox keeps a patient pace today.',
        slides: [
          {
            kind: 'cover',
            heading: 'Three quiet signals for a Wood day',
            body: 'Small moves, steady pace.',
          },
          { kind: 'detail', heading: 'Start small' },
        ],
        slideImageUrls: ['/a', '/b'],
        tone: 'wood',
        variants: variants('carousel'),
      },
      {
        ...base,
        id: 't1',
        category: 'tarot',
        cardName: 'The Star',
        hook: 'The Star asks for a slow, honest reset.',
        variants: variants(),
      },
    ]
    for (const frame of ['morning', 'newpost', 'tarot'] as const) {
      const b = buildStoryFrame(frame, { date, drafts, markers: new Map(), last: true })
      expect(b.kind, frame).toBe('ready')
      if (b.kind !== 'ready') continue
      const res = await get(b.url.slice(b.url.indexOf('?') + 1))
      expect(res.status, frame).toBe(200)
      expect(res.headers.get('content-type'), frame).toBe('image/jpeg')
      const buf = Buffer.from(await res.arrayBuffer())
      expect(buf.length, frame).toBeLessThan(8 * 1024 * 1024)
      const meta = await sharp(buf).metadata()
      expect([meta.width, meta.height], frame).toEqual([1080, 1920])
    }
    expect(fetches).toEqual([])
    // '[social/card] ink copy did not fit' 경고 없음 — 문구가 줄임 단계 없이 들어갔다.
    expect(logger.warn).not.toHaveBeenCalled()
  })
})
