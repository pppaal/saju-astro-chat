// @vitest-environment node
/** The scheduled start of the counselor comparison: only with the secret, ends by itself, never past the limit. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answered, redis, store } from '../../../../lib/admin/counselorCompare/fakeRedis'

vi.mock(
  '@/lib/cache/redis-cache',
  async () => (await import('../../../../lib/admin/counselorCompare/fakeRedis')).cacheFake
)
vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn(async () => ({ allowed: true })) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/cron/counselor-compare/route'
import { CALLS, MAX_USD } from '@/lib/admin/counselorCompare/questions'

const service = vi.fn<typeof fetch>()
const model = CALLS[0].body.model
const run = (authorization = 'Bearer cron-secret') =>
  GET(
    new Request('http://localhost/api/cron/counselor-compare', { headers: { authorization } })
  ).then(async (res) => ({ status: res.status, ...(await res.json()) }))

beforeEach(() => {
  store.clear()
  redis.down = false
  service.mockReset()
  service.mockImplementation(async () => answered('Yes.', model))
  vi.stubGlobal('fetch', service)
  vi.stubEnv('CRON_SECRET', 'cron-secret')
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('/api/cron/counselor-compare', () => {
  it('refuses everybody without the secret, and when none is set', async () => {
    expect((await run('Bearer wrong')).status).toBe(401)
    expect((await run('')).status).toBe(401)
    vi.stubEnv('CRON_SECRET', '')
    expect((await run('Bearer ')).status).toBe(401)
    expect((await run('Bearer undefined')).status).toBe(401)
    expect(service).not.toHaveBeenCalled()
  })

  it('asks all questions, and nothing any more when it is called again', async () => {
    expect(await run()).toMatchObject({ status: 200, done: 24, running: 0, all: 24 })
    expect(service).toHaveBeenCalledTimes(24)
    const book = store.get('counselor-compare:first:book')
    expect(await run()).toMatchObject({ status: 200, done: 24 })
    expect(service).toHaveBeenCalledTimes(24)
    expect(store.get('counselor-compare:first:book')).toBe(book)
  })

  it('goes on by itself after a broken answer', async () => {
    service.mockImplementationOnce(async () => answered('Only half', model, 0, false))
    expect(await run()).toMatchObject({ done: 0 })
    expect(await run()).toMatchObject({ done: 24 })
    expect(service).toHaveBeenCalledTimes(25)
  })

  it('stays under the limit and ends there, however often it is called', async () => {
    service.mockImplementation(async () => answered('Long', model, 90_000))
    const first = await run()
    expect(first).toMatchObject({ stop: 'limit' })
    expect(first.spentUsd).toBeLessThanOrEqual(MAX_USD)
    const sent = service.mock.calls.length
    for (let i = 0; i < 6; i++) await run()
    expect(service).toHaveBeenCalledTimes(sent)
  })

  it('asks nothing without a key or without the book', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    expect(await run()).toMatchObject({ skipped: 'not_configured' })
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
    redis.down = true
    expect((await run()).status).toBe(500)
    expect(service).not.toHaveBeenCalled()
  })
})
