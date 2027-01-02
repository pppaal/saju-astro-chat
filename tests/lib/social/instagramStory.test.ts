// tests/lib/social/instagramStory.test.ts
//
// Instagram 스토리 게시(publishInstagramStory) — 컨테이너(media_type=STORIES + image_url, 캡션 없음) →
// media_publish, 미준비(9007) 백오프 재시도, 결과 불명(게시 단계 5xx·네트워크) 구분, 오류 코드에
// 토큰·본문 원문이 남지 않음. fetch 는 전부 mock — 네트워크 없음.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok-secret') }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { publishInstagramStory, storyErrorCode } from '@/lib/social/publish/instagram'
import { getIgAccessToken } from '@/lib/social/igToken'

type Call = { url: string; params: Record<string, string> }
type Responder = (call: Call, index: number) => Response | Promise<Response>

const calls: Call[] = []
let responder: Responder

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const NOT_READY = {
  error: { message: 'Media ID is not available', code: 9007, error_subcode: 2207027 },
}

const STORY = 'https://destinypal.com/api/social/card?s=story&v=saju&a=ring%3A1&lang=en'

function okResponder(): Responder {
  return (c) =>
    c.url.endsWith('/media_publish') ? json({ id: 'STORY_1' }) : json({ id: 'CONTAINER_1' })
}

