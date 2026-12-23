/**
 * The error service calls /api/webhook/sentry from its own server, so its call has no Origin
 * header. src/proxy.ts lets the call pass to the route; the route itself checks the signature.
 */
import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/webhook/sentry/route'
import { proxy } from '@/proxy'

const SECRET = 'made-up-secret'
// A greeting without an error in it: the route answers it and does nothing else.
const BODY = JSON.stringify({ action: 'created', data: {} })
const signed = createHmac('sha256', SECRET).update(BODY, 'utf8').digest('hex')

/** The call as the error service sends it: first the door, then the route. */
async function call(signature: string | null): Promise<number> {
  const request = () =>
    new NextRequest('https://example.test/api/webhook/sentry', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(signature ? { 'sentry-hook-signature': signature } : {}),
      },
      body: BODY,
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
  afterEach(() => vi.unstubAllEnvs())

  it('can be reached with the right signature', async () => {
    expect(await call(signed)).toBe(200)
  })

  it('refuses a call without the right signature', async () => {
    expect(await call(null)).toBe(401)
    expect(await call('0'.repeat(signed.length))).toBe(401)
  })
})
