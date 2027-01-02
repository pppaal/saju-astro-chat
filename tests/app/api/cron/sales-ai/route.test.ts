// GET /api/cron/sales-ai: who may start it, what it hands over, and that a failure is a 500, so Vercel shows it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const runSales = vi.hoisted(() => vi.fn())
const rateLimit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/rateLimit', () => ({ rateLimit }))
vi.mock('@/lib/sales/run', () => ({ runSales }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import * as route from '@/app/api/cron/sales-ai/route'

const SECRET = 'made-up-secret'
const call = (authorization?: string) =>
  route.GET(
    new NextRequest('https://example.com/api/cron/sales-ai', {
      headers: authorization ? { authorization } : {},
    })
  )

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', SECRET)
  rateLimit.mockResolvedValue({ allowed: true })
  runSales.mockReset().mockResolvedValue('looked')
})
afterEach(() => vi.unstubAllEnvs())

describe('GET /api/cron/sales-ai', () => {
  it('runs once with the right secret and says how it ended', async () => {
    const before = Date.now()
    const answer = await call(`Bearer ${SECRET}`)
    expect(answer.status).toBe(200)
    expect(await answer.json()).toEqual({ success: true, outcome: 'looked' })
    expect(runSales).toHaveBeenCalledTimes(1)
    const [now, how] = runSales.mock.calls[0]
    expect(now).toBeInstanceOf(Date)
    // Not `asked`, and the call is given up before the function is killed.
    expect(Object.keys(how)).toEqual(['deadlineMs'])
    expect(how.deadlineMs - before).toBeGreaterThanOrEqual(280_000)
    expect(how.deadlineMs - before).toBeLessThan(route.maxDuration * 1000)
  })

  it.each([undefined, 'Bearer wrong', SECRET, 'Bearer '])('refuses %s', async (authorization) => {
    expect((await call(authorization)).status).toBe(401)
    expect(runSales).not.toHaveBeenCalled()
  })

  it('refuses everybody while there is no secret', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await call('Bearer ')).status).toBe(401)
    expect(runSales).not.toHaveBeenCalled()
  })

  it('too many calls: 429, before anything else', async () => {
    rateLimit.mockResolvedValue({ allowed: false })
    expect((await call(`Bearer ${SECRET}`)).status).toBe(429)
    expect(runSales).not.toHaveBeenCalled()
  })

  it('a run that breaks is a 500 without details', async () => {
    runSales.mockRejectedValue(new Error('made-up inner text'))
    const answer = await call(`Bearer ${SECRET}`)
    expect(answer.status).toBe(500)
    expect(await answer.text()).not.toContain('inner text')
  })

  it('cannot be started by POST', () => expect('POST' in route).toBe(false))
})
