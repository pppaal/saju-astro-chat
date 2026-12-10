import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { ReactElement } from 'react'

const h = vi.hoisted(() => ({
  renders: [] as Array<{ el: ReactElement; opts: { width: number; height: number } }>,
  sharpCalls: [] as Array<{ quality?: number }>,
  sharpFail: false,
  rateAllowed: true,
}))

// 로케일 스위치 — 기본은 실제 값(영어 전용). koOn 이면 KO 재활성화 정책으로 바꿔 본다.
const loc = vi.hoisted(() => ({ koOn: false }))
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return {
    ...m,
    enabledLocale: (raw: unknown, fallback?: 'en' | 'ko') =>
      m.createLocalePolicy(loc.koOn || m.KO_ENABLED).enabledLocale(raw, fallback),
  }
})

// satori 렌더 대신 JSX 트리·크기만 기록 — 실제 PNG 는 만들지 않는다.
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor(el: ReactElement, opts: { width: number; height: number }) {
      h.renders.push({ el, opts })
      return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        headers: {
          'content-type': 'image/png',
          'cache-control': 'public, immutable, no-transform, max-age=31536000',
        },
      })
    }
  },
}))
vi.mock('@/lib/share/ogFont', () => ({ loadOgFonts: vi.fn(async () => []) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: h.rateAllowed })),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: () => '203.0.113.7' }))
vi.mock('sharp', () => ({
  default: () => {
    const chain = {
      flatten: () => chain,
      jpeg: (o: { quality?: number }) => {
        h.sharpCalls.push(o)
        return chain
      },
      toBuffer: async () => {
        if (h.sharpFail) throw new Error('no sharp binary')
        return Buffer.from([0xff, 0xd8, 0xff])
      },
    }
    return chain
  },
}))

import { GET } from '@/app/api/social/card/route'
import { socialBeatImageUrl, socialSlideImageUrl } from '@/lib/social/cardImageUrl'

/** JSX 트리의 모든 문자열 자식. */
function texts(node: unknown): string[] {
  if (node === null || node === undefined || typeof node === 'boolean') return []
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(texts)
  const el = node as { props?: { children?: unknown } }
  return el.props ? texts(el.props.children) : []
}

