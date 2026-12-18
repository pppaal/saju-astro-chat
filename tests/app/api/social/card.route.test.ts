import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { ReactElement } from 'react'

const h = vi.hoisted(() => ({
  renders: [] as Array<{
    el: ReactElement
    opts: { width: number; height: number; fonts?: Array<{ name: string }> }
  }>,
  sharpCalls: [] as Array<{ quality?: number }>,
  flattens: [] as Array<{ background?: string }>,
  sharpFail: false,
  rateAllowed: true,
  /** 다음 렌더 하나를 빈 본문으로(satori 오류를 ImageResponse 가 삼킨 경우). */
  emptyOnce: false,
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
      const empty = h.emptyOnce
      h.emptyOnce = false
      return new Response(new Uint8Array(empty ? [] : [0x89, 0x50, 0x4e, 0x47]), {
        headers: {
          'content-type': 'image/png',
          'cache-control': 'public, immutable, no-transform, max-age=31536000',
        },
      })
    }
  },
}))
vi.mock('@/lib/share/ogFont', () => ({
  HEAVY_HAN_FONT: 'HeavyHan',
  loadOgFonts: vi.fn(async () => []),
  loadOgFontsWithHeavyHan: vi.fn(async () => []),
}))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: h.rateAllowed })),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: () => '203.0.113.7' }))
vi.mock('sharp', () => ({
  default: () => {
    const chain = {
      flatten: (o: { background?: string }) => {
        h.flattens.push(o)
        return chain
      },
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
import { loadOgFonts, loadOgFontsWithHeavyHan } from '@/lib/share/ogFont'
import { logger } from '@/lib/logger'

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

/** 요소·props·계획 객체 어디에 있든 모든 문자열(순환 가드). ink 트리는 컴포넌트라 children 만으론 안 보인다. */
function deepStrings(node: unknown, seen = new Set<unknown>()): string[] {
  if (typeof node === 'string') return [node]
  if (!node || typeof node !== 'object' || seen.has(node)) return []
  seen.add(node)
  if (Array.isArray(node)) return node.flatMap((n) => deepStrings(n, seen))
  return Object.values(node as Record<string, unknown>).flatMap((v) => deepStrings(v, seen))
}

const savedDesign = process.env.SOCIAL_CARD_DESIGN

beforeEach(() => {
  h.renders.length = 0
  h.sharpCalls.length = 0
  h.flattens.length = 0
  h.sharpFail = false
  h.rateAllowed = true
  h.emptyOnce = false
  // 아래 기존 묶음은 레거시 카드의 계약 — 킬 스위치로 고정한다(ink 는 맨 아래 묶음).
  process.env.SOCIAL_CARD_DESIGN = 'legacy'
})

afterEach(() => {
  if (savedDesign === undefined) delete process.env.SOCIAL_CARD_DESIGN
  else process.env.SOCIAL_CARD_DESIGN = savedDesign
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
    expect(t).toContain('KOREAN ASTROLOGY (SAJU)')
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
    // next.config 의 /api no-store 규칙이 이 라우트를 빼므로 429 는 스스로 no-store(CDN 이 하루 잡지 않게).
    expect(res.headers.get('cache-control')).toBe('no-store, max-age=0')
    expect(h.renders).toHaveLength(0)
  })
})

/** JSX 트리에서 children 이 정확히 text 인 요소의 style. */
function styleOf(node: unknown, text: string): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = styleOf(n, text)
      if (hit) return hit
    }
    return null
  }
  const el = node as { props?: { style?: Record<string, unknown>; children?: unknown } }
  if (!el.props) return null
  if (el.props.children === text) return el.props.style ?? {}
  return styleOf(el.props.children, text)
}

