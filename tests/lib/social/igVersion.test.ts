// One version for everything we ask Instagram, and the older one behind it when a picture is clearly refused.
import { readFileSync } from 'node:fs'
import { globSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, unknown>()
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (k: string) => store.get(k) ?? null),
  cacheSet: vi.fn(async (k: string, v: unknown) => Boolean(store.set(k, v))),
}))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'tok') }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { igGraph, igGraphVersion, olderIgVersion, readOlderIgVersion } from '@/lib/social/igVersion'
import { instagramAdapter, publishInstagramStory } from '@/lib/social/publish/instagram'
import type { PublishInput } from '@/lib/social/publish/types'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
interface Call {
  version: string
  path: string
  params: URLSearchParams
}
const calls: Call[] = []
let answer: (c: Call) => Response | undefined

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-05T15:00:00Z') })
  store.clear()
  calls.length = 0
  answer = () => undefined
  vi.stubEnv('IG_USER_ID', '88')
  vi.stubEnv('IG_ACCESS_TOKEN', 'env')
  let n = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const [, version, ...rest] = new URL(url).pathname.split('/')
      const call = {
        version,
        path: rest.join('/'),
        params: new URLSearchParams(init?.body ? String(init.body) : ''),
      }
      calls.push(call)
      return (
        answer(call) ?? json(call.path.endsWith('_publish') ? { id: 'POST' } : { id: `C${++n}` })
      )
    })
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const comic: PublishInput = {
  caption: 'Hello',
  verbatim: true,
  hashtags: [],
  carouselImageUrls: ['https://a.b/0', 'https://a.b/1', 'https://a.b/2'],
  altTexts: ['one', 'two', 'three'],
}
const run = async <T>(work: Promise<T>) => {
  await vi.runAllTimersAsync()
  return work
}
const published = () => calls.filter((c) => c.path.endsWith('media_publish'))

describe('the version', () => {
  it('is one constant, and the env sets it back', () => {
    expect(igGraph()).toBe('https://graph.instagram.com/v27.0')
    vi.stubEnv('IG_GRAPH_VERSION', 'v22.0')
    expect(igGraphVersion()).toBe('v22.0')
    for (const bad of ['22', 'v22', 'v22.0/me?x=', 'latest', ' ']) {
      vi.stubEnv('IG_GRAPH_VERSION', bad)
      expect(igGraphVersion(), bad).toBe('v27.0')
    }
  })

  it('nobody else names a version or the host', () => {
    const named = globSync('src/**/*.{ts,tsx}').filter((file) =>
      /graph\.instagram\.com\/(v\d|\$)/.test(readFileSync(file, 'utf8'))
    )
    expect(named).toEqual(['src/lib/social/igVersion.ts'])
  })

  it('the older one is v21.0 until its last day, then v22.0', () => {
    expect(olderIgVersion(new Date('2027-01-20T23:59:59Z'))).toBe('v21.0')
    expect(olderIgVersion(new Date('2027-01-21T00:00:00Z'))).toBe('v22.0')
    vi.stubEnv('IG_GRAPH_VERSION', 'v21.0')
    expect(olderIgVersion(new Date('2027-01-05T00:00:00Z'))).toBeNull()
  })
})

describe('a picture that is clearly refused', () => {
  const onlyOlder = (c: Call) =>
    c.version === 'v27.0' ? json({ error: { code: 2635, message: 'version' } }, 400) : undefined

  it('the same post goes out once with the older version, and it is noted', async () => {
    answer = onlyOlder
    expect(await run(instagramAdapter.publish(comic))).toMatchObject({
      ok: true,
      externalId: 'POST',
    })
    expect(published()).toHaveLength(1)
    expect(published()[0].version).toBe('v21.0')
    // after the first picture nobody asks the refusing version again
    expect(
      calls.slice(calls.findIndex((c) => c.version === 'v21.0')).map((c) => c.version)
    ).toEqual(Array(5).fill('v21.0'))
    expect(await readOlderIgVersion()).toEqual({ version: 'v21.0', at: '2027-01-05T15:00:00.000Z' })
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain('tok')
  })

  it('a Story has the same net', async () => {
    answer = onlyOlder
    expect(await run(publishInstagramStory('https://a.b/s'))).toMatchObject({ ok: true })
    expect(published()).toHaveLength(1)
  })

  it('refused by both: no post, no note', async () => {
    answer = () => json({ error: { code: 100 } }, 400)
    expect((await run(instagramAdapter.publish(comic))).ok).toBe(false)
    expect(published()).toHaveLength(0)
    expect(await readOlderIgVersion()).toBeNull()
  })

  it('refused words are no reason to change the version', async () => {
    answer = (c) => (c.params.has('alt_text') ? json({ error: { code: 100 } }, 400) : undefined)
    expect(await run(instagramAdapter.publish(comic))).toMatchObject({ ok: true })
    expect(new Set(calls.map((c) => c.version))).toEqual(new Set(['v27.0']))
  })

  it.each([
    ['5xx', () => json({}, 502)],
    ['too many requests', () => json({}, 429)],
    [
      'a cut connection',
      () => {
        throw new TypeError('socket closed')
      },
    ],
  ])('%s is no clear no: the older version is not asked', async (_name, bad) => {
    answer = bad
    expect((await run(instagramAdapter.publish(comic))).ok).toBe(false)
    expect(calls.some((c) => c.version === 'v21.0')).toBe(false)
  })

  it('an unclear answer to the last request is never followed by a second post', async () => {
    answer = (c) => (c.path.endsWith('media_publish') ? json({}, 502) : undefined)
    const res = await run(instagramAdapter.publish(comic))
    expect(res).toMatchObject({ ok: false, uncertain: true })
    expect(new Set(published().map((c) => c.params.get('creation_id'))).size).toBe(1)
    expect(calls.some((c) => c.version === 'v21.0')).toBe(false)
  })
})
