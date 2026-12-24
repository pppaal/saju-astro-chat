/**
 * DELETE /api/me/account with stores that keep state: afterwards nothing that belongs to the
 * member is left, the other member keeps everything, and a store that is away never leaves an
 * account that cannot be deleted any more.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { FakeBlob, FakeDb, FakeRedis } from '../../../../helpers/fakeMemberStores'

const stores = vi.hoisted(() => ({
  blob: null as unknown,
  redis: null as unknown,
  db: null as unknown,
  session: null as unknown,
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
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware:
    (handler: (req: unknown, ctx: unknown) => Promise<unknown>) => async (req: unknown) =>
      handler(req, {
        userId: (stores.session as { user: { id: string } }).user.id,
        session: stores.session,
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: true,
      }),
  createAuthenticatedGuard: vi.fn(() => ({})),
  apiSuccess: (data: unknown) => ({ data }),
  apiError: (code: string, message?: string) => ({ error: { code, message } }),
  ErrorCodes: {
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    NOT_FOUND: 'NOT_FOUND',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
    DATABASE_ERROR: 'DATABASE_ERROR',
    SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  },
}))

// Made-up people.
const ANNA = 'cmade0up0anna0000000000aa'
const BEN = 'cmade0up0ben00000000000bb'
const MAIL = 'anna@example.com'

let blob: FakeBlob
let redis: FakeRedis
let db: FakeDb

type Answer = { data?: { deleted: boolean }; error?: { code: string; message?: string } }

async function pressDelete(confirm = MAIL): Promise<Answer> {
  const { DELETE } = await import('@/app/api/me/account/route')
  const req = { json: async () => ({ confirm }) } as unknown as NextRequest
  return (await DELETE(req)) as unknown as Answer
}

/** Everything both people have on one ordinary day. */
function fill(id: string, email: string) {
  db.rows('user').push({
    id,
    email,
    image: blob.add(`profile-photos/${id}/300-new.jpg`),
  })
  blob.add(`profile-photos/${id}/100-first.jpg`)
  blob.add(`profile-photos/${id}/200-second.png`)

  db.rows('userProfile').push({ userId: id, birthDate: '1990-01-01' })
  db.rows('counselorChatSession').push({ id: `chat-${id}`, userId: id })
  db.rows('tarotReading').push({ id: `tarot-${id}`, userId: id })
  db.rows('pushSubscription').push({ id: `push-${id}`, userId: id })

  db.rows('savedPerson').push({ id: `friend-${id}`, userId: id, name: 'Made-up friend' })
  db.rows('sharedResult').push({ id: `shared-${id}`, userId: id })
  db.rows('pageView').push({ id: `view-${id}`, userId: id }, { id: 'guest', userId: null })
  db.rows('funnelEvent').push({ id: `step-${id}`, userId: id })
  db.rows('requestIdempotencyLog').push({ scopedKey: `route:${id}:k1:tag`, owner: 'x' })
  db.rows('bonusCreditPurchase').push(
    { id: `signup-${id}`, userId: id, source: 'signup', stripePaymentId: null, expired: false },
    {
      id: `bought-${id}`,
      userId: id,
      source: 'purchase',
      stripePaymentId: `pi_made_up_${id}`,
      amount: 30,
      remaining: 12,
      expired: false,
    },
    {
      id: `used-${id}`,
      userId: id,
      source: 'purchase',
      stripePaymentId: `pi_used_${id}`,
      amount: 30,
      remaining: 0,
      expired: false,
    }
  )
  db.rows('adminAuditLog').push({
    id: `audit-${id}`,
    targetId: id,
    adminEmail: 'owner@example.com',
    metadata: { targetEmail: email, amount: 5 },
  })

  redis.data.set(`counselor:ctx:stable:v1:${id}:abc`, '"chart"')
  redis.data.set(`counselor:turn-result:${id}:turn1`, '"answer"')
  redis.data.set(`winback:sent:${id}`, '"2026-12-01"')
}

beforeEach(() => {
  vi.resetModules()
  blob = new FakeBlob()
  redis = new FakeRedis()
  db = new FakeDb()
  stores.blob = blob
  stores.redis = redis
  stores.db = db.client()
  stores.session = { user: { id: ANNA, email: MAIL } }
  process.env.UPSTASH_REDIS_REST_URL = 'https://made-up-redis.example.com'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'made-up'
  process.env.BLOB_READ_WRITE_TOKEN = 'made-up'
  fill(ANNA, MAIL)
  fill(BEN, 'ben@example.com')
})

