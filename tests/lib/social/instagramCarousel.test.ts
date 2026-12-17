// tests/lib/social/instagramCarousel.test.ts
//
// Instagram 어댑터 — 미디어 우선순위(릴스 > 캐러셀 > 단일 이미지)와 캐러셀 호출
// 순서(자식 컨테이너 → CAROUSEL 컨테이너 → media_publish), 게시 확정 전 실패 시
// 같은 호출에서 단일 이미지 폴백, 결과 불명(5xx·네트워크)이면 폴백하지 않음.
// fetch 는 전부 mock — 네트워크 없음.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { instagramAdapter } from '@/lib/social/publish/instagram'
import { composeText, composeTextForThreads } from '@/lib/social/publish/types'

type Call = { url: string; params: Record<string, string> }
type Responder = (call: Call, index: number) => Response | Promise<Response>

const calls: Call[] = []
let responder: Responder

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function endpoint(c: Call): 'media' | 'media_publish' | 'status' {
  if (c.url.includes('fields=status_code')) return 'status'
  return c.url.endsWith('/media_publish') ? 'media_publish' : 'media'
}

/** 기본: 모든 컨테이너 생성 성공(id 순번), 게시 성공. */
function okResponder(): Responder {
  let n = 0
  return (c) => {
    if (endpoint(c) === 'media_publish') return json({ id: `POST_${c.params.creation_id}` })
    n += 1
    return json({ id: `C${n}` })
  }
}

const SLIDES = [1, 2, 3, 4, 5].map((i) => `https://destinypal.com/api/social/card?s=slide&i=${i}`)
const CARD = 'https://destinypal.com/api/social/card?v=saju'

beforeEach(() => {
  calls.length = 0
  responder = okResponder()
  process.env.IG_USER_ID = '1784'
  process.env.IG_ACCESS_TOKEN = 'env-token'
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const params = Object.fromEntries(new URLSearchParams(init?.body ? String(init.body) : ''))
      const call = { url: String(url), params }
      calls.push(call)
      return responder(call, calls.length - 1)
    })
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  delete process.env.IG_USER_ID
  delete process.env.IG_ACCESS_TOKEN
})

describe('Instagram carousel — happy path', () => {
  it('자식 컨테이너(순차) → CAROUSEL 컨테이너 → media_publish', async () => {
    const res = await instagramAdapter.publish({
      caption: 'Three quiet signals for a Water day.',
      hashtags: ['#koreanastrology', '#saju'],
      imageUrl: CARD,
      carouselImageUrls: SLIDES,
    })

    expect(res).toMatchObject({ ok: true, platform: 'instagram', mediaKind: 'carousel' })
    expect(calls).toHaveLength(SLIDES.length + 2)

    // 1) 자식 — 슬라이드 순서대로, 캡션 없음, is_carousel_item=true.
    SLIDES.forEach((u, i) => {
      const c = calls[i]
      expect(c.url).toBe('https://graph.instagram.com/v21.0/1784/media')
      expect(c.params).toEqual({ image_url: u, is_carousel_item: 'true', access_token: 'tok' })
    })
    // 2) 부모 — children 은 자식 id 를 순서대로 콤마로.
    const parent = calls[SLIDES.length]
    expect(parent.url).toBe('https://graph.instagram.com/v21.0/1784/media')
    expect(parent.params.media_type).toBe('CAROUSEL')
    expect(parent.params.children).toBe('C1,C2,C3,C4,C5')
    expect(parent.params.caption).toBe(
      'Three quiet signals for a Water day.\n\n#koreanastrology #saju'
    )
    expect(parent.params.image_url).toBeUndefined()
    // 3) 게시 — 부모 컨테이너 id.
    const pub = calls[SLIDES.length + 1]
    expect(pub.url).toBe('https://graph.instagram.com/v21.0/1784/media_publish')
    expect(pub.params).toEqual({ creation_id: 'C6', access_token: 'tok' })
    expect(res.externalId).toBe('POST_C6')
  })

  it('게시가 9007(미준비)이면 백오프 후 재시도해 성공', async () => {
    vi.useFakeTimers()
    const base = okResponder()
    let publishTries = 0
    responder = (c, i) => {
      if (endpoint(c) === 'media_publish') {
        publishTries += 1
        if (publishTries === 1) {
          return json({ error: { code: 9007, message: 'Media ID is not available' } }, 400)
        }
      }
      return base(c, i)
    }
    const p = instagramAdapter.publish({
      caption: 'c',
      hashtags: [],
      imageUrl: CARD,
      carouselImageUrls: SLIDES.slice(0, 3),
    })
    await vi.runAllTimersAsync()
    const res = await p
    expect(res).toMatchObject({ ok: true, mediaKind: 'carousel' })
    expect(publishTries).toBe(2)
    // 단일 이미지 폴백 없음.
    expect(calls.filter((c) => c.params.image_url === CARD)).toHaveLength(0)
  })
})

