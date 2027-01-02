// The reach of our posts: recorded answers of both networks, full, empty, refused and late.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cacheMock, comic, putDrafts, store } from '../toon-pipeline/fixture'

vi.mock('@/lib/cache/redis-cache', async () => (await import('../toon-pipeline/fixture')).cacheMock)
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'SECRETIG') }))
vi.mock('@/lib/social/threadsToken', () => ({
  getThreadsAccessToken: vi.fn(async () => 'SECRETTH'),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { readReach, snapshotReach } from '@/lib/social/reach/numbers'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import type { SocialPostDraft, SocialPostMetrics, SocialToon } from '@/lib/social/types'

const NOW = new Date('2027-01-12T22:30:00Z')
const TODAY = '2027-01-12'
const YESTERDAY = '2027-01-11'

const metrics = (m: Partial<SocialPostMetrics>): SocialPostMetrics => ({
  views: 0,
  likes: 0,
  replies: 0,
  reposts: 0,
  quotes: 0,
  fetchedAt: '2027-01-12T22:00:00Z',
  ...m,
})
function post(
  date: string,
  on: SocialToon['on'],
  series: SocialToon['series'],
  m?: SocialPostMetrics,
  externalId: string | undefined = `${on}-${date}-${series}`
): SocialPostDraft {
  const d = buildToonDraft({
    date,
    on,
    series,
    post: comic(series),
    pictures: 3,
    source: 'writer',
    now: NOW,
  })
  Object.assign(d.variants[0], { externalId, mediaKind: 'carousel', metrics: m })
  return d
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const one = (name: string, value: number) => json({ data: [{ name, total_value: { value } }] })
const urls: URL[] = []
let answer: (u: URL) => Response | undefined

/** What Meta says when everything works. */
function full(u: URL): Response {
  const metric = u.searchParams.get('metric') ?? ''
  if (u.searchParams.get('fields') === 'followers_count') return json({ followers_count: 12 })
  if (metric === 'reach') {
    return json({
      data: [
        {
          name: 'reach',
          period: 'day',
          total_value: {
            value: 140,
            breakdowns: [
              {
                dimension_keys: ['follow_type'],
                results: [
                  { dimension_values: ['FOLLOWER'], value: 9 },
                  { dimension_values: ['NON_FOLLOWER'], value: 131 },
                ],
              },
            ],
          },
        },
      ],
    })
  }
  if (metric === 'views') return json({ data: [{ name: 'views', values: [{ value: 7 }] }] })
  return one(metric, { profile_visits: 4, follows: 1, shares: 2 }[metric] ?? 0)
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  store.clear()
  urls.length = 0
  answer = () => undefined
  vi.mocked(logger.warn).mockClear()
  vi.stubEnv('THREADS_USER_ID', '77')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = new URL(url)
      urls.push(u)
      return answer(u) ?? full(u)
    })
  )
  putDrafts(TODAY, [])
  putDrafts(YESTERDAY, [
    post(YESTERDAY, 'instagram', 'tarot', metrics({ views: 90, reach: 80, reposts: 3 })),
    post(YESTERDAY, 'instagram', 'sky', metrics({ views: 60, reach: 50, reposts: 0 })),
    post(YESTERDAY, 'threads', 'tarot', metrics({ views: 40 })),
  ])
  store.set(`social:threads:account:${TODAY}`, { date: TODAY, followers: 3, clicks: 1 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
const day = async (key: string) => (await readReach(28, NOW))?.days.find((d) => d.day === key)

describe('a day when everything is answered', () => {
  it('has every number in its place', async () => {
    expect(await snapshotReach(NOW)).toBe(7)
    expect(await day(YESTERDAY)).toEqual({
      day: YESTERDAY,
      instagram: {
        planned: null,
        posts: 2,
        views: 150,
        reached: 140,
        strangers: 131,
        profile: 8,
        followers: null,
        sends: 3,
      },
      threads: {
        planned: null,
        posts: 1,
        views: 40,
        reached: null,
        strangers: null,
        profile: 7,
        followers: null,
        sends: 2,
      },
    })
    const today = await day(TODAY)
    expect(today?.instagram).toMatchObject({ planned: 3, followers: 12, views: null })
    expect(today?.threads).toMatchObject({ followers: 3, views: null })
    expect((await readReach(28, NOW))?.reached).toEqual({ toon_tarot: 120, toon_sky: 50 })
  })

  it('one question per number, in the version of the constant, for the hours of the US day', async () => {
    await snapshotReach(NOW)
    const reach = urls.filter((u) => u.searchParams.get('metric') === 'reach')
    // today and the three days before, since numbers come late
    expect(reach).toHaveLength(4)
    expect(reach[0].origin + reach[0].pathname).toBe(
      'https://graph.instagram.com/v27.0/me/insights'
    )
    expect(reach[0].searchParams.get('since')).toBe(String(Date.UTC(2027, 0, 12, 5) / 1000))
    expect(reach[0].searchParams.get('until')).toBe(String(NOW.getTime() / 1000))
    expect(reach[1].searchParams.get('until')).toBe(reach[0].searchParams.get('since'))
    for (const u of urls) {
      expect(u.searchParams.get('metric') ?? 'followers_count').not.toContain(',')
    }
  })

  it('is kept for a year, the longest the store takes', async () => {
    await snapshotReach(NOW)
    const [, , ttl] = vi
      .mocked(cacheMock.cacheSet)
      .mock.calls.findLast(([k]) => k === `social:reach:${TODAY}`) as unknown as [
      string,
      unknown,
      number,
    ]
    expect(ttl).toBe(365 * 86_400)
  })
})

describe('what was not read is never 0', () => {
  it('empty answers', async () => {
    answer = () => json({ data: [] })
    await snapshotReach(NOW)
    const d = await day(YESTERDAY)
    expect(d?.instagram).toMatchObject({
      reached: null,
      strangers: null,
      profile: null,
      views: 150,
    })
    expect(d?.threads).toMatchObject({ profile: null, sends: null })
    expect((await day(TODAY))?.instagram.followers ?? null).toBeNull()
  })

  it('a total without the strangers in it says nothing about strangers', async () => {
    answer = (u) => (u.searchParams.get('metric') === 'reach' ? one('reach', 30) : undefined)
    await snapshotReach(NOW)
    expect((await day(YESTERDAY))?.instagram).toMatchObject({ reached: 30, strangers: null })
  })

  it('a 0 that Meta says is a 0', async () => {
    answer = (u) => (u.searchParams.get('metric') === 'shares' ? one('shares', 0) : undefined)
    await snapshotReach(NOW)
    expect((await day(YESTERDAY))?.threads.sends).toBe(0)
  })

  it('likes only from Instagram: the views are not known', async () => {
    putDrafts(YESTERDAY, [
      post(YESTERDAY, 'instagram', 'sky', metrics({ likes: 4, metricSet: 'basic' })),
    ])
    await snapshotReach(NOW)
    expect((await day(YESTERDAY))?.instagram).toMatchObject({ posts: 1, views: null, sends: null })
  })

  it('posts from before all this still count, without the new numbers', async () => {
    const old = post(YESTERDAY, 'threads', 'sky', metrics({ views: 33 }))
    delete old.toon
    old.variants[0].externalId = undefined
    old.variants[0].publishedUrl = 'https://www.threads.net/t/1'
    putDrafts(YESTERDAY, [old])
    await snapshotReach(NOW)
    expect((await day(YESTERDAY))?.threads).toMatchObject({ posts: 1, views: 33, sends: null })
    expect((await readReach(28, NOW))?.reached).toEqual({})
  })
})

describe('one refused number loses nothing else', () => {
  it.each(['reach', 'profile_visits', 'follows', 'shares', 'views'])('%s', async (metric) => {
    answer = (u) =>
      u.searchParams.get('metric') === metric
        ? json({ error: { code: 100, message: 'nonexisting field SECRETIG' } }, 400)
        : undefined
    await snapshotReach(NOW)
    const d = await day(YESTERDAY)
    const numbers = {
      reach: d?.instagram.reached,
      profile_visits: d?.instagram.profile,
      shares: d?.threads.sends,
      views: d?.threads.profile,
    }
    for (const [name, n] of Object.entries(numbers)) {
      if (name === metric) expect(n, name).toBeNull()
      else expect(n, name).toBeGreaterThan(0)
    }
    // and nobody asks for it again and again
    expect(urls.filter((u) => u.searchParams.get('metric') === metric).length).toBeLessThan(5)
  })

  it('no token in a log, whatever goes wrong', async () => {
    answer = (u) => {
      if (u.hostname.includes('threads')) throw new TypeError(`fetch failed ${u.href}`)
      return json({ error: { message: u.href, code: 190 } }, 401)
    }
    await snapshotReach(NOW)
    expect(vi.mocked(logger.warn).mock.calls.length).toBeGreaterThan(2)
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toMatch(/SECRET/)
  })
})

describe('numbers that come late', () => {
  it('a later run fills the day, and a failed one never takes a number away', async () => {
    answer = (u) => (u.searchParams.get('metric') === 'reach' ? json({ data: [] }) : undefined)
    await snapshotReach(NOW)
    expect((await day(YESTERDAY))?.instagram.reached).toBeNull()
    answer = () => undefined
    const later = new Date(NOW.getTime() + 86_400_000)
    vi.setSystemTime(later)
    await snapshotReach(later)
    expect((await day(YESTERDAY))?.instagram.reached).toBe(140)
    expect((await day(TODAY))?.instagram.followers).toBe(12)
    answer = () => json({}, 500)
    await snapshotReach(later)
    expect((await day(YESTERDAY))?.instagram).toMatchObject({ reached: 140, strangers: 131 })
  })

  it('a run that is refused for some posts does not make the sum of a day smaller', async () => {
    await snapshotReach(NOW)
    const before = (await day(YESTERDAY))?.instagram
    expect(before?.profile).toBe(8)
    let asked = 0
    answer = (u) =>
      u.searchParams.get('metric') === 'profile_visits' && ++asked === 1 ? json({}, 500) : undefined
    await snapshotReach(NOW)
    expect((await day(YESTERDAY))?.instagram.profile).toBe(8)
    // followers do go down
    answer = (u) =>
      u.searchParams.get('fields') === 'followers_count' ? json({ followers_count: 11 }) : undefined
    await snapshotReach(NOW)
    expect((await day(TODAY))?.instagram.followers).toBe(11)
  })

  it('does not write while the old rows cannot be read', async () => {
    await snapshotReach(NOW)
    const was = structuredClone(store.get(`social:reach:${YESTERDAY}`))
    answer = () => json({}, 500)
    const works = cacheMock.cacheGetManyResult.getMockImplementation()!
    cacheMock.cacheGetManyResult.mockImplementation((async () => ({
      hit: false,
      data: null,
      error: new Error('away'),
    })) as never)
    expect(await snapshotReach(NOW)).toBe(0)
    expect(store.get(`social:reach:${YESTERDAY}`)).toEqual(was)
    expect(await readReach(28, NOW)).toBeNull()
    cacheMock.cacheGetManyResult.mockImplementation(works)
  })

  it('asks nothing after the deadline, but still adds up the posts', async () => {
    await snapshotReach(NOW, { deadlineMs: Date.now() - 1 })
    expect(urls).toHaveLength(0)
    expect((await day(YESTERDAY))?.instagram).toMatchObject({ views: 150, reached: null })
  })
})

describe('what the page gets', () => {
  it('newest first, no empty days, the plan beside the setting, a refused subject', async () => {
    store.set('social:threads:topic-refused', '2027-01-11T17:05:00.000Z')
    vi.stubEnv('SOCIAL_THREADS_DAILY_LIMIT', '2')
    await snapshotReach(NOW)
    const view = await readReach(7, NOW)
    const days = view!.days.map((d) => d.day)
    expect(days).toEqual([...days].sort().reverse())
    expect(view?.threads.limit).toBe(2)
    expect(view?.threads.planned).toBeGreaterThan(2)
    expect(view?.topicRefused).toBe('2027-01-11T17:05:00.000Z')
  })

  it('nothing kept yet: an empty list, not "could not be read"', async () => {
    expect(await readReach(28, NOW)).toMatchObject({ days: [], reached: {}, topicRefused: null })
  })
})
