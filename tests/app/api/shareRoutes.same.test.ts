// @vitest-environment node
/**
 * Six routes make a share link. Each is its own copy of the same steps (docs/REFACTOR_PLAN.md
 * says how they become one). This test asks the same of all six, so that a change in one, or
 * putting them together, cannot make them differ.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const limit = vi.hoisted(() => vi.fn())
const store = vi.hoisted(() => vi.fn())
const count = vi.hoisted(() => vi.fn())

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: limit }))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/metrics/shareCounts', () => ({ bumpShareCreated: count }))
vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<typeof import('@/lib/tarot/shareLink')>()),
  createShareLink: store,
}))

import { POST as tarot } from '@/app/api/tarot/share/route'
import { POST as report } from '@/app/api/report/share/route'
import { POST as life } from '@/app/api/life/share/route'
import { POST as calendar } from '@/app/api/calendar/share/route'
import { POST as day } from '@/app/api/calendar/day/share/route'

const card = { name: 'The Sun', image: '/images/tarot/sun.webp', isReversed: false }

// The new couple report (claude/couple-report) takes this route away and shares in another way. Then
// the other five still have to agree, and this block with its entry below can go.
const coupleFile = path.join(process.cwd(), 'src/app/api/compatibility/share/route.ts')
const couple = existsSync(coupleFile)
  ? ((await import(coupleFile)) as { POST: typeof tarot })
  : null

/** Route, the smallest body it takes, and the word under which it is counted. */
const ROUTES = [
  {
    path: '/api/tarot/share',
    post: tarot,
    kind: 'tarot',
    body: { question: 'Will it work?', spreadTitle: 'One card', cards: [card] },
  },
  {
    path: '/api/report/share',
    post: report,
    kind: 'report',
    body: { typeName: 'Mountain in fog', oneLiner: 'You wait, then move all at once.' },
  },
  {
    path: '/api/life/share',
    post: life,
    kind: 'life',
    body: { headline: 'The next ten years open up.', curve: [40, 60] },
  },
  {
    path: '/api/calendar/share',
    post: calendar,
    kind: 'calendar',
    body: { periodLabel: 'December', headline: 'A calm month.' },
  },
  {
    path: '/api/calendar/day/share',
    post: day,
    kind: 'day',
    body: { dateLabel: '15 June', score: 80, tone: 'positive', headline: 'Go first today.' },
  },
  ...(couple
    ? [
        {
          path: '/api/compatibility/share',
          post: couple.POST,
          kind: 'compatibility',
          body: { verdict: 'You steady each other.', verdictTone: 'aligned' },
        },
      ]
    : []),
]

beforeEach(() => {
  vi.clearAllMocks()
  store.mockResolvedValue('token-1')
  limit.mockResolvedValue({ allowed: true, headers: new Headers() })
})

describe.each(ROUTES)('$path', ({ path: address, post, kind, body }) => {
  const send = async (raw: string) => {
    const url = `http://localhost:3000${address}`
    const headers = { 'content-type': 'application/json' }
    const res = await post(new NextRequest(url, { method: 'POST', headers, body: raw }))
    return { status: res.status, text: await res.text() }
  }
  const valid = { isKo: false, ...body }

  it('stores the record, counts it once and gives back a public address', async () => {
    const { status, text } = await send(JSON.stringify(valid))
    expect(status).toBe(200)
    expect(JSON.parse(text).data).toMatchObject({ token: 'token-1', path: '/r/token-1' })
    expect(JSON.parse(text).data.url).toMatch(/^https?:\/\/.+\/r\/token-1$/)
    expect(store).toHaveBeenCalledTimes(1)
    expect(store.mock.calls[0][0]).toMatchObject({ v: 1, isKo: false })
    expect(count.mock.calls).toEqual([[kind]])
  })

  it('keeps nothing that it was not asked to keep', async () => {
    const more = { birthDate: '1990-05-15', birthTime: '14:30', email: 'someone@example.com' }
    await send(JSON.stringify({ ...valid, ...more }))
    const kept = JSON.stringify(store.mock.calls[0][0])
    expect(kept).not.toMatch(/1990-05-15|14:30|someone@example/)
  })

  it('refuses a body that is broken or incomplete', async () => {
    for (const [raw, message] of [
      ['{', 'invalid_json'],
      ['{}', 'invalid_share_payload'],
    ]) {
      const { status, text } = await send(raw)
      expect(status).toBe(422)
      expect(text).toContain(message)
    }
    expect(store).not.toHaveBeenCalled()
  })

  it('says so when the record could not be stored, and does not count it', async () => {
    store.mockResolvedValue(null)
    const { status, text } = await send(JSON.stringify(valid))
    expect(status).toBe(500)
    expect(text).toContain('share_create_failed')
    expect(count).not.toHaveBeenCalled()
  })

  it('lets one address make twelve links a minute', async () => {
    await send(JSON.stringify(valid))
    expect(limit).toHaveBeenCalledWith(expect.stringContaining(address), {
      limit: 12,
      windowSeconds: 60,
    })
  })
})
