import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/ApiClient', () => ({ apiFetch }))

import {
  fetchInvite,
  fetchReport,
  makeLink,
  takeLinkBack,
} from '@/components/compatibility/couple/api'
import type { CoupleReportRequest } from '@/lib/compatibility/coupleReport/types'

const REQUEST: CoupleReportRequest = {
  kind: 'friends',
  first: { birthDate: '1990-01-02' },
  second: { birthDate: '1991-03-04' },
  timeZone: 'America/Denver',
}
const answer = (status: number, body: unknown) =>
  new Response(body === undefined ? 'no json' : JSON.stringify(body), { status })

let online = true
beforeEach(() => {
  apiFetch.mockReset()
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
})
afterEach(() => vi.restoreAllMocks())

describe('the requests of the couple page', () => {
  it('hands over what the server answered', async () => {
    apiFetch.mockResolvedValue(answer(200, { data: { report: { v: 1 } } }))
    expect(await fetchReport(REQUEST)).toEqual({ data: { report: { v: 1 } } })
    const [url, init] = apiFetch.mock.calls[0]
    expect(url).toBe('/api/compatibility/couple')
    expect(JSON.parse(init.body)).toEqual(REQUEST)
    // A free page: nobody is asked to sign in because of it.
    expect(init.suppressAuthModal).toBe(true)
  })

  it.each([
    ['busy', 429],
    ['under18', 403],
    ['gone', 404],
    ['failed', 500],
    ['failed', 400],
  ])('turns the answer into "%s" (%i)', async (trouble, status) => {
    apiFetch.mockResolvedValue(answer(status, { error: 'x' }))
    expect(await makeLink({ what: 'result', sealedDates: null, ...REQUEST })).toEqual({ trouble })
  })

  it('does not take a page that is no answer for one', async () => {
    apiFetch.mockResolvedValue(answer(200, undefined))
    expect(await fetchReport(REQUEST)).toEqual({ trouble: 'failed' })
  })

  it('knows a missing network from a broken server', async () => {
    apiFetch.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await fetchReport(REQUEST)).toEqual({ trouble: 'failed' })
    online = false
    expect(await fetchReport(REQUEST)).toEqual({ trouble: 'offline' })
  })

  it('stops waiting after half a minute', async () => {
    vi.useFakeTimers()
    apiFetch.mockImplementation(
      (_url, { signal }: RequestInit) =>
        new Promise((_resolve, reject) =>
          signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
        )
    )
    const waiting = fetchReport(REQUEST)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(await waiting).toEqual({ trouble: 'failed' })
    vi.useRealTimers()
  })

  it('fetches the drawings while the report is being written, and only once', async () => {
    const asked: string[] = []
    vi.stubGlobal(
      'Image',
      class {
        set src(address: string) {
          asked.push(address)
        }
      }
    )
    vi.resetModules()
    const page = await import('@/components/compatibility/couple/api')
    let write = (_report: Response) => {}
    apiFetch.mockImplementation(() => new Promise((resolve) => (write = resolve)))
    const waiting = page.fetchReport(REQUEST)
    expect(asked).toHaveLength(10)
    expect(asked).toContain('/ink/day/v1/tree.svg')
    write(answer(200, { data: {} }))
    await waiting

    apiFetch.mockImplementation(async () => answer(200, { data: {} }))
    await page.fetchReport(REQUEST)
    expect(asked).toHaveLength(10)
    vi.unstubAllGlobals()
  })

  it('asks for an invite by its token and takes a link back with its secret', async () => {
    apiFetch.mockImplementation(async () => answer(200, { data: { invite: null } }))
    await fetchInvite('a/b?c')
    expect(apiFetch.mock.lastCall?.[0]).toBe('/api/compatibility/couple/share?token=a%2Fb%3Fc')
    // The tab also remembers whose birthday the link is for. The server gets only what it needs.
    const kept = { token: 'tok', undo: 'secret', url: 'https://x', about: '03 / 14 / 1992' }
    await takeLinkBack(kept)
    const [url, init] = apiFetch.mock.lastCall ?? []
    expect([url, init.method, JSON.parse(init.body)]).toEqual([
      '/api/compatibility/couple/share',
      'DELETE',
      { token: 'tok', undo: 'secret' },
    ])
  })
})
