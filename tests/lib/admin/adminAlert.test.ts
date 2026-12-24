/**
 * 관리자 폰 알림 규칙 — 종류별 하루 한 번(한국 날짜), 23:00~08:00 무음 뒤 낮에 배달,
 * 받을 기기가 없을 때, 실패했을 때. 그리고 실제로 나가는 글자에 회원 정보가 없는지.
 * Redis 는 메모리로, 푸시 발송은 가짜로 바꾼다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const cache = vi.hoisted(() => ({ store: new Map<string, unknown>(), up: true }))
const push = vi.hoisted(() => ({ targets: vi.fn(), send: vi.fn() }))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))

vi.mock('@/lib/logger', () => ({ logger: log }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (k: string) => (cache.up ? (cache.store.get(k) ?? null) : null)),
  cacheSet: vi.fn(async (k: string, v: unknown) => {
    if (cache.up) cache.store.set(k, v)
    return cache.up
  }),
  cacheSetNx: vi.fn(async (k: string, v: unknown) => {
    if (!cache.up) return null
    if (cache.store.has(k)) return false
    cache.store.set(k, v)
    return true
  }),
  cacheDel: vi.fn(async (k: string) => cache.up && cache.store.delete(k)),
}))
vi.mock('@/lib/push/adminTargets', () => ({ adminPushTargets: push.targets }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: push.send }))

import {
  ADMIN_ALERTS,
  ADMIN_ALERT_KINDS,
  adminAlertPayload,
  deliverHeldAdminAlerts,
  inQuietHours,
  lastAdminFinding,
  raiseAdminAlert,
} from '@/lib/admin/adminAlert'

/** 한국시간으로 적은 시각. */
const kst = (text: string) => new Date(`${text}+09:00`)
const PHONE = { id: 'sub-1', endpoint: 'https://push.example/1', p256dh: 'k', auth: 'a' }
const sentTo = (n: number) => ({ total: n, sent: n, pruned: 0, failed: 0 })

beforeEach(() => {
  vi.clearAllMocks()
  cache.store.clear()
  cache.up = true
  push.targets.mockResolvedValue([PHONE])
  push.send.mockResolvedValue(sentTo(1))
})

