// From the stored comic to the platforms: what the adapters get, the Threads carousel, the spoken text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

const kept = new Map<string, unknown>()
vi.mock('@/lib/cache/redis-cache', async (real) => ({
  ...(await real<object>()),
  cacheGet: vi.fn(async (k: string) => kept.get(k) ?? null),
  cacheSet: vi.fn(async (k: string, v: unknown) => Boolean(kept.set(k, v))),
}))

import { buildPublishInput, comicAltTexts } from '@/lib/social/publish/input'
import { instagramAdapter } from '@/lib/social/publish/instagram'
import { readTopicRefused, threadsAdapter } from '@/lib/social/publish/threads'
import type { PublishInput } from '@/lib/social/publish/types'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import type { SocialToon } from '@/lib/social/types'
import { STARTER } from '@/lib/social/toon/starter'
import { comic } from './fixture'

interface Call {
  url: string
  method: string
  params: Record<string, string>
}
const calls: Call[] = []
let answer: (c: Call) => Response | undefined
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const draft = (on: SocialToon['on'], pictures = 3) =>
  buildToonDraft({
    date: '2027-01-20',
    on,
    series: 'sky',
    post: comic('sky', 9),
    pictures,
    source: 'writer',
    now: new Date(0),
  })
const input = (on: SocialToon['on'], pictures = 3): PublishInput => {
  const d = draft(on, pictures)
  return buildPublishInput(d, d.variants[0], on)
}

beforeEach(() => {
  vi.useFakeTimers()
  calls.length = 0
  kept.clear()
  answer = () => undefined
  vi.stubEnv('THREADS_USER_ID', '77')
  vi.stubEnv('THREADS_ACCESS_TOKEN', 'env')
  vi.stubEnv('IG_USER_ID', '88')
  vi.stubEnv('IG_ACCESS_TOKEN', 'env')
  let n = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = {
        url: String(url),
        method: init?.method ?? 'GET',
        params: Object.fromEntries(new URLSearchParams(init?.body ? String(init.body) : '')),
      }
      calls.push(call)
      const special = answer(call)
      if (special) return special
      if (call.method === 'GET') return json({ status: 'FINISHED', status_code: 'FINISHED' })
      if (/publish$/.test(call.url)) return json({ id: 'POST' })
      n += 1
      return json({ id: `C${n}` })
    })
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const run = async (adapter: typeof threadsAdapter, i: PublishInput) => {
  const p = adapter.publish(i)
  await vi.runAllTimersAsync()
  return p
}
const posts = () => calls.filter((c) => c.method === 'POST')
const published = () => calls.filter((c) => c.url.endsWith('/threads_publish'))

