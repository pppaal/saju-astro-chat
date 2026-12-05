/**
 * 공개 비콘(/api/track/funnel · /api/track/visit)의 본문 상한 — 실제 withApiMiddleware 로.
 *
 * 둘 다 비로그인 public mutation 이라(D29 감사) 레이트리밋만으로는 거대 본문 버퍼링을 못 막는다.
 * content-length 가 상한을 넘으면 핸들러(카운터 · PageView 쓰기) 전에 413 이어야 한다.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 100,
    reset: Date.now() + 60000,
    limit: 240,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '203.0.113.7') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/db/prisma', () => ({ prisma: { pageView: { create: vi.fn() } } }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { POST as funnelPOST } from '@/app/api/track/funnel/route'
import { POST as visitPOST } from '@/app/api/track/visit/route'
import { recordCounter } from '@/lib/metrics'
import { prisma } from '@/lib/db/prisma'

// 런타임이 in-memory body 의 content-length 를 동기 설정하지 않으므로 헤더를 명시한
// 최소 요청으로 본다 — 가드는 본문을 읽기 전에 반환하므로 url · method · headers 면 충분.
function sized(path: string, contentLength: number): NextRequest {
  return {
    url: `http://localhost:3000${path}`,
    method: 'POST',
    headers: new Headers({
      'content-type': 'application/json',
      'content-length': String(contentLength),
    }),
  } as unknown as NextRequest
}

beforeEach(() => vi.clearAllMocks())

describe('public beacon body caps', () => {
  it('funnel: body over 4KB → 413, nothing counted', async () => {
    const res = await funnelPOST(sized('/api/track/funnel', 4 * 1024 + 1))
    expect(res.status).toBe(413)
    expect((await res.json()).error).toBe('payload_too_large')
    expect(recordCounter).not.toHaveBeenCalled()
  })

  it('visit: body over 16KB → 413, no PageView row', async () => {
    const res = await visitPOST(sized('/api/track/visit', 16 * 1024 + 1))
    expect(res.status).toBe(413)
    expect(prisma.pageView.create).not.toHaveBeenCalled()
  })

  it('a body at the cap is not rejected by the cap', async () => {
    // 상한 이하이면 가드를 통과해 핸들러로 간다(여기선 본문이 없어 skipped 200).
    const funnel = await funnelPOST(
      Object.assign(sized('/api/track/funnel', 4 * 1024), {
        json: async () => ({ event: 'not-an-event' }),
      }) as unknown as NextRequest
    )
    expect(funnel.status).toBe(200)
  })
})
