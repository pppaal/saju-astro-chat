/**
 * GET /api/admin/left-members — counts what is left of people without an account. Admin only, read
 * only, and nobody can be recognised in the answer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { readFileSync } from 'node:fs'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/db/prisma', () => ({ prisma: { $queryRaw: vi.fn(), user: { count: vi.fn() } } }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@vercel/blob', () => ({ list: vi.fn(), del: vi.fn(), put: vi.fn() }))

import { del, list } from '@vercel/blob'
import { GET } from '@/app/api/admin/left-members/route'
import { TIED_TABLES, UNTIED_TABLES } from '@/lib/admin/leftMembers'
import { isAdminUser } from '@/lib/auth/admin'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'

const GONE = 'cmade0up0gone000000000000a'
const HERE = 'cmade0up0here000000000000b'

const ask = async () => {
  const res = await GET(new NextRequest('http://localhost:3000/api/admin/left-members'))
  return { status: res.status, body: await res.json() }
}

/** The text of the query without the values. */
const sqlOf = (query: unknown) => (query as { strings: readonly string[] }).strings.join('?')

describe('GET /api/admin/left-members', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.BLOB_READ_WRITE_TOKEN = 'made-up'
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.com' },
      expires: '2099-12-31',
    } as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ rows: 3, people: 2 }] as never)
    vi.mocked(prisma.user.count).mockImplementation((async ({ where }: never) =>
      'id' in (where as object) ? 1 : 4) as never)
    vi.mocked(list).mockResolvedValue({
      blobs: [],
      folders: [`profile-photos/${GONE}/`, `profile-photos/${HERE}/`],
      hasMore: false,
    } as never)
  })
  afterEach(() => {
    delete process.env.BLOB_READ_WRITE_TOKEN
  })

  it('is closed for everybody but an admin', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await ask()).status).toBe(401)
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'u1', email: 'member@example.com' },
      expires: '2099-12-31',
    } as never)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await ask()).status).toBe(403)
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
  })

  it('gives numbers for every place', async () => {
    const { status, body } = await ask()
    expect(status).toBe(200)
    const report = body.data
    expect(Object.keys(report.untied)).toEqual([...UNTIED_TABLES])
    expect(Object.keys(report.tied)).toEqual([...TIED_TABLES])
    expect(report.untied.PageView).toEqual({ rows: 3, people: 2 })
    expect(report.photoFolders).toBe(1)
    expect(report.picturesInEarlierStore).toBe(4)
  })

  it('a bought pack counts as open only while it holds credits', async () => {
    await ask()
    const open = vi
      .mocked(prisma.$queryRaw)
      .mock.calls.map(([q]) => q as unknown as { sql: string })
      .filter((q) => /NOT t\."expired"/.test(q.sql))
    expect(open).toHaveLength(1)
    expect(open[0].sql).toMatch(/NOT t\."expired" AND t\."remaining" > 0/)
  })

  it('names nobody', async () => {
    const text = JSON.stringify((await ask()).body)
    expect(text).not.toContain(GONE)
    expect(text).not.toContain(HERE)
    expect(text).not.toContain('@')
  })

  it('only reads: every query is a SELECT and no file is deleted', async () => {
    await ask()
    const queries = vi.mocked(prisma.$queryRaw).mock.calls.map(([q]) => sqlOf(q))
    expect(queries.length).toBeGreaterThan(15)
    for (const query of queries) {
      expect(query).toMatch(/^SELECT count\(/)
      expect(query).not.toMatch(/\b(DELETE|UPDATE|INSERT|ALTER|DROP|TRUNCATE)\b/)
    }
    expect(del).not.toHaveBeenCalled()
    expect(readFileSync('src/lib/admin/leftMembers.ts', 'utf8')).not.toMatch(
      /delete(Many)?\(|update(Many)?\(|create(Many)?\(|\$execute/
    )
  })

  it('a table that is not there counts 0, a store that is away counts as unknown', async () => {
    vi.mocked(prisma.$queryRaw).mockImplementation((async (q: unknown) => {
      if (sqlOf(q).includes('"SharedResult"')) {
        throw Object.assign(new Error('relation does not exist'), { code: '42P01' })
      }
      if (sqlOf(q).includes('"PageView"')) throw new Error('database away')
      return [{ rows: 0, people: 0 }]
    }) as never)
    vi.mocked(list).mockRejectedValue(new Error('store away'))
    const { status, body } = await ask()
    expect(status).toBe(200)
    expect(body.data.untied.SharedResult).toEqual({ rows: 0, people: 0 })
    expect(body.data.untied.PageView).toBeNull()
    expect(body.data.photoFolders).toBeNull()
  })
})
