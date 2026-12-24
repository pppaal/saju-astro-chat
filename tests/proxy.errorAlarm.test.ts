/**
 * The error service calls /api/webhook/sentry from its own server, so its call has no Origin
 * header. src/proxy.ts lets the call pass to the route; the route itself checks the signature.
 *
 * The door is open only because the route behind it writes nothing outside: this repository is
 * public, and the route used to put every new error into it as an issue. The last test sends a
 * real new error through the door, with the old settings still in place, and counts every way out.
 */
import { createHmac } from 'node:crypto'
import net from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const push = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: async () => null,
  cacheSet: async () => true,
  cacheSetNx: async () => true,
  cacheDel: async () => true,
}))
vi.mock('@/lib/push/adminTargets', () => ({ adminPushTargets: async () => [{ id: 'phone' }] }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: push.send }))

import { POST } from '@/app/api/webhook/sentry/route'
import { proxy } from '@/proxy'

const SECRET = 'made-up-secret'
// A greeting without an error in it: the route answers it and does nothing else.
const BODY = JSON.stringify({ action: 'created', data: {} })
const sign = (body: string) => createHmac('sha256', SECRET).update(body, 'utf8').digest('hex')
const signed = sign(BODY)

/** The call as the error service sends it: first the door, then the route. */
async function call(signature: string | null, body = BODY): Promise<number> {
  const request = () =>
    new NextRequest('https://example.test/api/webhook/sentry', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(signature ? { 'sentry-hook-signature': signature } : {}),
      },
      body,
    })
  const door = proxy(request())
  if (door.headers.get('x-middleware-next') !== '1') return door.status
  return (await POST(request(), { params: Promise.resolve({}) } as never)).status
}

describe('the error alarm', () => {
  beforeEach(() => {
    vi.stubEnv('SENTRY_CLIENT_SECRET', SECRET)
    vi.stubEnv('AUTOFIX_GITHUB_REPO', 'made-up/repository')
    vi.stubEnv('AUTOFIX_GITHUB_TOKEN', 'made-up')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('can be reached with the right signature', async () => {
    expect(await call(signed)).toBe(200)
  })

  it('refuses a call without the right signature', async () => {
    expect(await call(null)).toBe(401)
    expect(await call('0'.repeat(signed.length))).toBe(401)
  })

  it('a new error reaches the phone as a plain sentence and is written nowhere outside', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-24T14:00:00+09:00'))
    push.send.mockResolvedValue({ total: 1, sent: 1, pruned: 0, failed: 0 })
    const fetched = vi.mocked(global.fetch)
    fetched.mockClear()
    // Every request that does not use fetch opens a socket.
    const opened = vi.spyOn(net.Socket.prototype, 'connect').mockImplementation(function (
      this: net.Socket
    ) {
      return this
    })

    const body = JSON.stringify({
      action: 'created',
      data: {
        issue: {
          id: 'door-1',
          shortId: 'SITE-1',
          title: 'Invalid birth date 1990-05-12 for mina.kim@example.test',
          culprit: 'GET /api/calendar/month?birthDate=1990-05-12',
          level: 'error',
          permalink: 'https://errors.example/door-1',
        },
      },
    })
    expect(await call(sign(body), body)).toBe(200)

    expect(fetched).not.toHaveBeenCalled()
    expect(opened).not.toHaveBeenCalled()
    expect(push.send).toHaveBeenCalledTimes(1)
    const sent = JSON.stringify(push.send.mock.calls[0][1]())
    expect(sent).toContain('사이트에 새 오류가 생겼어요.')
    expect(sent).not.toMatch(/1990|mina|example|SITE-1|door-1|birth/i)
  })
})
