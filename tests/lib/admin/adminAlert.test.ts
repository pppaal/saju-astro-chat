/**
 * 관리자 폰 알림 규칙 — 낮에 알리는 일은 종류별 하루 한 번(한국 날짜), 23:00~08:00 무음 뒤 낮에
 * 배달, 받을 기기가 없을 때, 실패했을 때. 돈 알림은 즉시, 같은 일은 한 번, 기억을 못 읽으면 울린다.
 * 그리고 실제로 나가는 글자에 회원 정보가 없는지.
 * Redis 와 감사로그는 메모리로, 푸시 발송은 가짜로 바꾼다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const cache = vi.hoisted(() => ({ store: new Map<string, unknown>(), up: true }))
const push = vi.hoisted(() => ({ targets: vi.fn(), send: vi.fn() }))
const audit = vi.hoisted(() => ({
  rows: [] as {
    action: string
    targetId: string
    metadata: { cases: string[] }
    success: boolean
    errorMessage: string | null
    adminEmail: string
    createdAt: Date
  }[],
  /** 지금 몇 시인지 — 진짜 표는 쓴 시각을 스스로 적는다. */
  now: new Date(0),
  findMany: vi.fn(),
  create: vi.fn(),
}))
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
vi.mock('@/lib/db/prisma', () => ({
  prisma: { adminAuditLog: { findMany: audit.findMany, create: audit.create } },
}))
vi.mock('@/lib/push/adminTargets', () => ({ adminPushTargets: push.targets }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: push.send }))