describe('Instagram carousel — 폴백', () => {
  function singleImageCalls() {
    return calls.filter((c) => endpoint(c) === 'media' && c.params.image_url === CARD)
  }

  it('자식 컨테이너 실패 ⇒ 같은 호출에서 단일 이미지로 게시', async () => {
    const base = okResponder()
    responder = (c, i) => {
      if (c.params.is_carousel_item && c.params.image_url === SLIDES[2]) {
        return json({ error: { message: 'Invalid image' } }, 400)
      }
      return base(c, i)
    }
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: ['#koreanastrology'],
      imageUrl: CARD,
      carouselImageUrls: SLIDES,
    })
    expect(res).toMatchObject({ ok: true, mediaKind: 'image' })
    // CAROUSEL 컨테이너는 만들지 않았다.
    expect(calls.some((c) => c.params.media_type === 'CAROUSEL')).toBe(false)
    const single = singleImageCalls()
    expect(single).toHaveLength(1)
    expect(single[0].params).toEqual({
      image_url: CARD,
      caption: 'cap\n\n#koreanastrology',
      access_token: 'tok',
    })
    // 게시는 단 한 번(단일 이미지 컨테이너).
    const pubs = calls.filter((c) => endpoint(c) === 'media_publish')
    expect(pubs).toHaveLength(1)
  })

  it('CAROUSEL 컨테이너 실패(영구 4xx) ⇒ 단일 이미지 폴백', async () => {
    const base = okResponder()
    responder = (c, i) => {
      if (c.params.media_type === 'CAROUSEL') return json({ error: { code: 100 } }, 400)
      return base(c, i)
    }
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      imageUrl: CARD,
      carouselImageUrls: SLIDES.slice(0, 2),
    })
    expect(res).toMatchObject({ ok: true, mediaKind: 'image' })
    expect(singleImageCalls()).toHaveLength(1)
  })

  it('캐러셀 media_publish 가 영구 4xx 로 거절 ⇒ 단일 이미지 폴백(게시 안 됨이 확실)', async () => {
    const base = okResponder()
    responder = (c, i) => {
      if (endpoint(c) === 'media_publish' && c.params.creation_id === 'C3') {
        return json({ error: { code: 100, message: 'Invalid parameter' } }, 400)
      }
      return base(c, i)
    }
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      imageUrl: CARD,
      carouselImageUrls: SLIDES.slice(0, 2),
    })
    expect(res).toMatchObject({ ok: true, mediaKind: 'image' })
    const pubs = calls.filter((c) => endpoint(c) === 'media_publish')
    expect(pubs.map((c) => c.params.creation_id)).toEqual(['C3', 'C4'])
  })

  it('캐러셀 media_publish 에 5xx 가 끼면(게시 여부 불명) 폴백하지 않고 실패 반환', async () => {
    vi.useFakeTimers()
    const base = okResponder()
    let tries = 0
    responder = (c, i) => {
      if (endpoint(c) === 'media_publish') {
        tries += 1
        return tries === 1
          ? new Response('upstream error', { status: 502 })
          : json({ error: { code: 100 } }, 400)
      }
      return base(c, i)
    }
    const p = instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      imageUrl: CARD,
      carouselImageUrls: SLIDES.slice(0, 2),
    })
    await vi.runAllTimersAsync()
    const res = await p
    expect(res.ok).toBe(false)
    expect(res.error).toMatch(/^publish: 400/)
    expect(singleImageCalls()).toHaveLength(0)
  })

  it('캐러셀 media_publish 네트워크 예외(결과 불명) ⇒ 폴백하지 않음', async () => {
    const base = okResponder()
    responder = (c, i) => {
      if (endpoint(c) === 'media_publish') throw new Error('socket hang up')
      return base(c, i)
    }
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      imageUrl: CARD,
      carouselImageUrls: SLIDES.slice(0, 2),
    })
    expect(res).toMatchObject({ ok: false, error: 'socket hang up' })
    expect(singleImageCalls()).toHaveLength(0)
  })

  it('폴백할 단일 이미지가 없으면 캐러셀 오류를 그대로 반환', async () => {
    responder = (c) => {
      if (c.params.is_carousel_item) return json({ error: { message: 'bad' } }, 400)
      return json({ id: 'X' })
    }
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      carouselImageUrls: SLIDES.slice(0, 2),
    })
    expect(res.ok).toBe(false)
    expect(res.error).toMatch(/^carousel item 1: 400/)
    expect(calls.filter((c) => endpoint(c) === 'media_publish')).toHaveLength(0)
  })
})

