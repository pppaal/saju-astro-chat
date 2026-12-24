// 방문·단계 비콘 — 뺀 기기는 아무것도 보내지 않고, 보통 브라우저는 예전 그대로 보낸다.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_BROWSER_HEADER } from '@/lib/analytics/countMark'
import { postCount } from '@/lib/analytics/postCount'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'

const fetchMock = vi.fn(async (..._args: unknown[]) => new Response('{}'))

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const mark = (cookies: string) => vi.spyOn(document, 'cookie', 'get').mockReturnValue(cookies)

describe('postCount', () => {
  it('an ordinary browser sends exactly what it sent before', () => {
    postCount('/api/track/visit', { path: '/tarot' })
    expect(fetchMock.mock.calls).toEqual([
      [
        '/api/track/visit',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"path":"/tarot"}',
          keepalive: true,
          cache: 'no-store',
        },
      ],
    ])
  })

  it('a marked device sends nothing at all — no visit, no step, no payment step', () => {
    mark('locale=en; dp_no_count=1')
    postCount('/api/track/visit', { path: '/tarot' })
    trackFunnel('calendar.shown')
    trackFunnelEvent('checkout_started', { pack: 'starter' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('other cookies never stop the count', () => {
    mark('locale=en; dp_no_counter=1; x_dp_no_count=1; dp_no_count=0')
    trackFunnel('calendar.shown')
    trackFunnelEvent('checkout_started', { pack: 'starter' })
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/track/funnel', '/api/track/event'])
  })

  it('a browser steered by a program says so, and the server leaves it out', () => {
    vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(true)
    trackFunnel('calendar.shown')
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).toMatchObject({ [TEST_BROWSER_HEADER]: '1' })
  })

  it('never throws when the network or fetch itself fails', () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    expect(() => trackFunnel('calendar.shown')).not.toThrow()
    fetchMock.mockImplementationOnce(() => {
      throw new Error('blocked')
    })
    expect(() => trackFunnel('calendar.shown')).not.toThrow()
  })
})