describe('GET /api/social/card — 카드 문구(아이브로·부제·푸터·글리프)', () => {
  const EYEBROWS: Record<string, string> = {
    tarot: 'TAROT · CARD OF THE DAY',
    astrology: 'ASTROLOGY × KOREAN SAJU',
    compatibility: 'KOREAN ASTROLOGY · COMPATIBILITY',
    zodiac: 'KOREAN ZODIAC · 12 ANIMALS',
    saju: 'KOREAN ASTROLOGY (SAJU)',
    calendar: 'KOREAN ASTROLOGY (SAJU)',
  }

  it('아이브로는 버티컬별 — 타로·점성 카드에 ZODIAC 이 붙지 않는다(기본·슬라이드·비트)', async () => {
    for (const [v, eyebrow] of Object.entries(EYEBROWS)) {
      h.renders.length = 0
      await GET(req(`/api/social/card?v=${v}&t=T&h=H`))
      await GET(req(`/api/social/card?s=slide&v=${v}&i=1&n=3&k=cover&t=T`))
      await GET(req(`/api/social/card?s=beat&v=${v}&t=T`))
      for (const r of h.renders) {
        const t = texts(r.el)
        expect(t).toContain(eyebrow)
        expect(t).not.toContain('KOREAN ASTROLOGY × ZODIAC')
      }
    }
  })

  it('부제는 64자 단어 경계 컷 — 단어 중간에서 자르지 않고, 넘칠 때만 말줄임', async () => {
    // 예전 42자 글자 컷은 "When families disapprove — is the match b…" 를 냈다.
    await GET(
      req(
        `/api/social/card?v=compatibility&h=H&t=${encodeURIComponent('When families disapprove — is the match bad?')}`
      )
    )
    expect(texts(h.renders[0].el)).toContain('When families disapprove — is the match bad?')

    const long =
      'Why anniversaries spark fights — timing compatibility for couples who plan everything'
    await GET(req(`/api/social/card?v=compatibility&h=H&t=${encodeURIComponent(long)}`))
    const sub = texts(h.renders[1].el).find((s) => s.startsWith('Why anniversaries'))!
    expect(sub).toBe('Why anniversaries spark fights — timing compatibility for…')
    expect(sub.length).toBeLessThanOrEqual(64)
    // 잘린 자리 앞은 온전한 단어.
    expect(long.startsWith(sub.slice(0, -1))).toBe(true)
    expect(long.charAt(sub.length - 1)).toBe(' ')
    // 두 줄로 감싸는 폭.
    expect(styleOf(h.renders[1].el, sub)).toMatchObject({ fontSize: 37, maxWidth: 904 })
  })

  it('정확히 64자면 그대로(말줄임 없음)', async () => {
    const t64 = `${'word '.repeat(12)}abcd`
    expect(t64).toHaveLength(64)
    await GET(req(`/api/social/card?v=saju&h=H&t=${encodeURIComponent(t64)}`))
    expect(texts(h.renders[0].el)).toContain(t64)
  })

  it('푸터는 도메인 + /free (기본 카드·CTA 슬라이드)', async () => {
    await GET(req('/api/social/card?v=saju&t=T&h=H'))
    await GET(req('/api/social/card?s=slide&v=saju&i=5&n=5&k=cta&t=free%20reading'))
    for (const r of h.renders) {
      const footer = texts(r.el).find((s) => s.startsWith('Free — just your birthday · '))
      expect(footer).toMatch(/^Free — just your birthday · [^ ]+\/free$/)
    }
  })

  it('캘린더 글리프(土)는 잘리지 않게 프레임 안에, 다른 버티컬은 기존 모서리 배치', async () => {
    await GET(req(`/api/social/card?v=calendar&t=T&h=H&g=${encodeURIComponent('土')}`))
    const cal = styleOf(h.renders[0].el, '土')!
    expect(cal).toMatchObject({ position: 'absolute', right: 88, bottom: 170, fontSize: 300 })
    await GET(req(`/api/social/card?v=zodiac&t=T&h=H&g=${encodeURIComponent('午')}`))
    expect(styleOf(h.renders[1].el, '午')).toMatchObject({
      right: -30,
      bottom: -140,
      fontSize: 560,
    })
    await GET(req(`/api/social/card?v=saju&t=T&h=H&g=${encodeURIComponent('戊午')}`))
    expect(styleOf(h.renders[2].el, '戊午')).toMatchObject({ fontSize: 400 })
    // 슬라이드 배경도 같은 규칙.
    await GET(
      req(
        `/api/social/card?s=slide&v=calendar&i=2&n=3&k=detail&t=T&b=B&g=${encodeURIComponent('土')}`
      )
    )
    expect(styleOf(h.renders[3].el, '土')).toMatchObject({ right: 88, bottom: 170 })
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

  it('헤드라인은 HeavyKR → HeavyHan(한자·콜론용 900) 순 — 보조 폰트는 헤드라인 글자로 받는다', async () => {
    vi.mocked(loadOgFonts).mockClear()
    vi.mocked(loadOgFontsWithHeavyHan).mockClear()
    const text = '2027 is 丁未: yin Fire over Goat'
    await GET(req(socialBeatImageUrl({ category: 'zodiac', text, index: 2, glyph: '丁未' })))
    expect(styleOf(h.renders[0].el, text)).toMatchObject({
      fontFamily: 'HeavyKR, HeavyHan, sans-serif',
      fontWeight: 800,
    })
    expect(vi.mocked(loadOgFontsWithHeavyHan).mock.calls[0][0]).toBe(text)
    expect(vi.mocked(loadOgFonts)).not.toHaveBeenCalled()
  })

  it('두 글자 글리프(丁未)는 비트에서 잘리지 않게 프레임 안에 — 한 글자는 기존 모서리 배치', async () => {
    await GET(
      req(socialBeatImageUrl({ category: 'zodiac', text: 'Fire Goat', index: 1, glyph: '丁未' }))
    )
    expect(styleOf(h.renders[0].el, '丁未')).toMatchObject({
      right: 88,
      bottom: 170,
      fontSize: 200,
    })
    await GET(
      req(socialBeatImageUrl({ category: 'saju', text: 'Water day', index: 1, glyph: '四柱' }))
    )
    expect(styleOf(h.renders[1].el, '四柱')).toMatchObject({
      right: 88,
      bottom: 170,
      fontSize: 200,
    })
    await GET(req(socialBeatImageUrl({ category: 'zodiac', text: 'Horse', index: 1, glyph: '午' })))
    expect(styleOf(h.renders[2].el, '午')).toMatchObject({
      right: -30,
      bottom: -140,
      fontSize: 720,
    })
  })
})

describe('GET /api/social/card — 영어 전용 기본값', () => {
  afterEach(() => {
    loc.koOn = false
  })

  it('lang 이 없으면 영어 카드(미국 독자) — 영어 전용 중엔 lang=ko 여도 영어', async () => {
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line'))
    const en = texts(h.renders[0].el).join(' ')
    expect(en).toContain('KOREAN ASTROLOGY (SAJU)')
    expect(en).toContain('Free — just your birthday')
    expect(en).not.toMatch(/[가-힣]/)

    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=ko'))
    expect(texts(h.renders[1].el).join(' ')).not.toMatch(/[가-힣]/)
  })

  it('영어 전용 중엔 변형(s=slide · s=beat)도 lang=ko 여도 영어', async () => {
    await GET(req('/api/social/card?s=slide&v=saju&i=1&n=3&k=detail&t=Fire&b=Hold&lang=ko'))
    await GET(req('/api/social/card?s=beat&v=saju&t=Fire%20Horse&lang=ko'))
    for (const r of h.renders) expect(texts(r.el).join(' ')).not.toMatch(/[가-힣]/)
    expect(texts(h.renders[0].el).join(' ')).toContain('KOREAN ASTROLOGY (SAJU)')
  })

  it('KO 를 다시 켜면 한국어 카드는 lang=ko 를 명시할 때만', async () => {
    loc.koOn = true
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line'))
    expect(texts(h.renders[0].el).join(' ')).not.toMatch(/[가-힣]/)
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=ko'))
    expect(texts(h.renders[1].el).join(' ')).toContain('사주 · 오늘의 일진')
    await GET(req('/api/social/card?s=slide&v=saju&i=1&n=3&k=detail&t=Fire&b=Hold&lang=ko'))
    expect(texts(h.renders[2].el).join(' ')).toContain('사주 · 오늘의 일진')
  })
})

describe('GET /api/social/card — legacy Ipchun countdown story (s=story · k=countdown)', () => {
  const headline = encodeURIComponent('Days until your Korean new year: 39')

  it('draws the labeled ET/PT lines under the headline and drops a line the drawn-text rules reject', async () => {
    const li = encodeURIComponent('Eastern time:Wed Feb 3|8:46 PM;Money:a windfall is coming')
    const res = await GET(
      req(`/api/social/card?s=story&k=countdown&v=saju&t=Ipchun&h=${headline}&li=${li}`)
    )
    expect(res.status).toBe(200)
    const t = texts(h.renders[0].el)
    expect(t).toContain('Days until your Korean new year: 39')
    expect(t).toContain('Eastern time: Wed Feb 3, 8:46 PM')
    expect(t.join(' ')).not.toMatch(/windfall|Money/)
  })

  it('other stories never draw the li lines in the legacy frame', async () => {
    const li = encodeURIComponent('Eastern time:Wed Feb 3|8:46 PM')
    await GET(req(`/api/social/card?s=story&k=newpost&v=saju&t=Ipchun&h=${headline}&li=${li}`))
    expect(texts(h.renders[0].el).join(' ')).not.toContain('Eastern time')
  })
})

describe('GET /api/social/card — 디자인 스위치(ink 기본 · d=legacy · SOCIAL_CARD_DESIGN=legacy)', () => {
  beforeEach(() => {
    delete process.env.SOCIAL_CARD_DESIGN
  })

  const fontNames = (i = 0) => (h.renders[i].opts.fonts ?? []).map((f) => f.name)

  it('기본(env 없음 · d 없음) = ink — 번들 폰트만, 레거시 폰트 로더는 안 부른다', async () => {
    vi.mocked(loadOgFonts).mockClear()
    const res = await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&lang=en'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(res.headers.get('cache-control')).toContain('max-age=86400')
    expect(h.renders).toHaveLength(1)
    expect(h.renders[0].opts).toMatchObject({ width: 1080, height: 1350 })
    expect(new Set(fontNames())).toEqual(new Set(['InkSerif', 'InkSans', 'InkHanja']))
    expect(loadOgFonts).not.toHaveBeenCalled()
    // ink 트리는 컴포넌트(계획된 줄) — 문자열은 props 깊숙이 있다. 실제 픽셀은 inkRender.test 가 satori 로 그린다.
    const all = deepStrings(h.renders[0].el)
    expect(all).toEqual(expect.arrayContaining(['Hold', 'the', 'line']))
    expect(all).not.toContain('KOREAN ASTROLOGY (SAJU)')
  })

  it('d=legacy 면 그 URL 만 예전 카드', async () => {
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&d=legacy'))
    expect(texts(h.renders[0].el)).toContain('KOREAN ASTROLOGY (SAJU)')
    expect(h.renders[0].opts.fonts).toBeUndefined()
  })

  it('SOCIAL_CARD_DESIGN=legacy 는 d=ink 보다 우선(킬 스위치 — 저장된 URL 도 롤백)', async () => {
    process.env.SOCIAL_CARD_DESIGN = 'legacy'
    await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line&d=ink'))
    expect(texts(h.renders[0].el)).toContain('KOREAN ASTROLOGY (SAJU)')
  })

  it('fmt=jpg ⇒ JPEG, 종이 색으로 flatten(밤 종이 = 남색)', async () => {
    const res = await GET(
      req('/api/social/card?v=tarot&t=The%20Star&h=Quiet%20hope&a=tarot%3A17&tone=night&fmt=jpg')
    )
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(h.flattens).toEqual([{ background: '#1b2030' }])
  })

  it('s=story · s=cover = 1080×1920 JPEG, s=beat = 1080×1920 PNG(video.ts 계약)', async () => {
    const story = await GET(
      req('/api/social/card?s=story&v=saju&t=Wood%20Rat%20day&h=Start%20small')
    )
    const cover = await GET(req('/api/social/card?s=cover&v=saju&h=Start%20small&a=el%3Awood'))
    const beat = await GET(req('/api/social/card?s=beat&v=saju&t=Start%20small&i=2&n=5'))
    expect(story.headers.get('content-type')).toBe('image/jpeg')
    expect(cover.headers.get('content-type')).toBe('image/jpeg')
    expect(beat.headers.get('content-type')).toBe('image/png')
    for (const r of h.renders) expect(r.opts).toMatchObject({ width: 1080, height: 1920 })
    expect(h.sharpCalls).toHaveLength(2)
  })

  it('s=story · s=cover 도 킬 스위치 뒤엔 레거시 세로 프레임(JPEG) — 404·빈 이미지 없음', async () => {
    process.env.SOCIAL_CARD_DESIGN = 'legacy'
    const res = await GET(req('/api/social/card?s=story&v=saju&t=Wood%20Rat%20day&h=Start%20small'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(h.renders[0].opts).toMatchObject({ width: 1080, height: 1920 })
    expect(texts(h.renders[0].el).join(' ')).toContain('Start small')
  })

  it('ink 렌더가 빈 본문이면(삼켜진 satori 오류) 같은 요청을 레거시로 그린다', async () => {
    h.emptyOnce = true
    const res = await GET(req('/api/social/card?v=saju&t=Fire%20Horse&h=Hold%20the%20line'))
    expect(res.status).toBe(200)
    expect(h.renders).toHaveLength(2)
    expect(texts(h.renders[1].el)).toContain('KOREAN ASTROLOGY (SAJU)')
  })

  it('ink 렌더 실패 로그에는 원본 s 대신 아는 변형 이름이나 앞 32자만 남긴다(공개 라우트)', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
    try {
      const junk = 'Z'.repeat(500) + '\n\u0007tail'
      h.emptyOnce = true
      await GET(req(`/api/social/card?s=${encodeURIComponent(junk)}&v=saju&t=x&h=Rest`))
      h.emptyOnce = true
      await GET(req('/api/social/card?s=beat&v=saju&t=Rest%20today&i=1&n=4'))
      const failed = warn.mock.calls.filter(([msg]) => String(msg).includes('ink render failed'))
      expect(failed.map(([, meta]) => (meta as { variant: string }).variant)).toEqual([
        'Z'.repeat(32),
        'beat',
      ])
    } finally {
      warn.mockRestore()
    }
  })

  it('한국어 카드(KO 켜짐 + lang=ko)는 레거시 — ink 폰트엔 한글이 없다', async () => {
    loc.koOn = true
    try {
      await GET(req('/api/social/card?v=saju&t=x&h=%ED%95%9C%EA%B8%80&lang=ko'))
      expect(h.renders[0].opts.fonts).toBeUndefined()
    } finally {
      loc.koOn = false
    }
  })

  it('이상한 입력(이모지·한글·긴 글·틀린 a/tone/p/days)도 200 — 화이트리스트 밖은 버린다', async () => {
    const long = 'word '.repeat(400)
    const qs = [
      `v=nope&h=${encodeURIComponent('🔥 불 Fire ÿ ' + long)}&t=${encodeURIComponent(long)}`,
      'a=animal%3Acat%3Afire&tone=purple&p=%E7%94%B2&days=Mon1%E7%94%B2%E5%AD%90&g=%F0%9F%90%89%E7%94%B2',
      's=slide&k=detail&i=99&n=0&t=' + encodeURIComponent(long) + '&b=' + encodeURIComponent(long),
      's=story&li=' +
        encodeURIComponent('Good:' + long + ';x') +
        '&dl=' +
        encodeURIComponent('<b>'),
      's=cover&a=' + encodeURIComponent('tarot:99') + '&h=' + encodeURIComponent(long),
      's=beat&t=&i=-3',
    ]
    for (const q of qs) {
      const res = await GET(req(`/api/social/card?${q}`))
      expect(res.status, q).toBe(200)
    }
    // 레거시로 떨어진 요청 없음 — 전부 ink 폰트
    for (let i = 0; i < h.renders.length; i++) expect(fontNames(i)).toContain('InkSerif')
  })
})
