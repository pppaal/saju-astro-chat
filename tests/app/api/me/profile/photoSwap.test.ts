/**
 * PATCH /api/me/profile with a new picture: the picture it replaces leaves our own store — exactly
 * that one file, only from the folder of this member, and never when saving failed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { FakeBlob, FakeDb } from '../../../../helpers/fakeMemberStores'

const stores = vi.hoisted(() => ({ blob: null as unknown, db: null as unknown, userId: '' }))

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock('@vercel/blob', () => ({
  list: (...a: [object]) => (stores.blob as FakeBlob).list(...a),
  del: (...a: [string]) => (stores.blob as FakeBlob).del(...a),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: new Proxy({}, { get: (_t, p) => (stores.db as Record<string | symbol, unknown>)[p] }),
}))
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware:
    (handler: (req: unknown, ctx: unknown) => Promise<unknown>) => async (req: unknown) =>
      handler(req, { userId: stores.userId, ip: '203.0.113.7', locale: 'en' }),
  createAuthenticatedGuard: vi.fn(() => ({})),
  extractLocale: vi.fn(() => 'en'),
}))

// Made-up people.
const ANNA = 'cmade0up0anna0000000000aa'
const BEN = 'cmade0up0ben00000000000bb'
const GOOGLE = 'https://lh3.googleusercontent.com/a/made-up'

let blob: FakeBlob
let db: FakeDb

async function save(body: unknown, userId = ANNA) {
  stores.userId = userId
  const { PATCH } = await import('@/app/api/me/profile/route')
  return PATCH({ json: async () => body, headers: new Headers() } as unknown as NextRequest)
}

const files = () => [...blob.files.keys()].sort()

beforeEach(() => {
  vi.resetModules()
  blob = new FakeBlob()
  db = new FakeDb()
  stores.blob = blob
  stores.db = db.client()
  process.env.BLOB_READ_WRITE_TOKEN = 'made-up'
  db.rows('user').push(
    { id: ANNA, email: 'anna@example.com', image: blob.add(`profile-photos/${ANNA}/1-old.jpg`) },
    { id: BEN, email: 'ben@example.com', image: blob.add(`profile-photos/${BEN}/1-ben.jpg`) }
  )
})

describe('a new picture', () => {
  it('replaces the old one in our store, and nothing else', async () => {
    const next = blob.add(`profile-photos/${ANNA}/2-new.jpg`)
    await save({ image: next })
    expect(db.rows('user')[0].image).toBe(next)
    expect(files()).toEqual([`profile-photos/${ANNA}/2-new.jpg`, `profile-photos/${BEN}/1-ben.jpg`])
  })

  it('no picture at all: the old file goes too', async () => {
    await save({ image: null })
    expect(files()).toEqual([`profile-photos/${BEN}/1-ben.jpg`])
  })

  it('the same picture again stays', async () => {
    await save({ image: db.rows('user')[0].image })
    expect(files()).toHaveLength(2)
  })

  it('a name change touches no file', async () => {
    await save({ name: 'Anna' })
    expect(files()).toHaveLength(2)
  })
})

describe('what is never deleted', () => {
  it('a picture at Google', async () => {
    db.rows('user')[0].image = GOOGLE
    const del = vi.spyOn(blob, 'del')
    await save({ image: blob.add(`profile-photos/${ANNA}/2-new.jpg`) })
    expect(del).not.toHaveBeenCalled()
  })

  it('a file in the folder of somebody else', async () => {
    await save({ image: db.rows('user')[1].image })
    await save({ image: null })
    expect(files()).toEqual([`profile-photos/${BEN}/1-ben.jpg`])
  })

  it('the old picture when saving failed', async () => {
    db.failOn = 'user.update'
    await expect(save({ image: GOOGLE })).rejects.toThrow()
    expect(files()).toHaveLength(2)
  })
})

it('a photo store that is away does not spoil saving', async () => {
  blob.away = true
  const res = await save({ image: GOOGLE })
  expect(res.status).toBe(200)
  expect(db.rows('user')[0].image).toBe(GOOGLE)
})
