/**
 * /api/compatibility/counselor/warm — the tables of a pair are counted when the counselor is opened, so the first
 * question does not wait for them. That the stored parts are the ones a question reads is shown in
 * ../longForm.real.node.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ context: vi.fn(), sheet: vi.fn() }))
// Sign-in, the other-site check and the limit are the shared door (tests/lib/api).
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware:
    (handler: (req: Request) => Promise<Response>, options: object) => async (req: Request) =>
      (await h.context(req, options)).error ?? handler(req),
  createAuthenticatedGuard: (options: object) => options,
}))
vi.mock('@/lib/compatibility/coupleSheetStore', () => ({ ensureCoupleSheet: h.sheet }))

import { POST } from '@/app/api/compatibility/counselor/warm/route'

// Made-up births.
const PLACE = { timeZone: 'America/Chicago', latitude: 41.8781, longitude: -87.6298 }
const LEO = { date: '1984-08-17', time: '09:15', gender: 'male', ...PLACE }
const JUNE = { date: '1986-05-02', time: '21:40', gender: 'female', relation: 'lover', ...PLACE }
const BODY = { persons: [LEO, JUNE], lang: 'en', userTimezone: 'America/New_York' }
const post = (body: unknown) =>
  POST(
    new NextRequest('http://localhost/api/compatibility/counselor/warm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  )

describe('/api/compatibility/counselor/warm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('COUNSELOR_FORM', '')
    h.context.mockResolvedValue({ context: { userId: 'user-1' } })
    h.sheet.mockResolvedValue({ text: 'T', unavailable: [], missing: [] })
    return () => vi.unstubAllEnvs()
  })

  it('counts the tables of both, for the viewer and the kind of bond', async () => {
    const res = await post(BODY)
    expect([res.status, await res.json()]).toEqual([200, { ok: true }])
    expect(h.sheet).toHaveBeenCalledTimes(1)
    expect(h.sheet.mock.calls[0][0]).toMatchObject({
      seeds: [{ date: '1984-08-17' }, { date: '1986-05-02' }],
      viewerTz: 'America/New_York',
      lang: 'en',
      sources: { saju: true, astro: true },
      relation: 'lover',
    })
  })

  it('goes through the shared door, takes no credit, and stops where the door does', async () => {
    h.context.mockResolvedValueOnce({ error: new Response(null, { status: 401 }) })
    expect((await post(BODY)).status).toBe(401)
    expect(h.sheet).not.toHaveBeenCalled()
    expect(h.context.mock.calls[0][1]).toMatchObject({
      limit: 12,
      requireCredits: false,
      maxBodyBytes: 64 * 1024,
    })
  })

  it.each([
    ['no JSON', '{'],
    ['one person', { ...BODY, persons: [LEO] }],
    ['a date that is none', { ...BODY, persons: [LEO, { ...JUNE, date: 'soon' }] }],
    ['no time zone and no place', { ...BODY, persons: [LEO, { date: '1986-05-02' }] }],
  ])('%s: refused, nothing counted', async (_name, body) => {
    const res = await post(body)
    expect([400, 422]).toContain(res.status)
    expect(h.sheet).not.toHaveBeenCalled()
  })

  it('a table that cannot be counted is no error for the page, and the old form has nothing to count', async () => {
    h.sheet.mockRejectedValueOnce(new Error('no tables'))
    const res = await post(BODY)
    expect([res.status, await res.json()]).toEqual([200, { ok: false }])
    vi.stubEnv('COUNSELOR_FORM', 'rules')
    h.sheet.mockClear()
    expect((await post(BODY)).status).toBe(200)
    expect(h.sheet).not.toHaveBeenCalled()
  })
})
