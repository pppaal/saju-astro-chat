// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const drawn = vi.hoisted(() => ({ bytes: 4, times: 0 }))
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor() {
      drawn.times++
      return new Response(new Uint8Array(drawn.bytes))
    }
  },
}))
const rateLimit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/rateLimit', () => ({ rateLimit }))
vi.mock('@/lib/request-ip', () => ({ getClientIp: () => '203.0.113.7' }))
const error = vi.hoisted(() => vi.fn())
vi.mock('@/lib/logger', () => ({ logger: { error } }))

import { GET as emptyTable } from '@/app/korean-zodiac/table/picture/route'
import { GET } from '@/app/korean-zodiac/table/[seats]/picture/route'

const ask = (seats: string) =>
  GET(new Request(`https://example.com/korean-zodiac/table/${seats}/picture?v=1`), {
    params: Promise.resolve({ seats }),
  })

beforeEach(() => {
  drawn.bytes = 4
  drawn.times = 0
  rateLimit.mockReset().mockResolvedValue({ allowed: true })
  error.mockReset()
})

describe('the picture route of the table', () => {
  it('gives a picture that may be kept for a year, but not listed', async () => {
    for (const res of [
      await ask('ox-rabbit-rabbit'),
      await emptyTable(new Request('https://example.com/korean-zodiac/table/picture')),
    ]) {
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/png')
      expect(res.headers.get('cache-control')).toContain('s-maxage=31536000')
      expect(res.headers.get('x-robots-tag')).toBe('noindex')
    }
  })

  it.each(['cat', 'rabbit-ox', 'ox-1997'])('draws nothing for %s', async (seats) => {
    const res = await ask(seats)
    expect(res.status).toBe(404)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(drawn.times).toBe(0)
  })

  it('sixty pictures a minute for one address, and no animal in the key', async () => {
    rateLimit.mockResolvedValue({ allowed: false })
    const res = await ask('ox-rabbit')
    expect(res.status).toBe(429)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(rateLimit).toHaveBeenCalledWith('zodiac:table:203.0.113.7', {
      limit: 60,
      windowSeconds: 60,
    })
  })

  it('an empty drawing is an error and is not kept', async () => {
    drawn.bytes = 0
    const res = await ask('ox-rabbit')
    expect(res.status).toBe(500)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(error).toHaveBeenCalledOnce()
    expect(JSON.stringify(error.mock.calls)).not.toMatch(/ox|rabbit/)
  })
})