beforeEach(() => {
  calls.length = 0
  responder = okResponder()
  process.env.IG_USER_ID = '1784'
  process.env.IG_ACCESS_TOKEN = 'env-token'
  vi.mocked(getIgAccessToken).mockResolvedValue('tok-secret')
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

describe('publishInstagramStory — container + publish', () => {
  it('STORIES 컨테이너(image_url, 캡션·스티커 없음) → media_publish(creation_id)', async () => {
    const res = await publishInstagramStory(STORY)
    expect(res).toEqual({ ok: true, id: 'STORY_1' })
    expect(calls).toHaveLength(2)

    expect(calls[0].url).toBe('https://graph.instagram.com/v27.0/1784/media')
    expect(calls[0].params).toEqual({
      media_type: 'STORIES',
      image_url: STORY,
      access_token: 'tok-secret',
    })
    expect(calls[0].params).not.toHaveProperty('caption')

    expect(calls[1].url).toBe('https://graph.instagram.com/v27.0/1784/media_publish')
    expect(calls[1].params).toEqual({ creation_id: 'CONTAINER_1', access_token: 'tok-secret' })
  })

  it('미준비(9007)면 피드와 같은 백오프로 media_publish 만 다시 — 컨테이너는 한 번', async () => {
    vi.useFakeTimers()
    let pubTries = 0
    responder = (c) => {
      if (!c.url.endsWith('/media_publish')) return json({ id: 'CONTAINER_1' })
      pubTries += 1
      return pubTries < 3 ? json(NOT_READY, 400) : json({ id: 'STORY_9' })
    }
    const p = publishInstagramStory(STORY)
    await vi.advanceTimersByTimeAsync(1500 + 4000)
    await expect(p).resolves.toEqual({ ok: true, id: 'STORY_9' })
    expect(calls.filter((c) => c.url.endsWith('/media')).length).toBe(1)
    expect(pubTries).toBe(3)
  })

  it('끝까지 미준비면 확정 실패(publish_not_ready, 결과 불명 아님 — 다음 슬롯이 재시도)', async () => {
    vi.useFakeTimers()
    responder = (c) =>
      c.url.endsWith('/media_publish') ? json(NOT_READY, 400) : json({ id: 'CONTAINER_1' })
    const p = publishInstagramStory(STORY)
    await vi.advanceTimersByTimeAsync(1500 + 4000 + 8000)
    await expect(p).resolves.toEqual({ ok: false, code: 'publish_not_ready', uncertain: false })
    expect(calls.filter((c) => c.url.endsWith('/media_publish')).length).toBe(4)
  })

  it('게시 단계 5xx 는 결과 불명(uncertain) — 실제로 올라갔을 수 있다', async () => {
    vi.useFakeTimers()
    responder = (c) =>
      c.url.endsWith('/media_publish')
        ? json({ error: { message: 'oops', code: 2 } }, 500)
        : json({ id: 'CONTAINER_1' })
    const p = publishInstagramStory(STORY)
    await vi.advanceTimersByTimeAsync(1500 + 4000 + 8000)
    const res = await p
    expect(res).toMatchObject({ ok: false, uncertain: true })
    expect(res.ok === false && res.code).toBe('publish_500_m2')
  })

  it('게시 단계 네트워크 예외도 결과 불명', async () => {
    responder = (c) => {
      if (c.url.endsWith('/media_publish')) throw new TypeError('fetch failed')
      return json({ id: 'CONTAINER_1' })
    }
    await expect(publishInstagramStory(STORY)).resolves.toEqual({
      ok: false,
      code: 'publish_network',
      uncertain: true,
    })
  })

  it('컨테이너 거절(예: 스토리 권한 없음)은 확정 실패 + 코드만, 게시 호출 없음', async () => {
    responder = () =>
      json(
        {
          error: {
            message: 'Application does not have permission for this action tok-secret',
            code: 10,
            error_subcode: 2207050,
          },
        },
        400
      )
    const res = await publishInstagramStory(STORY)
    expect(res).toEqual({ ok: false, code: 'container_400_m10_2207050', uncertain: false })
    // 거절된 컨테이너는 이전 버전으로 한 번 더 — 둘 다 컨테이너 요청뿐이다.
    expect(calls.map((c) => c.url.split('/').slice(3).join('/'))).toEqual([
      expect.stringMatching(/^v2[2-9]\.0\/[^/]+\/media$/),
      expect.stringMatching(/^v21\.0\/[^/]+\/media$/),
    ])
    // 코드에는 토큰·본문 원문이 없다.
    expect(JSON.stringify(res)).not.toContain('tok-secret')
    expect(JSON.stringify(res)).not.toContain('permission')
  })

  it('컨테이너 단계 네트워크 예외는 게시 안 됨이 확실(container_network)', async () => {
    responder = () => {
      throw new TypeError('fetch failed')
    }
    await expect(publishInstagramStory(STORY)).resolves.toEqual({
      ok: false,
      code: 'container_network',
      uncertain: false,
    })
  })

  it('컨테이너 id 가 없으면 container_no_id', async () => {
    responder = () => json({})
    await expect(publishInstagramStory(STORY)).resolves.toEqual({
      ok: false,
      code: 'container_no_id',
      uncertain: false,
    })
  })

  it('설정이 없거나 https 이미지가 아니면 Meta 를 부르지 않는다', async () => {
    vi.mocked(getIgAccessToken).mockResolvedValue(null as never)
    await expect(publishInstagramStory(STORY)).resolves.toEqual({
      ok: false,
      code: 'not_configured',
      uncertain: false,
    })
    vi.mocked(getIgAccessToken).mockResolvedValue('tok-secret')
    await expect(
      publishInstagramStory('http://localhost:3000/api/social/card?s=story')
    ).resolves.toEqual({ ok: false, code: 'bad_image_url', uncertain: false })
    await expect(publishInstagramStory('/api/social/card?s=story')).resolves.toMatchObject({
      code: 'bad_image_url',
    })
    expect(calls).toHaveLength(0)
  })
})

describe('storyErrorCode', () => {
  it('단계 + 상태 + Meta code/subcode 만, 영문 소문자·숫자·밑줄', () => {
    expect(storyErrorCode('container', 'container: 400 {"error":{"code":36003}}')).toBe(
      'container_400_m36003'
    )
    expect(storyErrorCode('publish', 'publish: 403 forbidden')).toBe('publish_403')
    expect(storyErrorCode('publish', 'publish: 400 {"error":{"code":9007}}')).toBe(
      'publish_not_ready'
    )
    expect(storyErrorCode('container', 'container: no creation id')).toBe('container_no_id')
    expect(storyErrorCode('publish', 'weird')).toBe('publish_error')
    for (const s of ['a: 400 access_token=abc', 'x: 500 <html>secret</html>']) {
      expect(storyErrorCode('publish', s)).toMatch(/^[a-z0-9_]+$/)
    }
  })
})
