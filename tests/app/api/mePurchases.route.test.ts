/**
 * Tests for /api/me/purchases — 최근 BonusCreditPurchase(크레딧 팩/보상) 조회.
 *
 * 커버:
 *  - 인증 없으면 401
 *  - purchases 반환 (take:30, userId 강제, orderBy desc)
 *  - 컬럼 없음(P2022 / 메시지 패턴)이면 빈 배열 graceful
 *  - 기타 DB 오류는 500 INTERNAL_ERROR
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const STATUS_MAP: Record<string, number> = {
  INTERNAL_ERROR: 500,
  UNAUTHORIZED: 401,
}

const ctxOverride: { userId: string | null } = { userId: 'user_123' }

vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any) => {
    return async (req: any, ...args: any[]) => {
      if (!ctxOverride.userId) {
        return NextResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', status: 401 } },
          { status: 401 }
        )
      }
      const context = {
        userId: ctxOverride.userId,
        ip: '127.0.0.1',
        locale: 'ko',
        isAuthenticated: true,
        isPremium: false,
      }
      try {
        const result = await handler(req, context, ...args)
        if (result instanceof Response) return result
        if (result?.error) {
          const status = STATUS_MAP[result.error.code] || 500
          return NextResponse.json(
            { success: false, error: { ...result.error, status } },
            { status }
          )
        }
        return NextResponse.json(
          { success: true, data: result.data },
          { status: result.status || 200 }
        )
      } catch {
        return NextResponse.json(
          { success: false, error: { code: 'INTERNAL_ERROR', status: 500 } },
          { status: 500 }
        )
      }
    }
  }),
  createAuthenticatedGuard: vi.fn((opts: any) => ({ ...opts })),
  apiSuccess: vi.fn((data: any, options?: any) => ({ data, status: options?.status })),
  apiError: vi.fn((code: string, message?: string) => ({ error: { code, message } })),
  ErrorCodes: {
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    bonusCreditPurchase: {
      findMany: vi.fn(),
    },
    creditTransaction: { findMany: vi.fn().mockResolvedValue([]) },
  },
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/me/purchases/route'
import { prisma } from '@/lib/db/prisma'

function getReq() {
  return new NextRequest('http://localhost:3000/api/me/purchases')
}

beforeEach(() => {
  vi.clearAllMocks()
  ctxOverride.userId = 'user_123'
})

describe('GET /api/me/purchases', () => {
  it('인증 없으면 401', async () => {
    ctxOverride.userId = null
    const res = await GET(getReq())
    expect(res.status).toBe(401)
  })

  it('purchases 반환, userId 강제 + take:30 + desc', async () => {
    const purchases = [
      {
        id: 'p1',
        createdAt: new Date(),
        amount: 40,
        remaining: 40,
        expiresAt: new Date(),
        expired: false,
        source: 'purchase',
      },
    ]
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue(purchases as any)

    const res = await GET(getReq())
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.data.purchases).toHaveLength(1)
    expect(data.data.purchases[0].source).toBe('purchase')
    const arg = vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any
    expect(arg.where.userId).toBe('user_123')
    expect(arg.take).toBe(30)
    expect(arg.orderBy).toEqual({ createdAt: 'desc' })
  })

  it('a pack bought before the longer time began shows the end of its 12 months', async () => {
    const row = {
      id: 'p1',
      createdAt: new Date('2026-11-05T10:00:00Z'),
      amount: 12,
      remaining: 12,
      expiresAt: new Date('2027-02-05T10:00:00Z'),
      expired: false,
      source: 'purchase',
      stripePaymentId: 'pi_1',
    }
    const gift = { ...row, id: 'g1', source: 'gift', stripePaymentId: null }
    const refunded = { ...row, id: 'r1', expired: true, remaining: 0 }
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([row, gift, refunded] as any)

    const { purchases } = (await (await GET(getReq())).json()).data

    expect(purchases.map((p: { expiresAt: string }) => p.expiresAt.slice(0, 10))).toEqual([
      '2027-11-05',
      '2027-02-05',
      '2027-02-05',
    ])
    // The payment id stays on the server.
    expect(JSON.stringify(purchases)).not.toContain('pi_1')
    expect(purchases[0]).not.toHaveProperty('stripePaymentId')
  })

  // The refund button and its sentence come from here, so they survive a reload and another device.
  it('says which packs have an open refund and which were refunded', async () => {
    const closed = (id: string) => ({
      id,
      createdAt: new Date(),
      amount: 30,
      remaining: 0,
      expiresAt: new Date(),
      expired: true,
      source: 'purchase',
      stripePaymentId: `pi_${id}`,
    })
    const packs = [
      { ...closed('fresh'), expired: false, remaining: 30 },
      closed('held'),
      closed('refunded'),
      closed('ended'),
      { ...closed('gift'), source: 'gift', stripePaymentId: null },
    ]
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue(packs as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      {
        id: 't1',
        type: 'REVOKE',
        amount: -30,
        sourceRef: 'pi_held',
        metadata: { stripeRefund: 'open' },
      },
      { id: 't2', type: 'REVOKE', amount: -30, sourceRef: 'pi_refunded', metadata: null },
    ] as any)

    const { purchases } = (await (await GET(getReq())).json()).data

    expect(purchases.map((p: { refund: unknown }) => p.refund)).toEqual([
      null,
      'open',
      'done',
      null,
      null,
    ])
    const [{ where }] = vi.mocked(prisma.creditTransaction.findMany).mock.calls[0] as any
    expect(where).toMatchObject({
      userId: 'user_123',
      sourceRef: { in: ['pi_held', 'pi_refunded', 'pi_ended'] },
    })
  })

  it('does not read the ledger when no bought pack is closed', async () => {
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
    await GET(getReq())
    expect(prisma.creditTransaction.findMany).not.toHaveBeenCalled()
  })

  it('빈 결과도 정상 반환', async () => {
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
    const res = await GET(getReq())
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.data.purchases).toEqual([])
  })

  it('컬럼 없음(P2022 code)이면 빈 배열 graceful', async () => {
    const err = new Error('missing') as Error & { code?: string }
    err.code = 'P2022'
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockRejectedValue(err)

    const res = await GET(getReq())
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.data.purchases).toEqual([])
  })

  it('컬럼 없음(메시지 패턴)이면 빈 배열 graceful', async () => {
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockRejectedValue(
      new Error('column "remaining" does not exist')
    )
    const res = await GET(getReq())
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.data.purchases).toEqual([])
  })

  it('기타 DB 오류는 500 INTERNAL_ERROR', async () => {
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockRejectedValue(new Error('boom'))
    const res = await GET(getReq())
    const data = await res.json()
    expect(res.status).toBe(500)
    expect(data.error.code).toBe('INTERNAL_ERROR')
  })
})
