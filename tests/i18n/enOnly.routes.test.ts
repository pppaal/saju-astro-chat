/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — 라우트 단위 locale/lang 입력 정규화.
 *
 * withApiMiddleware 는 통과형 목으로 두고(context.locale 도 일부러 'ko'), 라우트가 *스스로*
 * 클라이언트 입력을 스위치로 정규화하는지 본다:
 *  - POST /api/compatibility/report : body.lang 'ko' / 미지정(예전 기본 ko) → buildCompatReport 에 'en'
 *  - POST /api/me/push-subscription : body.locale 'ko' / 미지정(zod 기본 ko) → DB 에 'en' 저장
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any) => {
    return async (req: any, ...args: any[]) => {
      const context = {
        userId: 'user-1',
        session: { user: { id: 'user-1' } },
        ip: '127.0.0.1',
        locale: 'ko',
        isAuthenticated: true,
        isPremium: false,
      }
      const result = await handler(req, context, ...args)
      if (result instanceof Response) return result
      if (result?.error) {
        return NextResponse.json({ success: false, error: result.error }, { status: 422 })
      }
      return NextResponse.json({ success: true, data: result.data }, { status: 200 })
    }
  }),
  createAstrologyGuard: vi.fn(() => ({})),
  createAuthenticatedGuard: vi.fn(() => ({})),
  apiSuccess: vi.fn((data: any, options?: any) => ({ data, status: options?.status })),
  apiError: vi.fn((code: string, message?: string) => ({ error: { code, message } })),
  ErrorCodes: {
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
    NOT_FOUND: 'NOT_FOUND',
  },
}))

vi.mock('@/lib/compatibility/compatReport', () => ({
  buildCompatReport: vi.fn(() => ({ synView: null })),
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    pushSubscription: {
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { POST as compatReportPOST } from '@/app/api/compatibility/report/route'
import { POST as pushSubscribePOST } from '@/app/api/me/push-subscription/route'
import { buildCompatReport } from '@/lib/compatibility/compatReport'
import { prisma } from '@/lib/db/prisma'

function jsonReq(path: string, body: unknown) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: 'locale=ko', 'accept-language': 'ko' },
    body: JSON.stringify(body),
  })
}

const PILLARS = [
  { stem: '갑', branch: '자' },
  { stem: '을', branch: '축' },
  { stem: '병', branch: '인' },
  { stem: '정', branch: '묘' },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(prisma.pushSubscription.upsert).mockResolvedValue({
    id: 'sub-1',
    locale: 'en',
    createdAt: new Date('2026-12-01T00:00:00Z'),
  } as never)
})

describe('POST /api/compatibility/report — lang is coerced to en', () => {
  it.each([
    ['ko', { lang: 'ko' }],
    ['missing (old default ko)', {}],
    ['en', { lang: 'en' }],
  ])('lang %s → en', async (_label, extra) => {
    const res = await compatReportPOST(
      jsonReq('/api/compatibility/report', { pillarsA: PILLARS, pillarsB: PILLARS, ...extra })
    )
    expect(res.status).toBe(200)
    expect(buildCompatReport).toHaveBeenCalledTimes(1)
    expect(vi.mocked(buildCompatReport).mock.calls[0][0].lang).toBe('en')
  })
})

describe('POST /api/me/push-subscription — stored locale is en', () => {
  const BASE = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
  }

  it.each([
    ['ko', { locale: 'ko' }],
    ['missing (zod default ko)', {}],
  ])('locale %s → en in both create and update', async (_label, extra) => {
    const res = await pushSubscribePOST(jsonReq('/api/me/push-subscription', { ...BASE, ...extra }))
    expect(res.status).toBe(200)
    const arg = vi.mocked(prisma.pushSubscription.upsert).mock.calls[0][0] as any
    expect(arg.create.locale).toBe('en')
    expect(arg.update.locale).toBe('en')
  })
})