/** JSX 트리의 모든 <img src>. */
function imgSrcs(node: unknown): string[] {
  if (!node || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flatMap(imgSrcs)
  const el = node as { type?: unknown; props?: { src?: string; children?: unknown } }
  const own = el.type === 'img' && el.props?.src ? [el.props.src] : []
  return [...own, ...imgSrcs(el.props?.children)]
}

const req = (path: string) => new Request(`http://localhost${path}`)

beforeEach(() => {
  h.renders.length = 0
  h.sharpCalls.length = 0
  h.sharpFail = false
  h.rateAllowed = true
})

describe('GET /api/social/card — 기본(s 없음)', () => {
  it('기본은 1080×1350 PNG(sharp 변환 없음)', async () => {
    const res = await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=en'))
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(h.renders).toHaveLength(1)
    expect(h.renders[0].opts).toMatchObject({ width: 1080, height: 1350 })
    expect(h.sharpCalls).toHaveLength(0)
    const t = texts(h.renders[0].el)
    expect(t).toContain('Hold the line')
    expect(t).toContain('KOREAN ASTROLOGY × ZODIAC')
  })

  it('fmt=jpg ⇒ sharp JPEG(품질 90) — 발행이 붙이는 파라미터', async () => {
    const res = await GET(
      req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=en&fmt=jpg')
    )
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(h.renders[0].opts).toMatchObject({ width: 1080, height: 1350 })
    expect(h.sharpCalls).toEqual([{ quality: 90 }])
    expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([0xff, 0xd8, 0xff])
  })

  it('fmt=jpg 인데 sharp 가 실패하면 PNG 그대로', async () => {
    h.sharpFail = true
    const res = await GET(req('/api/social/card?v=tarot&t=x&h=y&fmt=jpg'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
  })

  it('레이트리밋은 모든 변형에 그대로', async () => {
    h.rateAllowed = false
    const res = await GET(req('/api/social/card?s=slide&t=x'))
    expect(res.status).toBe(429)
    expect(h.renders).toHaveLength(0)
  })
})

describe('GET /api/social/card?s=slide', () => {
  const url = socialSlideImageUrl({
    category: 'tarot',
    slide: { kind: 'detail', heading: 'The tower cracks slowly', body: 'Upheaval you can see.' },
    index: 2,
    total: 6,
    glyph: '火',
  })

  it('1080×1350 · 제목/본문/번호(01)/페이지(2/6) · fmt=jpg ⇒ sharp JPEG(품질 90)', async () => {
    const res = await GET(req(url))
    expect(h.renders[0].opts).toMatchObject({ width: 1080, height: 1350 })
    const t = texts(h.renders[0].el)
    expect(t).toContain('The tower cracks slowly')
    expect(t).toContain('Upheaval you can see.')
    expect(t).toContain('2/6')
    expect(t).toContain('01')
    expect(t).toContain('火')
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(res.headers.get('cache-control')).toContain('max-age')
    expect(h.sharpCalls).toEqual([{ quality: 90 }])
    expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([0xff, 0xd8, 0xff])
  })

  it('CTA 장 — 고정 문구 + 도메인 줄, 본문 파라미터는 무시', async () => {
    await GET(
      req(
        socialSlideImageUrl({
          category: 'saju',
          slide: { kind: 'cta', heading: 'free reading — link in bio', body: 'ignored' },
          index: 6,
          total: 6,
        })
      )
    )
    const t = texts(h.renders[0].el)
    expect(t).toContain('free reading — link in bio')
    expect(t).toContain('6/6')
    expect(t.some((s) => s.startsWith('Free — just your birthday · '))).toBe(true)
    expect(t).not.toContain('ignored')
  })

  it('커버 장 — Swipe 안내, 번호 라벨 없음', async () => {
    await GET(
      req(
        socialSlideImageUrl({
          category: 'zodiac',
          slide: { kind: 'cover', heading: 'Dragon rising today' },
          index: 1,
          total: 5,
        })
      )
    )
    const t = texts(h.renders[0].el)
    expect(t).toContain('Swipe')
    expect(t).toContain('1/5')
    expect(t).not.toContain('00')
  })

  it('bg 는 우리 Blob 스토어만 — 외부 URL 은 버린다(SSRF 차단)', async () => {
    await GET(
      req(
        socialSlideImageUrl({
          category: 'saju',
          slide: { kind: 'cover', heading: 'x' },
          index: 1,
          total: 5,
          bg: 'https://evil.example.com/a.png',
        })
      )
    )
    expect(imgSrcs(h.renders[0].el)).toEqual([])
    const ok = 'https://abc.public.blob.vercel-storage.com/social/bg/a.png'
    await GET(
      req(
        socialSlideImageUrl({
          category: 'saju',
          slide: { kind: 'cover', heading: 'x' },
          index: 1,
          total: 5,
          bg: ok,
        })
      )
    )
    expect(imgSrcs(h.renders[1].el)).toEqual([ok])
  })

  it('sharp 실패 ⇒ PNG 그대로 서빙(발행 측이 단일 이미지로 폴백)', async () => {
    h.sharpFail = true
    const res = await GET(req(url))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
  })

  it('번호 파라미터는 1..n(≤10) 으로 클램프, 알 수 없는 버티컬은 saju', async () => {
    await GET(req('/api/social/card?s=slide&v=nope&i=99&n=50&k=detail&t=x&b=y'))
    expect(texts(h.renders[0].el)).toContain('10/10')
  })
})

describe('GET /api/social/card?s=beat', () => {
  it('1080×1920 PNG · 큰 가운데 문구 · fmt 없으면 sharp 안 씀', async () => {
    const res = await GET(
      req(socialBeatImageUrl({ category: 'astrology', text: 'Fire meets water today', index: 2 }))
    )
    expect(h.renders[0].opts).toMatchObject({ width: 1080, height: 1920 })
    expect(texts(h.renders[0].el)).toContain('Fire meets water today')
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(h.sharpCalls).toHaveLength(0)
  })
})

describe('GET /api/social/card — 영어 전용 기본값', () => {
  afterEach(() => {
    loc.koOn = false
  })

  it('lang 이 없으면 영어 카드(미국 독자) — 영어 전용 중엔 lang=ko 여도 영어', async () => {
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line'))
    const en = texts(h.renders[0].el).join(' ')
    expect(en).toContain('KOREAN ASTROLOGY × ZODIAC')
    expect(en).toContain('Free — just your birthday')
    expect(en).not.toMatch(/[가-힣]/)

    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=ko'))
    expect(texts(h.renders[1].el).join(' ')).not.toMatch(/[가-힣]/)
  })

  it('영어 전용 중엔 변형(s=slide · s=beat)도 lang=ko 여도 영어', async () => {
    await GET(req('/api/social/card?s=slide&v=saju&i=1&n=3&k=detail&t=Fire&b=Hold&lang=ko'))
    await GET(req('/api/social/card?s=beat&v=saju&t=Fire%20Horse&lang=ko'))
    for (const r of h.renders) expect(texts(r.el).join(' ')).not.toMatch(/[가-힣]/)
    expect(texts(h.renders[0].el).join(' ')).toContain('KOREAN ASTROLOGY × ZODIAC')
  })

  it('KO 를 다시 켜면 한국어 카드는 lang=ko 를 명시할 때만', async () => {
    loc.koOn = true
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line'))
    expect(texts(h.renders[0].el).join(' ')).not.toMatch(/[가-힣]/)
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=ko'))
    expect(texts(h.renders[1].el).join(' ')).toContain('사주 × 별자리')
    await GET(req('/api/social/card?s=slide&v=saju&i=1&n=3&k=detail&t=Fire&b=Hold&lang=ko'))
    expect(texts(h.renders[2].el).join(' ')).toContain('사주 × 별자리')
  })
})
