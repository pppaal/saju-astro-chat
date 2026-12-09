// @vitest-environment node
/**
 * 로그인했지만 본명이 없는 사용자 — 안내 카드가 사용자 로케일로 렌더되도록 loader 가
 * lang 을 실어 준다(캘린더 감사 ui-run-02: EN 사용자에게 전부 한국어 카드).
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true })),
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: vi.fn(async () => ({ user: { id: 'synthetic-user' } })),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: { user: { findUnique: vi.fn(async () => ({ profile: null })) } },
}))

import { loadTierData, loadLifetimeData } from '@/app/calendar/loadTierData'

describe('loadTierData — no-birth carries the viewer locale', () => {
  it('calendar loader', async () => {
    await expect(loadTierData(null, new Date('2026-12-09T12:00:00Z'))).resolves.toEqual({
      kind: 'no-birth',
      lang: 'en',
    })
  })
  it('lifetime loader', async () => {
    await expect(loadLifetimeData(null, new Date('2026-12-09T12:00:00Z'))).resolves.toEqual({
      kind: 'no-birth',
      lang: 'en',
    })
  })
})