describe('what the platforms get', () => {
  it('Instagram: all pictures, tags, no single picture to fall back to', () => {
    const i = input('instagram')
    expect(i.carouselImageUrls).toHaveLength(3)
    expect(i.carouselImageUrls?.[0]).toMatch(
      /^https?:\/\/.+\/api\/social\/toon\/2027-01-20\/[0-9a-f-]{36}\/0$/
    )
    expect(i.imageUrl).toBeUndefined()
    expect(i.hashtags).toEqual(['#comic', '#funny'])
    expect(i.altTexts).toHaveLength(3)
    expect(i.altTexts?.[0]).toBe(`Picture 1 of 3. ${comic('sky', 9).altText}`)
  })
  it('every picture gets its own part of the spoken text', () => {
    const post = comic('sky', 9)
    post.altText =
      'Comic: Two stops. Title: "I MET MY HUSBAND" with Venus, happy Picture 1: Venus. Venus: "ME." Picture 2: Close-up: Venus. Picture 3: Saturn. Saturn: "Ma\'am."'
    expect(comicAltTexts(post, 4)).toEqual([
      'Picture 1 of 4. Comic: Two stops. Title: "I MET MY HUSBAND" with Venus, happy',
      'Picture 2 of 4. Venus. Venus: "ME."',
      'Picture 3 of 4. Close-up: Venus.',
      'Picture 4 of 4. Saturn. Saturn: "Ma\'am."',
    ])
    // one picture more than parts: it still says which one it is
    expect(comicAltTexts(post, 5)[4]).toBe('Picture 5 of 5.')
    expect(comicAltTexts({ ...post, altText: 'x'.repeat(5000) }, 1)[0]).toHaveLength(1000)
    expect(comicAltTexts({ ...post, altText: ' ' }, 3)).toEqual([])
  })
  it('a list of twelve: six animals for each grid, all of them on the new first picture', () => {
    const list = STARTER.find((c) => c.post.script.format === 'twelve')!
    const two = comicAltTexts(list.post, 3)
    expect(two[0]).toContain('The Rat: "')
    expect(two[0]).not.toContain('The Horse: "')
    expect(two[1]).toMatch(/^Picture 2 of 3\. The Horse: "/)
    expect(two[1]).toContain('The Pig: "')
    const script = { ...list.post.script, allTwelve: true } as typeof list.post.script
    const three = comicAltTexts({ ...list.post, script }, 4)
    expect(three[0]).toMatch(/twelve animals with their birth years/i)
    expect(three[1]).toContain('The Rat: "')
    expect(three[2]).toContain('The Horse: "')
  })
  it('one picture is a single picture', () => {
    const i = input('instagram', 1)
    expect(i.carouselImageUrls).toBeUndefined()
    expect(i.imageUrl).toMatch(/\/0$/)
  })
  it('Threads: no hashtags in the text, the topic of the category', () => {
    const i = input('threads')
    expect(i.hashtags).toEqual([])
    expect(i.topicTag).toBeTruthy()
  })
  it('the text goes out as the owner saw it, the address included', async () => {
    await run(instagramAdapter, input('instagram'))
    const parent = posts().find((c) => c.params.media_type === 'CAROUSEL')
    expect(parent?.params.caption).toContain('More on destinypal.com/free')
  })
})

describe('Threads carousel', () => {
  it('items, then the carousel with its children in order, then one publish', async () => {
    const i = input('threads')
    const res = await run(threadsAdapter, i)
    expect(res).toMatchObject({ ok: true, externalId: 'POST', mediaKind: 'carousel' })
    const p = posts()
    expect(p).toHaveLength(5)
    i.carouselImageUrls!.forEach((u, n) =>
      expect(p[n].params).toMatchObject({
        media_type: 'IMAGE',
        image_url: u,
        is_carousel_item: 'true',
      })
    )
    i.altTexts!.forEach((words, n) => expect(p[n].params.alt_text).toBe(words))
    expect(p[3].params).toMatchObject({
      media_type: 'CAROUSEL',
      children: 'C1,C2,C3',
      text: i.caption,
      topic_tag: i.topicTag,
    })
    expect(p[4]).toMatchObject({
      url: 'https://graph.threads.net/v1.0/77/threads_publish',
      params: { creation_id: 'C4' },
    })
  })

  it('waits until every picture is ready before it goes on', async () => {
    let polls = 0
    answer = (c) =>
      c.method === 'GET' && c.url.includes('/C2?') && polls++ < 2
        ? json({ status: 'IN_PROGRESS' })
        : undefined
    expect(await run(threadsAdapter, input('threads'))).toMatchObject({ ok: true })
    const parentAt = calls.findIndex((c) => c.params.media_type === 'CAROUSEL')
    expect(calls.slice(0, parentAt).filter((c) => c.url.includes('/C2?'))).toHaveLength(3)
  })

  it.each([
    ['a picture fails', (c: Call) => c.params.image_url?.endsWith('/1') && json({}, 500)],
    [
      'a picture cannot be read',
      (c: Call) =>
        c.method === 'GET' &&
        c.url.includes('/C3?') &&
        json({ status: 'ERROR', error_message: 'x' }),
    ],
    ['the carousel is refused', (c: Call) => c.params.media_type === 'CAROUSEL' && json({}, 500)],
    ['it is never ready', (c: Call) => c.method === 'GET' && json({ status: 'IN_PROGRESS' })],
  ])('%s: nothing is posted, not even a part', async (_name, bad) => {
    answer = (c) => bad(c) || undefined
    const res = await run(threadsAdapter, input('threads'))
    expect(res.ok).toBe(false)
    expect(res.uncertain).toBeUndefined()
    expect(published()).toHaveLength(0)
  })

  it('refused topic and spoken text are left out, the post still goes', async () => {
    answer = (c) => (c.params.alt_text || c.params.topic_tag ? json({}, 400) : undefined)
    expect(await run(threadsAdapter, input('threads'))).toMatchObject({ ok: true })
    expect(posts().filter((c) => c.params.media_type === 'CAROUSEL')).toHaveLength(2)
    // the page shows that the subject was refused
    expect(await readTopicRefused()).toMatch(/^\d{4}-\d\d-\d\dT/)
  })
  it('refused words alone say nothing about the subject', async () => {
    answer = (c) => (c.params.alt_text ? json({}, 400) : undefined)
    expect(await run(threadsAdapter, input('threads'))).toMatchObject({ ok: true })
    expect(await run(threadsAdapter, input('threads', 1))).toMatchObject({ ok: true })
    const last = posts().filter((c) => c.params.image_url && c.params.text)
    expect(last).toHaveLength(2)
    expect(last[1].params).toMatchObject({ topic_tag: expect.any(String) })
    expect(last[1].params.alt_text).toBeUndefined()
    expect(await readTopicRefused()).toBeNull()
  })

  it('publish: not ready yet is tried again like today', async () => {
    let n = 0
    answer = (c) => (c.url.endsWith('/threads_publish') && n++ === 0 ? json({}, 429) : undefined)
    expect(await run(threadsAdapter, input('threads'))).toMatchObject({ ok: true })
    expect(published()).toHaveLength(2)
  })

  it('publish: a clear refusal stops and may be tried by the next run', async () => {
    answer = (c) => (c.url.endsWith('/threads_publish') ? json({}, 400) : undefined)
    const res = await run(threadsAdapter, input('threads'))
    expect(res).toMatchObject({ ok: false })
    expect(res.uncertain).toBeUndefined()
    expect(published()).toHaveLength(1)
  })

  it('publish: no clear answer means it may be out, so nobody tries it again', async () => {
    answer = (c) => {
      if (!c.url.endsWith('/threads_publish')) return undefined
      throw new TypeError('socket closed')
    }
    expect(await run(threadsAdapter, input('threads'))).toMatchObject({
      ok: false,
      uncertain: true,
    })
    expect(published()).toHaveLength(1)
    calls.length = 0
    answer = (c) => (c.url.endsWith('/threads_publish') ? json({}, 502) : undefined)
    expect(await run(threadsAdapter, input('threads'))).toMatchObject({
      ok: false,
      uncertain: true,
    })
  })

  it('ten pictures go, eleven do not', async () => {
    expect(await run(threadsAdapter, input('threads', 10))).toMatchObject({ ok: true })
    calls.length = 0
    expect(await run(threadsAdapter, input('threads', 11))).toMatchObject({ ok: false })
    expect(calls).toHaveLength(0)
  })

  it('one picture is a single post', async () => {
    expect(await run(threadsAdapter, input('threads', 1))).toMatchObject({
      ok: true,
      mediaKind: 'image',
    })
    expect(posts()).toHaveLength(2)
  })
})

describe('Threads, one picture: the same rules as for the carousel', () => {
  it('waits until the picture is ready before it asks for the post', async () => {
    let polls = 0
    answer = (c) =>
      c.method === 'GET' && polls++ < 2
        ? json({ status: 'IN_PROGRESS' })
        : c.url.endsWith('/threads_publish') && polls < 3
          ? json({ error: { message: 'Media ID is not available' } }, 400)
          : undefined
    expect(await run(threadsAdapter, input('threads', 1))).toMatchObject({ ok: true })
    expect(published()).toHaveLength(1)
  })

  it.each([
    ['5xx', () => json({}, 502)],
    [
      'a cut connection',
      () => {
        throw new TypeError('socket closed')
      },
    ],
  ])('%s after the publish request: it may be out, nobody tries again', async (_n, bad) => {
    answer = (c) => (c.url.endsWith('/threads_publish') ? bad() : undefined)
    expect(await run(threadsAdapter, input('threads', 1))).toMatchObject({
      ok: false,
      uncertain: true,
    })
    expect(published()).toHaveLength(1)
  })

  it('a cut connection before the publish request is a plain failure', async () => {
    answer = (c) => {
      if (c.params.image_url) throw new TypeError('socket closed')
      return undefined
    }
    const res = await run(threadsAdapter, input('threads', 1))
    expect(res.ok).toBe(false)
    expect(res.uncertain).toBeUndefined()
  })

  it('a state that cannot be read does not stop a single picture', async () => {
    answer = (c) => (c.method === 'GET' ? json({}, 400) : undefined)
    expect(await run(threadsAdapter, input('threads', 1))).toMatchObject({ ok: true })
  })
})

describe('the mark before the last request', () => {
  const lastRequest = /(threads_publish|media_publish)$/
  it.each([
    ['threads', threadsAdapter, 1],
    ['threads', threadsAdapter, 3],
    ['instagram', instagramAdapter, 1],
    ['instagram', instagramAdapter, 3],
  ] as const)(
    '%s: set after everything is made, right before the publish request (%#)',
    async (on, adapter, n) => {
      const seen: number[] = []
      const beforePublish = vi.fn(async () => {
        seen.push(calls.filter((c) => lastRequest.test(c.url)).length, posts().length)
        return true
      })
      expect(await run(adapter, { ...input(on, n), beforePublish })).toMatchObject({ ok: true })
      expect(beforePublish).toHaveBeenCalledTimes(1)
      expect(seen).toEqual([0, posts().length - 1])

      // no mark, no post
      calls.length = 0
      const res = await run(adapter, { ...input(on, n), beforePublish: async () => false })
      expect(res.ok).toBe(false)
      expect(res.uncertain).toBeUndefined()
      expect(calls.some((c) => lastRequest.test(c.url))).toBe(false)
    }
  )

  it('no request to Meta without a time limit', async () => {
    await run(threadsAdapter, input('threads', 3))
    await run(instagramAdapter, input('instagram', 3))
    const inits = vi.mocked(fetch).mock.calls.map((c) => c[1])
    expect(inits.length).toBeGreaterThan(8)
    expect(inits.every((i) => i?.signal instanceof AbortSignal)).toBe(true)
  })
})

describe('Instagram', () => {
  it('spoken text on the first picture; refused, the same picture goes without it', async () => {
    answer = (c) => (c.params.alt_text ? json({ error: { code: 100 } }, 400) : undefined)
    const res = await run(instagramAdapter, input('instagram'))
    expect(res).toMatchObject({ ok: true, mediaKind: 'carousel' })
    expect(posts().filter((c) => c.params.image_url?.endsWith('/0'))).toHaveLength(2)
  })

  it('a carousel that fails posts nothing (no single picture instead)', async () => {
    answer = (c) => (c.params.image_url?.endsWith('/2') ? json({ error: {} }, 400) : undefined)
    const res = await run(instagramAdapter, input('instagram'))
    expect(res.ok).toBe(false)
    expect(calls.some((c) => c.url.endsWith('/media_publish'))).toBe(false)
  })

  it('a cut connection while the pictures are made is a plain failure', async () => {
    answer = (c) => {
      if (c.params.image_url?.endsWith('/1')) throw new TypeError('socket closed')
      return undefined
    }
    const res = await run(instagramAdapter, input('instagram'))
    expect(res.ok).toBe(false)
    expect(res.uncertain).toBeUndefined()
  })
  it('a cut connection after the publish request may be out', async () => {
    answer = (c) => {
      if (c.url.endsWith('/media_publish')) throw new TypeError('socket closed')
      return undefined
    }
    expect(await run(instagramAdapter, input('instagram'))).toMatchObject({
      ok: false,
      uncertain: true,
    })
  })
})
