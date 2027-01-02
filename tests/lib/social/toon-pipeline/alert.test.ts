// What the publish job says once a day: a network without a post for 24 hours, and posts that went out in a
// second way only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fixture')).cacheMock)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/publish/threads', async (real) => ({
  ...(await real<object>()),
  readTopicRefused: vi.fn(async () => null),
}))
vi.mock('@/lib/social/igVersion', async (real) => ({
  ...(await real<object>()),
  readOlderIgVersion: vi.fn(async () => null),
}))

import { logger } from '@/lib/logger'
import { readOlderIgVersion } from '@/lib/social/igVersion'
import { readTopicRefused } from '@/lib/social/publish/threads'
import { sayToonNews } from '@/lib/social/toon/pipeline/alert'
import { buildToonDraft } from '@/lib/social/toon/pipeline/draft'
import type { SocialPostDraft } from '@/lib/social/types'
import { comic, putDrafts, resetFixture } from './fixture'

const DATE = '2027-01-20'
const NOW = new Date('2027-01-20T19:05:00Z')
const BOTH = [
  { platform: 'instagram' as const, published: 0 },
  { platform: 'threads' as const, published: 0 },
]

function out(on: 'instagram' | 'threads', at: string): SocialPostDraft {
  const date = at.slice(0, 10)
  const d = buildToonDraft({
    date,
    on,
    series: 'sky',
    post: comic('sky'),
    pictures: 3,
    source: 'starter',
    now: NOW,
  })
  Object.assign(d.variants[0], { publishedAt: at, externalId: '1' })
  return d
}
const said = (about: RegExp) =>
  vi
    .mocked(logger.error)
    .mock.calls.filter(([m]) => about.test(String(m)))
    .map(([, more]) => more as Record<string, unknown>)
const silent = () => said(/24 hours/).map((m) => m.platform)

beforeEach(() => {
  resetFixture()
  vi.clearAllMocks()
  vi.mocked(readTopicRefused).mockResolvedValue(null)
  vi.mocked(readOlderIgVersion).mockResolvedValue(null)
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-04')
})
afterEach(() => vi.unstubAllEnvs())

describe('a network without a post for 24 hours', () => {
  it('names the silent one, once a day, with the time of its last post', async () => {
    putDrafts('2027-01-19', [out('instagram', '2027-01-19T18:00:00Z')])
    putDrafts(DATE, [out('threads', '2027-01-20T13:05:00Z')])
    await sayToonNews(DATE, NOW, BOTH)
    await sayToonNews(DATE, NOW, BOTH)
    expect(silent()).toEqual(['instagram'])
    expect(said(/24 hours/)[0].last).toBe('2027-01-19T18:00:00.000Z')
  })

  it('is quiet while both had a post within a day', async () => {
    putDrafts('2027-01-19', [
      out('instagram', '2027-01-19T19:30:00Z'),
      out('threads', '2027-01-19T21:05:00Z'),
    ])
    await sayToonNews(DATE, NOW, BOTH)
    expect(silent()).toEqual([])
  })

  it('no post at all in two days is silence, on the first day of the comics it is not', async () => {
    await sayToonNews(DATE, NOW, BOTH)
    expect(silent()).toEqual(['instagram', 'threads'])
    vi.mocked(logger.error).mockClear()
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', DATE)
    resetFixture()
    await sayToonNews(DATE, NOW, BOTH)
    expect(silent()).toEqual([])
  })

  it('a pause of the owner is no silence', async () => {
    await sayToonNews(DATE, NOW, [{ ...BOTH[0], reason: 'paused' }, BOTH[1]])
    expect(silent()).toEqual(['threads'])
  })
})

describe('posts that went out in a second way', () => {
  it('the refused subject and the older version, once a day', async () => {
    vi.mocked(readTopicRefused).mockResolvedValue('2027-01-20T13:05:00Z')
    vi.mocked(readOlderIgVersion).mockResolvedValue({
      version: 'v21.0',
      at: '2027-01-20T15:05:00Z',
    })
    await sayToonNews(DATE, NOW, BOTH)
    await sayToonNews(DATE, NOW, BOTH)
    expect(said(/subject/)).toHaveLength(1)
    expect(said(/older version/)).toEqual([
      { date: DATE, version: 'v21.0', at: '2027-01-20T15:05:00Z' },
    ])
  })

  it('what happened more than a day ago is old news', async () => {
    vi.mocked(readTopicRefused).mockResolvedValue('2027-01-19T13:05:00Z')
    await sayToonNews(DATE, NOW, BOTH)
    expect(said(/subject/)).toEqual([])
  })
})