describe('Instagram — 미디어 우선순위', () => {
  it('릴스(videoUrl)가 캐러셀보다 우선 — 캐러셀 호출 없음', async () => {
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      imageUrl: CARD,
      videoUrl: 'https://blob.example/reel.mp4',
      carouselImageUrls: SLIDES,
    })
    expect(res).toMatchObject({ ok: true, mediaKind: 'reel' })
    // 컨테이너 → 상태 조회(okResponder 는 status_code 없음 ⇒ 예전 방식) → 게시
    expect(calls).toHaveLength(3)
    expect(calls[0].params).toMatchObject({
      media_type: 'REELS',
      video_url: 'https://blob.example/reel.mp4',
      share_to_feed: 'true',
    })
    expect(calls.some((c) => c.params.is_carousel_item)).toBe(false)
    // 커버 URL 이 없으면 cover_url 도 없다(IG 가 첫 프레임을 쓴다).
    expect(calls[0].params.cover_url).toBeUndefined()
  })

  it('릴스 커버(coverUrl) ⇒ REELS 컨테이너의 cover_url (그리드 타일 = ink 커버 JPEG)', async () => {
    const cover = 'https://destinypal.com/api/social/card?s=cover&v=saju&h=x&a=el%3Awood&tone=wood'
    const res = await instagramAdapter.publish({
      caption: 'cap',
      hashtags: [],
      imageUrl: CARD,
      videoUrl: 'https://blob.example/reel.mp4',
      coverUrl: cover,
    })
    expect(res).toMatchObject({ ok: true, mediaKind: 'reel' })
    expect(calls[0].params).toMatchObject({ media_type: 'REELS', cover_url: cover })
    // 커버는 릴스에만 — 다른 호출엔 없다.
    expect(calls.slice(1).some((c) => c.params.cover_url)).toBe(false)
  })

  it('슬라이드가 2장 미만·10장 초과·상대경로면 캐러셀이 아니라 단일 이미지', async () => {
    for (const carouselImageUrls of [
      SLIDES.slice(0, 1),
      Array(11).fill(SLIDES[0]),
      ['/api/social/card?s=slide&i=1', '/api/social/card?s=slide&i=2'],
    ]) {
      calls.length = 0
      responder = okResponder()
      const res = await instagramAdapter.publish({
        caption: 'cap',
        hashtags: [],
        imageUrl: CARD,
        carouselImageUrls,
      })
      expect(res).toMatchObject({ ok: true, mediaKind: 'image' })
      expect(calls.some((c) => c.params.is_carousel_item)).toBe(false)
    }
  })

  it('미디어가 하나도 없으면 unsupported(호출 없음)', async () => {
    const res = await instagramAdapter.publish({ caption: 'cap', hashtags: [] })
    expect(res).toMatchObject({ ok: false, skipped: 'unsupported' })
    expect(calls).toHaveLength(0)
  })

  it('env 미설정이면 not_configured', async () => {
    delete process.env.IG_USER_ID
    const res = await instagramAdapter.publish({ caption: 'c', hashtags: [], imageUrl: CARD })
    expect(res).toMatchObject({ ok: false, skipped: 'not_configured' })
    expect(calls).toHaveLength(0)
  })
})

