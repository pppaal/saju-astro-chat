/**
 * POST /api/year-report/[id]/share — 판매 플래그와 무관, 로그인 필수, 주인만, 완성본만,
 * 설명은 엔진 사실 요약(모델 본문 아님) — 출생 정보 없음.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const session = { current: { user: { id: 'user-A' } } as { user: { id: string } } | null }
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => session.current) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const REC = {
  id: 'ckreportowner0001',
  userId: 'user-A',
  year: 2027,
  inputHash: 'h',
  locale: 'en',
  birthSnapshot: {
    v: 1 as const,
    birthDate: '1994-03-12',
    birthTime: '14:20',
    timeUnknown: false,
    gender: 'female' as const,
    latitude: 41.8781,
    longitude: -87.6298,
    birthTz: 'America/Chicago',
    cityUnknown: false,
    datesTz: 'America/New_York',
  },
  content:
    '# Your 2027 Fire Goat Year\n\n## Your 2027 at a glance\n\nA steady year. Born March 12, 1994, you lead.\n\n## The Fire Goat year and you\n\nSecret details.',
  status: 'completed' as 'completed' | 'generating',
  chargedCredits: 25,
  failReason: null,
  createdAt: new Date(),
  completedAt: new Date(),
  refundedAt: null,
}
vi.mock('@/lib/destiny/yearReport/store', () => ({
  findForOwner: vi.fn(async (id: string, userId: string) =>
    id === REC.id && userId === REC.userId ? REC : null
  ),
}))
const created: Array<Record<string, unknown>> = []
/** The member row, null once the account is deleted. */
const account = { current: { id: 'user-A' } as { id: string } | null }
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    sharedResult: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        created.push(data)
        return { id: `share-${created.length}` }
      }),
      deleteMany: vi.fn(async ({ where }: { where: { id: string } }) => {
        const at = Number(where.id.replace('share-', '')) - 1
        return { count: created.splice(at, 1).length }
      }),
    },
    user: { findUnique: vi.fn(async () => account.current) },
  },
}))

const { POST } = await import('@/app/api/year-report/[id]/share/route')

const call = (id: string) =>
  POST(
    new NextRequest(`http://localhost/api/year-report/${id}/share`, {
      method: 'POST',
      headers: { origin: 'http://localhost' },
    }),
    { params: Promise.resolve({ id }) }
  )

describe('POST /api/year-report/[id]/share', () => {
  beforeEach(() => {
    process.env.YEAR_REPORT_2027 = 'on'
    session.current = { user: { id: 'user-A' } }
    REC.status = 'completed'
    account.current = { id: 'user-A' }
    created.length = 0
  })
  afterEach(() => {
    delete process.env.YEAR_REPORT_2027
  })

  it('sales flag off → the owner can still share', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    expect((await call(REC.id)).status).toBe(200)
    expect(created).toHaveLength(1)
  })

  it('signed out → 401', async () => {
    session.current = null
    expect((await call(REC.id)).status).toBe(401)
    expect(created).toHaveLength(0)
  })

  it('another user → 404 (no leak that the report exists)', async () => {
    session.current = { user: { id: 'user-B' } }
    expect((await call(REC.id)).status).toBe(404)
    expect(created).toHaveLength(0)
  })

  it('the account is deleted while the link is made → 404, and no link stays', async () => {
    account.current = null
    expect((await call(REC.id)).status).toBe(404)
    expect(created).toHaveLength(0)
  })

  it('not finished → 409', async () => {
    REC.status = 'generating'
    expect((await call(REC.id)).status).toBe(409)
  })

  it('no birth snapshot → 422, nothing created', async () => {
    const saved = REC.birthSnapshot
    ;(REC as { birthSnapshot: unknown }).birthSnapshot = null
    try {
      expect((await call(REC.id)).status).toBe(422)
      expect(created).toHaveLength(0)
    } finally {
      REC.birthSnapshot = saved
    }
  })

  it('owner → SharedResult with the title and an engine summary only (never the model text), no resultData', async () => {
    const res = await call(REC.id)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ shareId: 'share-1', url: '/shared/share-1' })
    expect(created).toHaveLength(1)
    const row = created[0]
    expect(row).toMatchObject({
      userId: 'user-A',
      resultType: 'year-report',
      title: 'Your 2027 Fire Goat Year',
    })
    expect(String(row.description)).toContain('In Saju, 2027 starts in early February at Ipchun')
    expect(String(row.description)).not.toMatch(/\d:\d\d (AM|PM)|local time/)
    expect(String(row.description)).toContain('丁未')
    expect(row).not.toHaveProperty('resultData')
    // expiresAt 는 지금 시각으로 정해져 '...41.872Z' 처럼 위도 숫자와 우연히 겹칠 수 있어 뺀다.
    expect(typeof row.expiresAt === 'string' || row.expiresAt instanceof Date).toBe(true)
    const { expiresAt: _expiresAt, ...scanned } = row
    expect(JSON.stringify(scanned)).not.toMatch(
      /1994|March 12|14:20|41\.87|87\.62|Chicago|New_York|female|Secret|steady year/
    )
  })
})
