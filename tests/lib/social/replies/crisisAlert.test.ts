/**
 * crisisAlert — 위기 댓글 관리자 푸시.
 * 핀: 기본 on · 킬 스위치 · 댓글당 1번(SET NX) · 락 확인 불가면 안 보냄 · 하루 20건 상한 ·
 * 대상 = 관리자(역할 + ADMIN_EMAILS) 구독 · 본문에 댓글 원문 없음 · VAPID 없음/실패/예외에도
 * throw 하지 않음 · 밤 시간 제한 없음(시각 무관).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  state: { redisDown: false },
  findMany: vi.fn(),
  send: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(async (k: string, v: string) => {
    if (h.state.redisDown) return null
    if (h.store.has(k)) return false
    h.store.set(k, v)
    return true
  }),
  cacheIncr: vi.fn(async (k: string) => {
    if (h.state.redisDown) return null
    const n = Number(h.store.get(k) ?? 0) + 1
    h.store.set(k, n)
    return n
  }),
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: { pushSubscription: { findMany: h.findMany } } }))
vi.mock('@/lib/auth/admin', () => ({
  getAdminEmails: () => new Set(['owner@example.com']),
}))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: h.send }))
vi.mock('@/lib/logger', () => ({ logger: h.logger }))

import {
  CRISIS_ALERT_DAILY_CAP,
  crisisAlertEnabled,
  crisisAlertPayload,
  sendCrisisAlert,
} from '@/lib/social/replies/crisisAlert'

const SUB = { id: 's1', endpoint: 'https://push/1', p256dh: 'p', auth: 'a', failCount: 0 }
const originalEnv = process.env

beforeEach(() => {
  h.store.clear()
  h.state.redisDown = false
  h.findMany.mockReset().mockResolvedValue([SUB])
  h.send.mockReset().mockResolvedValue({ total: 1, sent: 1, pruned: 0, failed: 0 })
  for (const fn of Object.values(h.logger)) fn.mockReset()
  process.env = { ...originalEnv }
  delete process.env.SOCIAL_CRISIS_ALERT
})
afterEach(() => {
  process.env = originalEnv
})

const alert = (commentId = 'c1', platform: 'threads' | 'instagram' = 'threads') =>
  sendCrisisAlert({ platform, commentId, dayKey: '2026-12-09' })

describe('crisisAlertEnabled', () => {
  it('is on by default and off only for off|false|0', () => {
    expect(crisisAlertEnabled()).toBe(true)
    for (const v of ['off', 'FALSE', '0', ' off ']) {
      process.env.SOCIAL_CRISIS_ALERT = v
      expect(crisisAlertEnabled()).toBe(false)
    }
    process.env.SOCIAL_CRISIS_ALERT = 'on'
    expect(crisisAlertEnabled()).toBe(true)
  })
})

describe('sendCrisisAlert', () => {
  it('sends one push to admin subscriptions with no comment text', async () => {
    expect(await alert('c1', 'instagram')).toBe('sent')
    expect(h.send).toHaveBeenCalledTimes(1)
    const [targets, build, opts] = h.send.mock.calls[0]
    expect(targets).toEqual([SUB])
    const payload = build(SUB)
    expect(payload).toEqual({
      title: 'DestinyPal admin',
      body: 'Crisis comment on instagram — open admin',
      url: '/admin/social',
      tag: 'social-crisis-instagram-c1',
    })
    expect(opts).toMatchObject({ label: 'social-crisis' })
    // 관리자 = 역할 admin/superadmin 또는 ADMIN_EMAILS(대소문자 무시), 살아 있는 구독만.
    const where = h.findMany.mock.calls[0][0].where
    expect(where.failCount).toEqual({ lt: 5 })
    expect(where.user.OR).toEqual([
      { role: { in: ['admin', 'superadmin'] } },
      { email: { equals: 'owner@example.com', mode: 'insensitive' } },
    ])
  })

  it('payload never carries anything but the platform and ids', () => {
    const p = crisisAlertPayload('threads', 'abc')
    expect(p.body).toBe('Crisis comment on threads — open admin')
    expect(JSON.stringify(p)).not.toMatch(/die|suicid|harm/i)
  })

  it('one alert per comment (Redis lock), another comment still alerts', async () => {
    expect(await alert('c1')).toBe('sent')
    expect(await alert('c1')).toBe('duplicate')
    expect(await alert('c2')).toBe('sent')
    expect(h.send).toHaveBeenCalledTimes(2)
    expect(h.store.has('social:reply:crisis-alert:threads:c1')).toBe(true)
  })

  it('kill switch off ⇒ no lock, no push', async () => {
    process.env.SOCIAL_CRISIS_ALERT = 'off'
    expect(await alert()).toBe('disabled')
    expect(h.send).not.toHaveBeenCalled()
    expect(h.store.size).toBe(0)
  })

  it('lock unconfirmed (Redis down) ⇒ no push', async () => {
    h.state.redisDown = true
    expect(await alert()).toBe('lock_unavailable')
    expect(h.send).not.toHaveBeenCalled()
  })

  it(`daily cap of ${CRISIS_ALERT_DAILY_CAP} pushes per ET day`, async () => {
    for (let i = 0; i < CRISIS_ALERT_DAILY_CAP; i++) expect(await alert(`c${i}`)).toBe('sent')
    expect(await alert('one-more')).toBe('cap')
    expect(h.send).toHaveBeenCalledTimes(CRISIS_ALERT_DAILY_CAP)
  })

  it('no admin subscription ⇒ warn, no push', async () => {
    h.findMany.mockResolvedValue([])
    expect(await alert()).toBe('no_subscription')
    expect(h.send).not.toHaveBeenCalled()
    expect(h.logger.warn).toHaveBeenCalled()
  })

  it('VAPID not configured / push failure / DB error never throw', async () => {
    h.send.mockResolvedValueOnce({ total: 1, sent: 0, pruned: 0, failed: 0, notConfigured: true })
    expect(await alert('a')).toBe('not_configured')
    h.send.mockResolvedValueOnce({ total: 1, sent: 0, pruned: 0, failed: 1 })
    expect(await alert('b')).toBe('failed')
    h.findMany.mockRejectedValueOnce(new Error('db down'))
    expect(await alert('c')).toBe('failed')
    expect(h.logger.error).toHaveBeenCalled()
  })

  it('no quiet hours: sends at 3am ET the same way', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-09T08:00:00Z')) // 3am ET
    try {
      expect(await alert('night')).toBe('sent')
    } finally {
      vi.useRealTimers()
    }
  })
})