describe('본문 URL·도메인 백스톱 (IG composeText · Threads)', () => {
  it('IG 캡션에서 http(s)·www·맨 도메인·이메일을 지우고 태그는 유지', () => {
    const text = composeText({
      caption:
        'Your Water day, decoded.\nFree reading 👉 https://destinypal.com/free\nor visit destinypal.com today. Mail hi@destinypal.com or www.destinypal.com/x',
      hashtags: ['#koreanastrology', '#saju'],
    })
    expect(text).not.toMatch(/https?:|www\.|destinypal\.com|@destinypal/i)
    expect(text).toContain('Your Water day, decoded.')
    expect(text).toContain('or visit today.')
    expect(text.endsWith('#koreanastrology #saju')).toBe(true)
  })

  it('도메인처럼 보이지 않는 단어는 건드리지 않는다', () => {
    const caption = 'A calm company day — Node.js fans and e.g. coffee lovers, apple pie too.'
    expect(composeText({ caption, hashtags: [] })).toBe(caption)
  })

  it('Threads 도 맨 도메인을 지운다', () => {
    const { text, trimmed } = composeTextForThreads({
      caption: 'free reading — link in bio. or go to destinypal.com',
      hashtags: [],
    })
    expect(text).toBe('free reading — link in bio. or go to')
    expect(trimmed).toBe(true)
  })

  it('IG 게시 캡션에도 백스톱이 적용된다', async () => {
    await instagramAdapter.publish({
      caption: 'Tap in at destinypal.com',
      hashtags: ['#koreanastrology'],
      imageUrl: CARD,
    })
    expect(calls[0].params.caption).toBe('Tap in at\n\n#koreanastrology')
  })
})

describe('Instagram reel — container status + image fallback', () => {
  const REEL = {
    caption: 'cap',
    hashtags: [],
    imageUrl: CARD,
    videoUrl: 'https://blob.example/reel.mp4',
  }
  const statusResponder =
    (codes: string[], publishStatus = 200): Responder =>
    (c) => {
      if (endpoint(c) === 'status') return json({ status_code: codes.shift() ?? 'IN_PROGRESS' })
      if (endpoint(c) === 'media_publish') {
        return publishStatus === 200
          ? json({ id: `POST_${c.params.creation_id}` })
          : json({ error: { message: 'x' } }, publishStatus)
      }
      return json({ id: c.params.media_type === 'REELS' ? 'REEL1' : 'IMG1' })
    }

  it('FINISHED → media_publish once', async () => {
    responder = statusResponder(['FINISHED'])
    const res = await instagramAdapter.publish(REEL)
    expect(res).toMatchObject({ ok: true, mediaKind: 'reel', externalId: 'POST_REEL1' })
    expect(calls.map(endpoint)).toEqual(['media', 'status', 'media_publish'])
  })

  it('container ERROR → falls back to the single card image in the same call', async () => {
    responder = statusResponder(['ERROR'])
    const res = await instagramAdapter.publish(REEL)
    expect(res).toMatchObject({ ok: true, mediaKind: 'image', externalId: 'POST_IMG1' })
    // 릴스 컨테이너는 게시되지 않는다
    expect(calls.filter((c) => endpoint(c) === 'media_publish')).toHaveLength(1)
    expect(calls.filter((c) => endpoint(c) === 'media_publish')[0].params.creation_id).toBe('IMG1')
  })

  it('still encoding after the budget → no reel publish, image fallback', async () => {
    vi.useFakeTimers()
    responder = statusResponder([])
    const p = instagramAdapter.publish(REEL)
    await vi.advanceTimersByTimeAsync(120_000)
    const res = await p
    expect(res).toMatchObject({ ok: true, mediaKind: 'image' })
    const published = calls.filter((c) => endpoint(c) === 'media_publish')
    expect(published.map((c) => c.params.creation_id)).toEqual(['IMG1'])
  })

  it('media_publish 5xx on the reel → uncertain, no fallback (no double post)', async () => {
    vi.useFakeTimers()
    responder = statusResponder(['FINISHED'], 500)
    const p = instagramAdapter.publish(REEL)
    await vi.advanceTimersByTimeAsync(60_000)
    const res = await p
    expect(res).toMatchObject({ ok: false, uncertain: true })
    expect(calls.filter((c) => c.params.image_url === CARD)).toHaveLength(0)
  })
})
