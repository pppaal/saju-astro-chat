/**
 * /api/webhook/sentry — 새 사이트 오류를 관리자 폰에만 알린다. 서명 검증, 같은 오류 한 번,
 * 하루 한 번, 밤에는 미룸. 오류 원문·링크·이메일은 알림에도 로그에도 나가지 않고,
 * 바깥(예전엔 공개 GitHub 이슈)으로 요청을 보내지 않는다.
 */
import { createHmac } from 'node:crypto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const cache = vi.hoisted(() => new Map<string, unknown>())
const push = vi.hoisted(() => ({ send: vi.fn(), targets: vi.fn() }))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => null) }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (k: string) => cache.get(k) ?? null),
  cacheSet: vi.fn(async (k: string, v: unknown) => Boolean(cache.set(k, v))),
  cacheSetNx: vi.fn(async (k: string, v: unknown) => !cache.has(k) && Boolean(cache.set(k, v))),
  cacheDel: vi.fn(async (k: string) => cache.delete(k)),
}))
vi.mock('@/lib/push/adminTargets', () => ({ adminPushTargets: push.targets }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: push.send }))

import { POST } from '@/app/api/webhook/sentry/route'
import { ADMIN_ALERTS } from '@/lib/admin/adminAlert'

const SECRET = 'webhook-secret-for-test'
const RAW_ERROR = 'Invalid birth date 1990-05-12 for mina.kim@example.test'

const newIssue = (id: string, extra: object = {}, action = 'created') => ({
  action,
  data: {
    issue: {
      id,
      shortId: `SITE-${id}`,
      title: RAW_ERROR,
      culprit: 'GET /api/calendar/month?birthDate=1990-05-12',
      level: 'error',
      permalink: `https://errors.example/${id}`,
      ...extra,
    },
  },
})

const send = (payload: unknown, signature?: string) => {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload)
  return POST(
    new NextRequest('http://localhost/api/webhook/sentry', {
      method: 'POST',
      body,
      headers: {
        'content-type': 'application/json',
        'sentry-hook-signature':
          signature ?? createHmac('sha256', SECRET).update(body, 'utf8').digest('hex'),
      },
    }),
    { params: Promise.resolve({}) } as never
  )
}

describe('/api/webhook/sentry', () => {
  const fetchSpy = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    cache.clear()
    vi.stubEnv('SENTRY_CLIENT_SECRET', SECRET)
    vi.stubGlobal('fetch', fetchSpy)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-23T14:00:00+09:00'))
    push.targets.mockResolvedValue([{ id: 'sub-1' }])
    push.send.mockResolvedValue({ total: 1, sent: 1, pruned: 0, failed: 0 })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('tells the admin phone about a new error in one plain sentence', async () => {
    const res = await send(newIssue('1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, alert: 'sent' })
    const payload = push.send.mock.calls[0][1]({ id: 'sub-1' })
    expect(payload).toMatchObject(ADMIN_ALERTS.site_error)
  })

  it('passes no error text, link or e-mail on, and calls nothing outside', async () => {
    await send(newIssue('1'))
    const out = JSON.stringify([
      push.send.mock.calls[0][1]({ id: 'sub-1' }),
      ...log.warn.mock.calls,
      ...log.info.mock.calls,
      ...cache.entries(),
    ])
    for (const part of ['mina.kim', '1990-05-12', 'Invalid birth', 'errors.example', 'calendar']) {
      expect(out).not.toContain(part)
    }
    expect(log.error).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('counts the same error once and rings once a day', async () => {
    await send(newIssue('1'))
    expect(await (await send(newIssue('1'))).json()).toEqual({ ok: true, skipped: 'duplicate' })
    expect(await (await send(newIssue('2'))).json()).toEqual({ ok: true, alert: 'already_sent' })
    expect(push.send).toHaveBeenCalledTimes(1)
  })

  it('reads the alert form of the webhook too', async () => {
    const body = { action: 'triggered', data: { event: { issue_id: '7', level: 'fatal' } } }
    expect(await (await send(body)).json()).toEqual({ ok: true, alert: 'sent' })
  })

  it('stays silent at night', async () => {
    vi.setSystemTime(new Date('2026-12-24T02:00:00+09:00'))
    expect(await (await send(newIssue('1'))).json()).toEqual({ ok: true, alert: 'held' })
    expect(push.send).not.toHaveBeenCalled()
  })

  it('answers 200 when the alert fails, so the service does not repeat the call', async () => {
    push.targets.mockRejectedValue(new Error('database away'))
    const res = await send(newIssue('1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, alert: 'failed' })
  })

  it.each([
    ['a solved error', newIssue('1', {}, 'resolved')],
    ['an assigned error', newIssue('1', {}, 'assigned')],
    ['an archived error', newIssue('1', {}, 'archived')],
    ['a warning', newIssue('1', { level: 'warning' })],
    ['a note', newIssue('1', { level: 'info' })],
  ])('does not ring for %s', async (_name, payload) => {
    expect(await (await send(payload)).json()).toEqual({ ok: true, skipped: 'not_new_error' })
    expect(push.send).not.toHaveBeenCalled()
  })

  it('answers a test call without an error in it', async () => {
    const body = { action: 'created', data: { installation: {} } }
    expect(await (await send(body)).json()).toEqual({ ok: true, skipped: 'no_issue' })
  })

  it('refuses a wrong signature and broken text', async () => {
    expect((await send(newIssue('1'), 'wrong')).status).toBe(401)
    expect((await send('{not json')).status).toBe(400)
    expect(push.send).not.toHaveBeenCalled()
  })

  it('is off without the webhook secret', async () => {
    vi.stubEnv('SENTRY_CLIENT_SECRET', '')
    const res = await send(newIssue('1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, skipped: 'not_configured' })
    expect(push.send).not.toHaveBeenCalled()
  })
})
