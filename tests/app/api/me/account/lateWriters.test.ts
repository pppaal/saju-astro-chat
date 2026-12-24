/**
 * A device that is still signed in after the account was deleted on another one: what it stores
 * does not stay under the old number. With an account, everything is stored as before.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { globSync, readFileSync } from 'node:fs'
import type { NextRequest } from 'next/server'
import { FakeBlob, FakeDb, FakeRedis } from '../../../../helpers/fakeMemberStores'

const stores = vi.hoisted(() => ({
  blob: null as unknown,
  redis: null as unknown,
  db: null as unknown,
  userId: '',
}))

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock('@upstash/redis', () => ({
  Redis: vi.fn(function () {
    return stores.redis
  }),
}))
vi.mock('@vercel/blob', () => ({
  put: (...a: [string]) => (stores.blob as FakeBlob).put(...a),
  list: (...a: [object]) => (stores.blob as FakeBlob).list(...a),
  del: (...a: [string]) => (stores.blob as FakeBlob).del(...a),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: new Proxy({}, { get: (_t, p) => (stores.db as Record<string | symbol, unknown>)[p] }),
}))
vi.mock('@/lib/destiny/counselorContext', () => ({
  buildDestinyContext: vi.fn(async () => ({ stable: 'chart', daily: 'day', degraded: false })),
}))
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware:
    (handler: (req: unknown, ctx: unknown) => Promise<unknown>) => async (req: unknown) =>
      handler(req, { userId: stores.userId, ip: '203.0.113.7', locale: 'en' }),
  createAuthenticatedGuard: vi.fn(() => ({})),
  createSimpleGuard: vi.fn(() => ({})),
  apiSuccess: (data: unknown) => ({ data }),
  apiError: (code: string, message?: string) => ({ error: { code, message } }),
  ErrorCodes: {
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    NOT_FOUND: 'NOT_FOUND',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
    DATABASE_ERROR: 'DATABASE_ERROR',
  },
}))

// Made-up people.
const GONE = 'cmade0up0gone0000000000aa'
const HERE = 'cmade0up0here0000000000bb'

let blob: FakeBlob
let redis: FakeRedis
let db: FakeDb

beforeEach(() => {
  vi.resetModules()
  blob = new FakeBlob()
  redis = new FakeRedis()
  db = new FakeDb()
  stores.blob = blob
  stores.redis = redis
  stores.db = db.client()
  process.env.UPSTASH_REDIS_REST_URL = 'https://made-up-redis.example.com'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'made-up'
  process.env.BLOB_READ_WRITE_TOKEN = 'made-up'
  db.rows('user').push({ id: HERE, email: 'here@example.com', image: null })
})

function jsonRequest(body: unknown): NextRequest {
  return {
    json: async () => body,
    headers: new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone) Mobile', host: 'example.com' }),
  } as unknown as NextRequest
}

describe('a photo that finishes uploading after the account is gone', () => {
  const upload = async (userId: string) => {
    stores.userId = userId
    const { POST } = await import('@/app/api/me/upload-photo/route')
    const form = new FormData()
    form.set('file', new File(['x'], 'me.jpg', { type: 'image/jpeg' }))
    const req = { formData: async () => form, headers: new Headers() } as unknown as NextRequest
    return (await POST(req)) as unknown as { data?: { url: string }; error?: { code: string } }
  }

  it('is taken back, and the answer is not a success', async () => {
    const res = await upload(GONE)
    expect(res.data).toBeUndefined()
    expect(res.error?.code).toBe('NOT_FOUND')
    expect(blob.files.size).toBe(0)
  })

  it('is taken back when nobody can say whether the account is there', async () => {
    db.failOn = 'user.findUnique'
    expect((await upload(HERE)).error?.code).toBe('INTERNAL_ERROR')
    expect(blob.files.size).toBe(0)
  })

  it('stays for a member', async () => {
    expect((await upload(HERE)).data?.url).toContain(`profile-photos/${HERE}/`)
    expect(blob.files.size).toBe(1)
  })
})

describe('a friend saved by a device that is still signed in', () => {
  const save = async (userId: string) => {
    stores.userId = userId
    const { POST } = await import('@/app/api/me/circle/route')
    const friend = { name: 'Made-up friend', relation: 'friend', birthDate: '1990-01-01' }
    return (await POST(jsonRequest(friend))) as unknown as {
      data?: { person: { name: string } }
      error?: { code: string; message: string }
    }
  }
  const notFound = { code: 'NOT_FOUND', message: 'Account not found' }

  it('does not stay, and the answer is not a success', async () => {
    expect((await save(GONE)).error).toEqual(notFound)
    expect(db.rows('savedPerson')).toEqual([])
  })

  it('gets the same answer where the database itself refuses the row', async () => {
    db.refuse = { name: 'savedPerson.create', code: 'P2003' }
    expect((await save(GONE)).error).toEqual(notFound)
    expect(db.rows('savedPerson')).toEqual([])
  })

  it('stays for a member, also when nobody can say whether the account is there', async () => {
    expect((await save(HERE)).data?.person.name).toBe('Made-up friend')
    db.failOn = 'user.findUnique'
    expect((await save(HERE)).data?.person.name).toBe('Made-up friend')
    expect(db.rows('savedPerson').map((r) => r.userId)).toEqual([HERE, HERE])
  })
})

describe('visits and steps of a device that is still signed in', () => {
  it('a visit keeps the page and loses the number', async () => {
    const { POST } = await import('@/app/api/track/visit/route')
    stores.userId = GONE
    await POST(jsonRequest({ path: '/calendar' }))
    stores.userId = HERE
    await POST(jsonRequest({ path: '/tarot' }))
    expect(db.rows('pageView').map((r) => [r.path, r.userId, r.isLoggedIn])).toEqual([
      ['/calendar', null, false],
      ['/tarot', HERE, true],
    ])
  })

  it('a step loses the number too', async () => {
    const { recordFunnelEvent } = await import('@/lib/funnel/funnelEventStore')
    const client = stores.db as Parameters<typeof recordFunnelEvent>[0]
    expect(await recordFunnelEvent(client, { type: 'calendar.shown', userId: GONE })).toBe(true)
    expect(await recordFunnelEvent(client, { type: 'calendar.shown', userId: HERE })).toBe(true)
    expect(await recordFunnelEvent(client, { type: 'calendar.shown' })).toBe(true)
    expect(db.rows('funnelEvent').map((r) => r.userId)).toEqual([null, HERE, null])
  })
})

describe('a link shared by a device that is still signed in', () => {
  const payload = { v: 1, kind: 'day', isKo: false, headline: 'made up' } as never

  it('is not made', async () => {
    const { createShareLink } = await import('@/lib/tarot/shareLink')
    expect(await createShareLink(payload, GONE)).toBeNull()
    expect(redis.data.size).toBe(0)
  })

  it('is made for a member, and the note stands beside it', async () => {
    const { createShareLink } = await import('@/lib/tarot/shareLink')
    const token = await createShareLink(payload, HERE)
    expect([...redis.data.keys()].sort()).toEqual([
      `share:by:${HERE}:${token}`,
      `tarot:share:${token}`,
    ])
  })
})

describe('the chart text kept for the counselor', () => {
  const birth = {
    birthDate: '1990-01-01',
    birthTime: '08:30',
    gender: 'female',
    timezone: 'America/New_York',
    latitude: 40.7,
    longitude: -74,
  }

  it('is not kept under the number of somebody who left', async () => {
    const { ensureCounselorContext } = await import('@/lib/destiny/counselorContextCache')
    await ensureCounselorContext(birth as never, GONE, 'en')
    expect([...redis.data.keys()].filter((k) => k.includes(GONE))).toEqual([])
    await ensureCounselorContext(birth as never, HERE, 'en')
    expect([...redis.data.keys()].filter((k) => k.includes(HERE))).toHaveLength(2)
  })
})

describe('every place that stores a row under a member number the database does not check', () => {
  it('looks afterwards whether the account is still there', () => {
    const writes = /\.(savedPerson|sharedResult|pageView|funnelEvent)\.(create|createMany|upsert)\(/
    const files = globSync('src/**/*.ts', { cwd: process.cwd() }).filter((file) =>
      writes.test(readFileSync(file, 'utf8'))
    )
    expect(files.length).toBeGreaterThanOrEqual(4)
    expect(
      files.filter((f) => !/memberExists\(|dropNumberIfGone\(/.test(readFileSync(f, 'utf8')))
    ).toEqual([])
  })
})

describe('every way to make a link', () => {
  it('says who made it', () => {
    const files = globSync('src/app/**/*.ts', { cwd: process.cwd() })
    const calls = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/createShareLink\(([^()]*)\)/g)].map(
        (m) => `${file}: ${m[1].trim()}`
      )
    )
    expect(calls.length).toBeGreaterThanOrEqual(6)
    expect(calls.filter((c) => !/,\s*context\.userId$/.test(c))).toEqual([])
  })
})
