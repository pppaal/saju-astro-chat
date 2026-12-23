/**
 * /api/cron/indexnow: the nightly notice to Bing and the other search engines of IndexNow.
 *
 * Their rule: an address goes out when its page changed, not again and again. So the pages with a new text
 * every day go out every night, and all other pages once per change. A list that they refused goes out again
 * the next night. When we can't keep a note of what we told, the changed pages stay at home.
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ note: null as unknown, works: true }))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGetResult: async () =>
    store.note ? { hit: true, data: store.note } : { hit: false, data: null },
  cacheSetResult: async (_key: string, value: unknown) => {
    if (!store.works) return { ok: false, error: new Error('no store') }
    store.note = value
    return { ok: true }
  },
}))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: async () => ({ allowed: true }) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
// The day of a page changes when somebody edits pageDates.ts. Here one page changes on 24 December.
const days = vi.hoisted(() => ({ calendar: '2026-12-23' }))
vi.mock('@/app/sitemap', () => ({
  default: () => {
    const base = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
    return [
      { url: base, lastModified: '2026-12-23' },
      { url: `${base}/calendar`, lastModified: days.calendar },
      { url: `${base}/about` },
      { url: `${base}/contact`, lastModified: '2026-05-01' },
      { url: `${base}/fortune` },
      { url: `${base}/fortune/rat` },
    ]
  },
}))

import { GET } from '@/app/api/cron/indexnow/route'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
const fetchMock = vi.fn()

const call = (secret = 'cron-secret-for-test') =>
  GET(new Request(`${BASE}/api/cron/indexnow`, { headers: { authorization: `Bearer ${secret}` } }))

/** One night: what went out, as paths. */
async function night(status = 200): Promise<string[]> {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({ ok: status === 200, status, text: async () => 'no' })
  expect((await call()).status).toBe(200)
  const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
  return (body.urlList as string[]).map((url) => new URL(url).pathname)
}
const changedOf = (paths: string[]) => paths.filter((path) => !path.startsWith('/fortune'))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T05:15:00Z') })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('INDEXNOW_KEY', 'abc123def456')
  vi.stubEnv('CRON_SECRET', 'cron-secret-for-test')
  fetchMock.mockReset()
  store.note = null
  store.works = true
  days.calendar = '2026-12-23'
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('/api/cron/indexnow', () => {
  it('turns a caller without the password away', async () => {
    expect((await call('wrong')).status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does nothing without a key', async () => {
    vi.stubEnv('INDEXNOW_KEY', '')
    expect(await (await call()).json()).toEqual({ success: true, skipped: 'not_configured' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the daily pages every night and every other page once per change', async () => {
    const first = await night()
    expect(first.filter((path) => path.startsWith('/fortune'))).toHaveLength(13)
    // /about has no day, /contact changed half a year ago.
    expect(changedOf(first)).toEqual(['/', '/calendar'])

    const second = await night()
    expect(second).toHaveLength(13)
    expect(changedOf(second)).toEqual([])

    days.calendar = '2026-12-24'
    expect(changedOf(await night())).toEqual(['/calendar'])
    expect(changedOf(await night())).toEqual([])
  })

  it('sends the changed pages again after they refused the list', async () => {
    expect(changedOf(await night(403))).toEqual(['/', '/calendar'])
    expect(changedOf(await night(429))).toEqual(['/', '/calendar'])
    expect(changedOf(await night())).toEqual(['/', '/calendar'])
    expect(changedOf(await night())).toEqual([])
  })

  it('keeps the changed pages at home while it has no store to remember them', async () => {
    store.works = false
    expect(changedOf(await night())).toEqual([])
    expect(await night()).toHaveLength(13)
  })
})
