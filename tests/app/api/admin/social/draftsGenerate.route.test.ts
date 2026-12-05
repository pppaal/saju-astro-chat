/**
 * GET /api/admin/social/drafts · POST /api/admin/social/generate — 어드민 전용 + zod 검증.
 *
 * D29 손검사: 둘 다 createAdminGuard(실제 미들웨어로 확인) 뒤에 있고, 입력은 zod 로 본다.
 * 예전엔 틀린 날짜를 조용히 '오늘(KST)'로 바꿔서, 오타 난 날짜로 '다시 생성(force)'을 누르면
 * 오늘의 미발행 초안이 재생성됐다 — 이제 422 로 거부하고 생성기를 부르지 않는다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const getDrafts = vi.fn()
const listDraftDates = vi.fn()
const ensureDrafts = vi.fn()
const regenerateDrafts = vi.fn()
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: (...a: unknown[]) => getDrafts(...a),
  listDraftDates: (...a: unknown[]) => listDraftDates(...a),
  ensureDrafts: (...a: unknown[]) => ensureDrafts(...a),
  regenerateDrafts: (...a: unknown[]) => regenerateDrafts(...a),
}))
const generateDailyDrafts = vi.fn()
vi.mock('@/lib/social/generateDrafts', () => ({
  generateDailyDrafts: (...a: unknown[]) => generateDailyDrafts(...a),
  todayKeyKST: () => '2026-11-29',
}))
vi.mock('@/lib/social/publish', () => ({
  configuredPlatforms: () => [],
  autoPublishLocales: () => [],
}))

import { GET as draftsGET } from '@/app/api/admin/social/drafts/route'
import { POST as generatePOST } from '@/app/api/admin/social/generate/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function draftsReq(date?: string): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/social/drafts')
  if (date !== undefined) url.searchParams.set('date', date)
  return new NextRequest(url)
}

function generateReq(body?: string): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/social/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    ...(body !== undefined ? { body } : {}),
  })
}

const asAdmin = () => {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true)
}

describe('admin social drafts / generate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getDrafts.mockResolvedValue([{ id: 'd1' }])
    listDraftDates.mockResolvedValue(['2026-11-29'])
    ensureDrafts.mockResolvedValue({ drafts: [{ id: 'd1' }], created: true })
    regenerateDrafts.mockResolvedValue({ drafts: [{ id: 'd2' }], created: true })
  })
  afterEach(() => vi.clearAllMocks())

  describe('admin guard', () => {
    it('signed out → 401, non-admin → 403, nothing read or generated', async () => {
      vi.mocked(getServerSession).mockResolvedValue(null)
      expect((await draftsGET(draftsReq())).status).toBe(401)
      expect((await generatePOST(generateReq('{}'))).status).toBe(401)

      vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
      vi.mocked(isAdminUser).mockResolvedValue(false)
      expect((await draftsGET(draftsReq())).status).toBe(403)
      expect((await generatePOST(generateReq('{}'))).status).toBe(403)

      expect(getDrafts).not.toHaveBeenCalled()
      expect(ensureDrafts).not.toHaveBeenCalled()
      expect(regenerateDrafts).not.toHaveBeenCalled()
    })
  })

  describe('GET drafts ?date=', () => {
    it('no date or empty date → today (KST)', async () => {
      asAdmin()
      for (const req of [draftsReq(), draftsReq('')]) {
        const res = await draftsGET(req)
        expect(res.status).toBe(200)
        expect((await res.json()).data.date).toBe('2026-11-29')
      }
      expect(getDrafts).toHaveBeenCalledWith('2026-11-29')
    })

    it('a real date is used as given', async () => {
      asAdmin()
      const res = await draftsGET(draftsReq('2026-11-02'))
      expect((await res.json()).data.date).toBe('2026-11-02')
      expect(getDrafts).toHaveBeenCalledWith('2026-11-02')
    })

    it.each(['2026-13-01', '2026-02-30', '26-11-29', 'today'])(
      '%s → 422, not silently swapped for today',
      async (bad) => {
        asAdmin()
        const res = await draftsGET(draftsReq(bad))
        expect(res.status).toBe(422)
        expect(getDrafts).not.toHaveBeenCalled()
      }
    )
  })

  describe('POST generate { date?, force? }', () => {
    it('no body → today, ensure (not force)', async () => {
      asAdmin()
      const res = await generatePOST(generateReq())
      expect(res.status).toBe(200)
      expect(ensureDrafts.mock.calls[0][0]).toBe('2026-11-29')
      expect(regenerateDrafts).not.toHaveBeenCalled()
    })

    it('valid date + force:true → regenerate that date', async () => {
      asAdmin()
      const res = await generatePOST(
        generateReq(JSON.stringify({ date: '2026-11-02', force: true }))
      )
      expect(res.status).toBe(200)
      expect(regenerateDrafts.mock.calls[0][0]).toBe('2026-11-02')
      expect(ensureDrafts).not.toHaveBeenCalled()
    })

    it.each([
      ['impossible date with force', { date: '2026-02-30', force: true }],
      ['bad date format', { date: '2026/11/02' }],
      ['force not a boolean', { force: 'true' }],
      ['not an object', [1, 2]],
    ])('%s → 422, generator not called', async (_label, body) => {
      asAdmin()
      const res = await generatePOST(generateReq(JSON.stringify(body)))
      expect(res.status).toBe(422)
      expect(ensureDrafts).not.toHaveBeenCalled()
      expect(regenerateDrafts).not.toHaveBeenCalled()
      expect(generateDailyDrafts).not.toHaveBeenCalled()
    })
  })
})
