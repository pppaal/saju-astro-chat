// @vitest-environment node
/** The read-only address of the counselor comparison: only with the key, and it changes nothing. */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { redis, store } from '../../../lib/admin/counselorCompare/fakeRedis'

vi.mock(
  '@/lib/cache/redis-cache',
  async () => (await import('../../../lib/admin/counselorCompare/fakeRedis')).cacheFake
)
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => null) }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
// The real key is not in the repository, so the comparison of the hashes is played with another one.
const compared = vi.hoisted(() => vi.fn())
vi.mock('@/lib/security/timingSafe', () => ({ timingSafeCompare: compared }))

import * as route from '@/app/api/counselor-compare/route'
import { claim, keep } from '@/lib/admin/counselorCompare/book'

const get = (authorization?: string) =>
  route.GET(
    new NextRequest('http://localhost/api/counselor-compare', {
      headers: authorization ? { authorization } : {},
    })
  )

beforeEach(() => {
  store.clear()
  redis.down = false
  const hash = createHash('sha256').update('the-key').digest('hex')
  compared.mockImplementation((given: string, kept: string) => {
    expect(kept).toMatch(/^[0-9a-f]{64}$/)
    return given === hash
  })
})

describe('/api/counselor-compare', () => {
  it('looks like nothing is there without the key', async () => {
    for (const res of [await get(), await get('Bearer '), await get('Bearer wrong')]) {
      expect(res.status).toBe(404)
      expect(await res.text()).not.toMatch(/answers|spentUsd|D35/)
    }
  })

  it('gives the answers with the key, not to be kept anywhere, and changes nothing', async () => {
    const call = (await claim())!
    await keep(call, {
      at: 1,
      text: 'Yes.',
      blocks: ['text'],
      retries: 0,
      complete: true,
      usd: 0.3,
    })
    const before = new Map(store)
    const res = await get('Bearer the-key')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toMatchObject({
      round: 'second',
      done: 1,
      all: 5,
      more: true,
      spentUsd: 0.3,
      answers: { [call.id]: { text: 'Yes.' } },
    })
    expect(store).toEqual(before)
  })

  it('can only be read', () => {
    expect(Object.keys(route).filter((k) => /^[A-Z]+$/.test(k))).toEqual(['GET'])
  })

  it('says it when the book cannot be read', async () => {
    redis.down = true
    expect((await get('Bearer the-key')).status).toBe(503)
  })
})