describe('once per kind per Korean day', () => {
  it('sends the first finding and stays quiet for the rest of the day', async () => {
    expect(await raiseAdminAlert('credit_use', kst('2026-12-23T09:00:00'))).toBe('sent')
    expect(await raiseAdminAlert('credit_use', kst('2026-12-23T22:59:00'))).toBe('already_sent')
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('counts each kind on its own', async () => {
    const now = kst('2026-12-23T09:00:00')
    for (const kind of ADMIN_ALERT_KINDS) expect(await raiseAdminAlert(kind, now)).toBe('sent')
    expect(push.send).toHaveBeenCalledTimes(ADMIN_ALERT_KINDS.length)
  })

  it('starts again on the next Korean day, not on the next UTC day', async () => {
    // 12월 23일 08:30 과 09:30(한국)은 UTC 로는 22일과 23일이지만 한국에선 같은 날이다.
    expect(await raiseAdminAlert('site_error', kst('2026-12-23T08:30:00'))).toBe('sent')
    expect(await raiseAdminAlert('site_error', kst('2026-12-23T09:30:00'))).toBe('already_sent')
    expect(await raiseAdminAlert('site_error', kst('2026-12-24T08:30:00'))).toBe('sent')
  })

  it('does not send when it cannot check whether today was already used', async () => {
    cache.up = false
    expect(await raiseAdminAlert('credit_use', kst('2026-12-23T09:00:00'))).toBe('lock_unavailable')
    expect(push.send).not.toHaveBeenCalled()
  })
})

describe('silent from 23:00 to 08:00 Korean time', () => {
  it.each([
    ['2026-12-23T22:59:59', false],
    ['2026-12-23T23:00:00', true],
    ['2026-12-24T00:00:00', true],
    ['2026-12-24T07:59:59', true],
    ['2026-12-24T08:00:00', false],
    ['2026-12-24T15:00:00', false],
  ])('%s → quiet %s', (time, quiet) => {
    expect(inQuietHours(kst(time))).toBe(quiet)
  })

  it('keeps a night finding and delivers it once in the morning', async () => {
    expect(await raiseAdminAlert('site_error', kst('2026-12-23T23:10:00'))).toBe('held')
    expect(await raiseAdminAlert('site_error', kst('2026-12-24T03:00:00'))).toBe('held')
    // 밤에 도는 작업은 배달하지 않는다.
    expect(await deliverHeldAdminAlerts(kst('2026-12-24T06:40:00'))).toEqual({})
    expect(push.send).not.toHaveBeenCalled()

    expect(await deliverHeldAdminAlerts(kst('2026-12-24T08:40:00'))).toEqual({ site_error: 'sent' })
    expect(await deliverHeldAdminAlerts(kst('2026-12-24T15:00:00'))).toEqual({})
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('does not ring again in the morning when the day was already used', async () => {
    await raiseAdminAlert('credit_use', kst('2026-12-24T00:30:00'))
    expect(await raiseAdminAlert('credit_use', kst('2026-12-24T08:10:00'))).toBe('sent')
    expect(await deliverHeldAdminAlerts(kst('2026-12-24T08:40:00'))).toEqual({})
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('an alert that reaches the phone late is dropped at 23:00', async () => {
    await raiseAdminAlert('credit_use', kst('2026-12-23T21:30:00'))
    expect(push.send.mock.calls[0][2]).toMatchObject({ ttlSeconds: 90 * 60 })
  })
})

describe('when it cannot be delivered', () => {
  const day = kst('2026-12-23T09:00:00')

  it('no device: the finding stays in the log and on the screen, and the day is not used up', async () => {
    push.targets.mockResolvedValue([])
    expect(await raiseAdminAlert('credit_use', day)).toBe('no_device')
    expect(push.send).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('no admin device'), {
      kind: 'credit_use',
    })
    expect(await lastAdminFinding('credit_use')).toBe(day.toISOString())
    expect(await deliverHeldAdminAlerts(kst('2026-12-23T15:00:00'))).toEqual({})

    push.targets.mockResolvedValue([PHONE])
    expect(await raiseAdminAlert('credit_use', kst('2026-12-23T15:00:00'))).toBe('sent')
  })

  it('push keys missing: says so in the log and does not use up the day', async () => {
    push.send.mockResolvedValueOnce({ ...sentTo(0), notConfigured: true })
    expect(await raiseAdminAlert('credit_use', day)).toBe('not_configured')
    expect(await raiseAdminAlert('credit_use', day)).toBe('sent')
  })

  it.each([
    [
      'the push service refuses',
      () => push.send.mockResolvedValueOnce({ ...sentTo(0), failed: 1 }),
    ],
    ['the device list cannot be read', () => push.targets.mockRejectedValueOnce(new Error('db'))],
  ])('%s: a later run tries again the same day', async (_name, fail) => {
    fail()
    expect(await raiseAdminAlert('site_error', day)).toBe('failed')
    expect(await deliverHeldAdminAlerts(kst('2026-12-23T15:00:00'))).toEqual({ site_error: 'sent' })
  })

  it('result unknown: never a second alert on the same day', async () => {
    push.send.mockRejectedValueOnce(new Error('table update failed after sending'))
    expect(await raiseAdminAlert('site_error', day)).toBe('failed')
    expect(await deliverHeldAdminAlerts(kst('2026-12-23T15:00:00'))).toEqual({})
    expect(await raiseAdminAlert('site_error', kst('2026-12-23T16:00:00'))).toBe('already_sent')
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('never logs as an error, so an alert cannot cause the next error report', async () => {
    push.targets.mockRejectedValueOnce(new Error('secret text of the database'))
    await raiseAdminAlert('site_error', day)
    expect(log.error).not.toHaveBeenCalled()
    for (const [, context] of log.warn.mock.calls) {
      expect(JSON.stringify(context)).not.toContain('secret text')
      expect(Object.values(context as object).some((v) => v instanceof Error)).toBe(false)
    }
  })
})

describe('what the phone shows', () => {
  it('is a plain Korean sentence and an admin address, nothing about a person or an amount', async () => {
    for (const kind of ADMIN_ALERT_KINDS) await raiseAdminAlert(kind, kst('2026-12-23T10:00:00'))
    expect(push.send.mock.calls).toHaveLength(ADMIN_ALERT_KINDS.length)
    push.send.mock.calls.forEach(([, build], i) => {
      const payload = build(PHONE)
      expect(payload).toEqual(adminAlertPayload(ADMIN_ALERT_KINDS[i]))
      expect(`${payload.title}${payload.body}`).not.toMatch(/[@\d$₩]/)
      expect(payload.body).toMatch(/요\.$/)
      expect(payload.url).toMatch(/^\/admin\/[a-z-]+(\?days=1)?$/)
    })
  })

  it('opens a screen that exists', async () => {
    const { existsSync } = await import('node:fs')
    for (const { url } of Object.values(ADMIN_ALERTS)) {
      expect(existsSync(`src/app${url.split('?')[0]}/page.tsx`)).toBe(true)
    }
    // 기준을 넘은 줄이 빨갛게 보이는 것은 24시간 보기뿐이다.
    expect(ADMIN_ALERTS.credit_use.url).toBe('/admin/anomalies?days=1')
    expect(ADMIN_ALERTS.free_credits.url).toBe('/admin/anomalies?days=1')
  })
})