const holds = (value: unknown, needle: string) => JSON.stringify(value).includes(needle)

describe('deleting the account', () => {
  it('removes the photo of today and every earlier photo, and only from this folder', async () => {
    blob.add(`profile-photos/${ANNA}x/1-somebody-else.jpg`)
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect([...blob.files.keys()].sort()).toEqual([
      `profile-photos/${ANNA}x/1-somebody-else.jpg`,
      `profile-photos/${BEN}/100-first.jpg`,
      `profile-photos/${BEN}/200-second.png`,
      `profile-photos/${BEN}/300-new.jpg`,
    ])
  })

  it('removes the visits and steps with the member number, not the ones without', async () => {
    await pressDelete()
    expect(db.rows('pageView').map((r) => r.id)).toEqual(['guest', `view-${BEN}`, 'guest'])
    expect(db.rows('funnelEvent').map((r) => r.id)).toEqual([`step-${BEN}`])
  })

  it('removes the short-lived copies that carry the member number', async () => {
    await pressDelete()
    expect([...redis.data.keys()].filter((k) => k.includes(ANNA))).toEqual([])
    expect([...redis.data.keys()].filter((k) => k.includes(BEN))).toHaveLength(3)
  })

  it('removes the links the member shared, and leaves those of somebody else', async () => {
    const { createShareLink, getShareLink } = await import('@/lib/tarot/shareLink')
    const payload = { v: 1, kind: 'day', isKo: false, headline: 'made up' } as never
    const mine = await createShareLink(payload, ANNA)
    const his = await createShareLink(payload, BEN)
    const guest = await createShareLink(payload)
    // What a stranger can open says nothing about the owner.
    expect(holds(await getShareLink(mine!), ANNA)).toBe(false)

    await pressDelete()
    expect(await getShareLink(mine!)).toBeNull()
    expect(await getShareLink(his!)).not.toBeNull()
    expect(await getShareLink(guest!)).not.toBeNull()
  })

  it('keeps the purchase record without a name or an e-mail, and no other credit row', async () => {
    await pressDelete()
    const left = db.rows('bonusCreditPurchase').filter((r) => r.userId === ANNA)
    expect(left).toEqual([
      {
        id: `bought-${ANNA}`,
        userId: ANNA,
        source: 'purchase',
        stripePaymentId: `pi_made_up_${ANNA}`,
        amount: 30,
        remaining: 12,
        // Nobody can spend them any more.
        expired: true,
      },
      {
        id: `used-${ANNA}`,
        userId: ANNA,
        source: 'purchase',
        stripePaymentId: `pi_used_${ANNA}`,
        amount: 30,
        remaining: 0,
        // Nothing left to close: a later refund at Stripe is handled as before.
        expired: false,
      },
    ])
    expect(db.rows('bonusCreditPurchase').filter((r) => r.userId === BEN)).toHaveLength(3)
  })

  it('keeps the entry of an admin action, without the address of the member', async () => {
    await pressDelete()
    const entry = db.rows('adminAuditLog').find((r) => r.targetId === ANNA)
    expect(entry?.metadata).toEqual({ amount: 5 })
    expect(holds(db.tables, MAIL)).toBe(false)
    expect(holds(db.tables, 'ben@example.com')).toBe(true)
  })

  it('leaves the member number only in the purchase record and the admin entry', async () => {
    await pressDelete()
    const places = Object.entries(db.tables)
      .filter(([, rows]) => holds(rows, ANNA))
      .map(([name]) => name)
    expect(places.sort()).toEqual(['adminAuditLog', 'bonusCreditPurchase'])
  })
})

