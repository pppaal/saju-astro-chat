/**
 * /api/webhook/sentry — Sentry 내부 인티그레이션 웹훅 → GitHub 이슈.
 *
 * D29 손검사: 이 라우트는 public mutation 으로 잡히지만 인증은 raw body 의 HMAC-SHA256
 * (sentry-hook-signature, SENTRY_CLIENT_SECRET) 이다. 여기서 확인하는 것:
 * - 서명은 *받은 그대로의 바이트*로 검증한다 — 같은 JSON 을 다시 직렬화한 본문에 대한
 *   서명은 거부(401). 파싱 후 재직렬화로 검증하면 이 테스트가 깨진다.
 * - 서명 불일치/누락 → 401, GitHub 호출 없음.
 * - 미설정이면 본문을 읽지도 않고 200 skipped (Sentry 재시도 폭주 방지).
 * - 같은 Sentry 이슈는 한 번만(dedupe), GitHub 실패는 502 로 재시도 유도.
 */

import { createHmac } from 'crypto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '198.51.100.4') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const cache = new Map<string, unknown>()
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (k: string) => cache.get(k) ?? null),
  cacheSet: vi.fn(async (k: string, v: unknown) => {
    cache.set(k, v)
    return true
  }),
}))

const createGithubIssue = vi.fn()
const isGithubAutofixConfigured = vi.fn(() => true)
vi.mock('@/lib/ops/githubIssue', () => ({
  createGithubIssue: (...a: unknown[]) => createGithubIssue(...a),
  isGithubAutofixConfigured: () => isGithubAutofixConfigured(),
}))

import { POST } from '@/app/api/webhook/sentry/route'

const SECRET = 'sentry-client-secret-for-tests'

const payload = {
  action: 'triggered',
  data: {
    issue: {
      id: '4242',
      shortId: 'DESTINYPAL-1A',
      title: 'TypeError: x is undefined',
      culprit: 'src/lib/foo.ts',
      level: 'error',
      permalink: 'https://sentry.io/issues/4242/',
    },
  },
}

const sign = (raw: string, secret = SECRET) =>
  createHmac('sha256', secret).update(raw, 'utf8').digest('hex')

function hook(raw: string, signature: string | null): NextRequest {
  const r = new NextRequest('http://localhost:3000/api/webhook/sentry', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw,
  })
  if (signature !== null) r.headers.set('sentry-hook-signature', signature)
  return r
}

describe('POST /api/webhook/sentry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cache.clear()
    process.env.SENTRY_CLIENT_SECRET = SECRET
    isGithubAutofixConfigured.mockReturnValue(true)
    createGithubIssue.mockResolvedValue({
      number: 17,
      htmlUrl: 'https://github.com/o/r/issues/17',
    })
  })
  afterEach(() => {
    delete process.env.SENTRY_CLIENT_SECRET
  })

  it('valid HMAC over the raw body → files one GitHub issue', async () => {
    // 공백 · 키 순서까지 Sentry 가 보낸 그대로 — 서명은 이 바이트에 대한 것.
    const raw = JSON.stringify(payload, null, 2)
    const res = await POST(hook(raw, sign(raw)))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, issue: 'https://github.com/o/r/issues/17' })
    expect(createGithubIssue).toHaveBeenCalledTimes(1)
    expect(createGithubIssue.mock.calls[0][0].title).toBe('[Sentry] TypeError: x is undefined')
  })

  it('signature of a re-serialised body (same JSON, different bytes) → 401', async () => {
    const raw = JSON.stringify(payload, null, 2)
    const reserialised = JSON.stringify(JSON.parse(raw))
    expect(reserialised).not.toBe(raw)
    const res = await POST(hook(raw, sign(reserialised)))
    expect(res.status).toBe(401)
    expect(createGithubIssue).not.toHaveBeenCalled()
  })

  it('wrong secret or missing header → 401, nothing filed', async () => {
    const raw = JSON.stringify(payload)
    expect((await POST(hook(raw, sign(raw, 'other-secret')))).status).toBe(401)
    expect((await POST(hook(raw, null))).status).toBe(401)
    expect(createGithubIssue).not.toHaveBeenCalled()
  })

  it('not configured → 200 skipped before reading or verifying anything', async () => {
    delete process.env.SENTRY_CLIENT_SECRET
    const res = await POST(hook('{"anything":true}', null))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, skipped: 'not_configured' })
    expect(createGithubIssue).not.toHaveBeenCalled()
  })

  it('the same Sentry issue is filed once (dedupe)', async () => {
    const raw = JSON.stringify(payload)
    await POST(hook(raw, sign(raw)))
    const again = await POST(hook(raw, sign(raw)))
    expect(await again.json()).toEqual({ ok: true, skipped: 'duplicate' })
    expect(createGithubIssue).toHaveBeenCalledTimes(1)
  })

  it('signed hook without an issue (install/verify ping) → 200 no_issue', async () => {
    const raw = JSON.stringify({ action: 'created', data: {} })
    const res = await POST(hook(raw, sign(raw)))
    expect(await res.json()).toEqual({ ok: true, skipped: 'no_issue' })
  })

  it('GitHub failure → 502 and no dedupe mark, so a retry files it', async () => {
    const raw = JSON.stringify(payload)
    createGithubIssue.mockRejectedValueOnce(new Error('github down'))
    expect((await POST(hook(raw, sign(raw)))).status).toBe(502)
    const retry = await POST(hook(raw, sign(raw)))
    expect(retry.status).toBe(200)
    expect(createGithubIssue).toHaveBeenCalledTimes(2)
  })
})