import {
  adminAlertPayload,
  deliverHeldAdminAlerts,
  inQuietHours,
  raiseAdminAlert,
  ringMoneyAlerts,
} from '@/lib/admin/adminAlert'
import { ADMIN_ALERTS, DAY_ALERT_KINDS } from '@/lib/admin/alertTexts'
import { MONEY_KIND_LIST, type MoneyFinding } from '@/lib/money/kinds'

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
  audit.rows = []
  audit.findMany.mockImplementation(async () => [...audit.rows].reverse())
  audit.create.mockImplementation(async ({ data }: { data: (typeof audit.rows)[number] }) => {
    audit.rows.push({ ...data, createdAt: audit.now })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('once per kind per Korean day', () => {
  it('sends the first finding and stays quiet for the rest of the day', async () => {
    expect(await raiseAdminAlert('credit_use', kst('2026-12-23T09:00:00'))).toBe('sent')
    expect(await raiseAdminAlert('credit_use', kst('2026-12-23T22:59:00'))).toBe('already_sent')
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('counts each kind on its own', async () => {
    const now = kst('2026-12-23T09:00:00')
    for (const kind of DAY_ALERT_KINDS) expect(await raiseAdminAlert(kind, now)).toBe('sent')
    expect(push.send).toHaveBeenCalledTimes(DAY_ALERT_KINDS.length)
  })

  it('starts again on the next Korean day, not on the next UTC day', async () => {
    // 12월 23일 08:30 과 09:30(한국)은 UTC 로는 22일과 23일이지만 한국에선 같은 날이다.
    expect(await raiseAdminAlert('free_credits', kst('2026-12-23T08:30:00'))).toBe('sent')
    expect(await raiseAdminAlert('free_credits', kst('2026-12-23T09:30:00'))).toBe('already_sent')
    expect(await raiseAdminAlert('free_credits', kst('2026-12-24T08:30:00'))).toBe('sent')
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
    expect(await raiseAdminAlert('free_credits', kst('2026-12-23T23:10:00'))).toBe('held')
    expect(await raiseAdminAlert('free_credits', kst('2026-12-24T03:00:00'))).toBe('held')
    // 밤에 도는 작업은 배달하지 않는다.
    expect(await deliverHeldAdminAlerts(kst('2026-12-24T06:40:00'))).toEqual({})
    expect(push.send).not.toHaveBeenCalled()

    expect(await deliverHeldAdminAlerts(kst('2026-12-24T08:40:00'))).toEqual({
      free_credits: 'sent',
    })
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

  it('no device: the finding stands in the log page of the admin, and the day is not used up', async () => {
    push.targets.mockResolvedValue([])
    expect(await raiseAdminAlert('credit_use', day)).toBe('no_device')
    expect(push.send).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('no admin device'), {
      kind: 'credit_use',
    })
    expect(audit.rows).toMatchObject([
      { action: 'admin_alert', targetId: 'credit_use', success: false },
    ])
    expect(audit.rows[0].errorMessage).toMatch(/기기가 없어요/)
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
    expect(await raiseAdminAlert('free_credits', day)).toBe('failed')
    expect(await deliverHeldAdminAlerts(kst('2026-12-23T15:00:00'))).toEqual({
      free_credits: 'sent',
    })
  })

  it('result unknown: never a second alert on the same day', async () => {
    push.send.mockRejectedValueOnce(new Error('table update failed after sending'))
    expect(await raiseAdminAlert('free_credits', day)).toBe('failed')
    expect(await deliverHeldAdminAlerts(kst('2026-12-23T15:00:00'))).toEqual({})
    expect(await raiseAdminAlert('free_credits', kst('2026-12-23T16:00:00'))).toBe('already_sent')
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('never logs as an error, so an alert cannot cause the next error report', async () => {
    push.targets.mockRejectedValueOnce(new Error('secret text of the database'))
    await raiseAdminAlert('free_credits', day)
    expect(log.error).not.toHaveBeenCalled()
    for (const [, context] of log.warn.mock.calls) {
      expect(JSON.stringify(context)).not.toContain('secret text')
      expect(Object.values(context as object).some((v) => v instanceof Error)).toBe(false)
    }
  })
})

describe('what the phone shows', () => {
  it('is a plain Korean sentence and an admin address, nothing about a person or an amount', async () => {
    for (const kind of DAY_ALERT_KINDS) await raiseAdminAlert(kind, kst('2026-12-23T10:00:00'))
    expect(push.send.mock.calls).toHaveLength(DAY_ALERT_KINDS.length)
    push.send.mock.calls.forEach(([, build], i) => {
      const payload = build(PHONE)
      expect(payload).toEqual(adminAlertPayload(DAY_ALERT_KINDS[i]))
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

describe('money alerts', () => {
  const day = kst('2026-12-23T15:00:00')
  const night = kst('2026-12-24T03:00:00')
  const ring = (findings: MoneyFinding[], now = day) => {
    audit.now = now
    // 두 점검 사이에는 몇 시간이 있다 — 그 사이 짧은 잠금은 풀려 있다.
    cache.store.clear()
    return ringMoneyAlerts(findings, now)
  }
  const missing: MoneyFinding = { kind: 'paid_no_credit', cases: ['pi_1'] }

  it('rings at once, also at night', async () => {
    expect(await ring([missing], night)).toEqual({ paid_no_credit: 'sent' })
    expect(push.send.mock.calls[0][1](PHONE)).toEqual(adminAlertPayload('paid_no_credit', 'pi_1'))
  })

  it('rings with the store away, and with the log unreadable as well', async () => {
    cache.up = false
    expect(await ring([missing])).toEqual({ paid_no_credit: 'sent' })
    audit.findMany.mockRejectedValue(new Error('db'))
    audit.create.mockRejectedValue(new Error('db'))
    expect(await ring([missing])).toEqual({ paid_no_credit: 'sent' })
    expect(push.send).toHaveBeenCalledTimes(2)
  })

  it('stays silent the second time, because the log page says it was told', async () => {
    cache.up = false
    await ring([missing])
    expect(await ring([missing], kst('2026-12-24T07:30:00'))).toEqual({
      paid_no_credit: 'already_sent',
    })
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('tells each case once: a new one rings, the old one with it does not', async () => {
    await ring([missing])
    await ring([{ kind: 'paid_no_credit', cases: ['pi_1', 'pi_2'] }], kst('2026-12-24T15:00:00'))
    expect(push.send).toHaveBeenCalledTimes(2)
    expect(audit.rows[1].metadata.cases).toEqual(['pi_2'])
  })

  it('rings once per kind, whatever the number of cases: fifteen findings, one look', async () => {
    const findings = MONEY_KIND_LIST.map((kind) => ({ kind, cases: ['a', 'b', 'c'] }))
    const outcomes = await ring(findings)
    expect(push.send).toHaveBeenCalledTimes(MONEY_KIND_LIST.length)
    expect(new Set(Object.values(outcomes))).toEqual(new Set(['sent']))
    for (let i = 0; i < 14; i++) await ring(findings)
    expect(push.send).toHaveBeenCalledTimes(MONEY_KIND_LIST.length)
  })

  it('two looks at the same moment ring once', async () => {
    audit.now = day
    await Promise.all([ringMoneyAlerts([missing], day), ringMoneyAlerts([missing], day)])
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('reminds after a week of a payment page that is still broken, and never again of a sale', async () => {
    const both: MoneyFinding[] = [
      { kind: 'cannot_pay', cases: ['mini:inactive'] },
      { kind: 'first_sale', cases: ['first'] },
    ]
    await ring(both, kst('2026-12-01T15:00:00'))
    expect(await ring(both, kst('2026-12-07T15:00:00'))).toEqual({
      cannot_pay: 'already_sent',
      first_sale: 'already_sent',
    })
    expect(await ring(both, kst('2026-12-08T16:00:00'))).toEqual({
      cannot_pay: 'sent',
      first_sale: 'already_sent',
    })
  })

  it('no device: stands in the log once a day and rings as soon as there is one', async () => {
    push.targets.mockResolvedValue([])
    expect(await ring([missing])).toEqual({ paid_no_credit: 'no_device' })
    await ring([missing], kst('2026-12-24T07:30:00'))
    expect(audit.rows).toHaveLength(1)
    expect(audit.rows[0]).toMatchObject({ success: false, targetId: 'paid_no_credit' })

    push.targets.mockResolvedValue([PHONE])
    expect(await ring([missing], kst('2026-12-24T15:00:00'))).toEqual({ paid_no_credit: 'sent' })
    expect(audit.rows[1]).toMatchObject({ success: true, errorMessage: null })
  })

  it.each([
    ['refused', () => push.send.mockResolvedValueOnce({ ...sentTo(0), failed: 1 }), 'failed'],
    ['unknown', () => push.send.mockRejectedValueOnce(new Error('late')), 'failed'],
    ['devices unreadable', () => push.targets.mockRejectedValueOnce(new Error('db')), 'failed'],
    [
      'no keys',
      () => push.send.mockResolvedValueOnce({ ...sentTo(0), notConfigured: true }),
      'not_configured',
    ],
  ])('%s: the next look tries again', async (_name, fail, outcome) => {
    fail()
    expect(await ring([missing])).toEqual({ paid_no_credit: outcome })
    expect(await ring([missing], kst('2026-12-24T07:30:00'))).toEqual({ paid_no_credit: 'sent' })
  })

  it('a phone service that hangs is given up', async () => {
    vi.useFakeTimers()
    push.send.mockReturnValue(new Promise(() => {}))
    const ringing = ring([missing])
    await vi.advanceTimersByTimeAsync(6_000)
    expect(await ringing).toEqual({ paid_no_credit: 'failed' })
  })

  it('MONEY_ALERTS=off silences money, not the rest', async () => {
    vi.stubEnv('MONEY_ALERTS', ' Off ')
    expect(await ring([missing])).toEqual({})
    expect(push.send).not.toHaveBeenCalled()
    expect(audit.rows).toEqual([])
    expect(await raiseAdminAlert('credit_use', day)).toBe('sent')
  })

  it('shows and keeps nothing about a person or an amount', async () => {
    await ring(MONEY_KIND_LIST.map((kind) => ({ kind, cases: ['pi_3Nx'] })))
    for (const [, build] of push.send.mock.calls) {
      const { title, body, url } = build(PHONE)
      expect(`${title}${body}`).not.toMatch(/[@\d$₩]/)
      expect(url).toMatch(/^\/admin(\/[a-z-]+)?(\?q=pi_3Nx)?$/)
    }
    for (const row of audit.rows) {
      expect(row.adminEmail).toBe('DestinyPal')
      expect(Object.keys(row.metadata)).toEqual(['cases'])
    }
    expect(log.error).not.toHaveBeenCalled()
  })
})