describe('when something is away', () => {
  it('photo store away: says so, the account is still there, and works later', async () => {
    blob.away = true
    expect((await pressDelete()).error?.code).toBe('SERVICE_UNAVAILABLE')
    expect(db.rows('user').some((r) => r.id === ANNA)).toBe(true)
    blob.away = false
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect([...blob.files.keys()].some((p) => p.includes(ANNA))).toBe(false)
  })

  it('Redis away: says so, the account is still there, and works later', async () => {
    redis.away = true
    expect((await pressDelete()).error?.code).toBe('SERVICE_UNAVAILABLE')
    expect(db.rows('user').some((r) => r.id === ANNA)).toBe(true)
    redis.away = false
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect([...redis.data.keys()].some((k) => k.includes(ANNA))).toBe(false)
  })

  it('database fails in the middle: says so, nothing of the account row is lost', async () => {
    db.failOn = 'adminAuditLog.findMany'
    expect((await pressDelete()).error).toBeDefined()
    expect(db.rows('user').some((r) => r.id === ANNA)).toBe(true)
    expect(db.rows('userProfile').some((r) => r.userId === ANNA)).toBe(true)
    expect(db.rows('bonusCreditPurchase').filter((r) => r.userId === ANNA)).toHaveLength(3)
    db.failOn = null
    expect((await pressDelete()).data).toEqual({ deleted: true })
  })

  it('a table this database does not have does not stop the deletion', async () => {
    for (const table of ['sharedResult', 'savedPerson', 'requestIdempotencyLog', 'funnelEvent']) {
      db.missing.add(table)
    }
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect(db.rows('user').some((r) => r.id === ANNA)).toBe(false)
  })

  it('no photo store set up and a photo in it: does not claim success', async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN
    expect((await pressDelete()).error?.code).toBe('SERVICE_UNAVAILABLE')
    expect(db.rows('user').some((r) => r.id === ANNA)).toBe(true)
  })

  it('no photo store set up and a Google picture: the account can be deleted', async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN
    db.rows('user')[0].image = 'https://lh3.googleusercontent.com/a/made-up'
    expect((await pressDelete()).data).toEqual({ deleted: true })
  })
})

describe('at the same moment', () => {
  it('a photo that arrives while the account goes is removed too', async () => {
    db.beforeUserDelete = () => {
      blob.add(`profile-photos/${ANNA}/400-late.jpg`)
      db.rows('pageView').push({ id: 'late-view', userId: ANNA })
      redis.data.set(`counselor:turn-result:${ANNA}:turn2`, '"late answer"')
    }
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect([...blob.files.keys()].some((p) => p.includes(ANNA))).toBe(false)
    expect(db.rows('pageView').some((r) => r.userId === ANNA)).toBe(false)
    expect([...redis.data.keys()].some((k) => k.includes(ANNA))).toBe(false)
  })

  it('a store that goes away right after the account is gone does not turn it into a failure', async () => {
    db.beforeUserDelete = () => {
      redis.away = true
      blob.add(`profile-photos/${ANNA}/400-late.jpg`)
    }
    expect((await pressDelete()).data).toEqual({ deleted: true })
    // The other stores are still looked at.
    expect([...blob.files.keys()].some((p) => p.includes(ANNA))).toBe(false)
  })

  it('a friend and a shared report that arrive while the account goes are removed too', async () => {
    db.beforeUserDelete = () => {
      db.rows('savedPerson').push({ id: 'late-friend', userId: ANNA, name: 'Made-up friend' })
      db.rows('sharedResult').push({ id: 'late-shared', userId: ANNA })
    }
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect(db.rows('savedPerson').map((r) => r.id)).toEqual([`friend-${BEN}`])
    expect(db.rows('sharedResult').map((r) => r.id)).toEqual([`shared-${BEN}`])
  })

  it('stores that hang after the account is gone hold the answer up for ten seconds, not for each', async () => {
    vi.useFakeTimers()
    try {
      const hang = () => new Promise<never>(() => {})
      db.beforeUserDelete = () => {
        redis.scan = hang
        blob.list = hang
      }
      let res: Answer | null = null
      void pressDelete().then((r) => (res = r))
      await vi.advanceTimersByTimeAsync(10_500)
      expect(res).toEqual({ data: { deleted: true } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('pressing again after it is gone cleans up again and says the same', async () => {
    await pressDelete()
    blob.add(`profile-photos/${ANNA}/500-later.jpg`)
    expect((await pressDelete()).data).toEqual({ deleted: true })
    expect([...blob.files.keys()].some((p) => p.includes(ANNA))).toBe(false)
  })

  it('pressing twice at once ends well for both', async () => {
    const both = await Promise.all([pressDelete(), pressDelete()])
    expect(both.map((r) => r.data)).toEqual([{ deleted: true }, { deleted: true }])
  })

  it('pressing again still needs the right confirmation', async () => {
    await pressDelete()
    expect((await pressDelete('ben@example.com')).error?.code).toBe('VALIDATION_ERROR')
  })

  it('a new account with the same address finds nothing old', async () => {
    await pressDelete()
    const NEW = 'cmade0up0anna0again000000'
    db.rows('user').push({ id: NEW, email: MAIL, image: null })
    const old = Object.entries(db.tables).filter(
      ([name, rows]) => name !== 'user' && holds(rows, MAIL)
    )
    expect(old).toEqual([])
    expect(holds(db.tables, `"userId":"${NEW}"`)).toBe(false)
  })
})
