/**
 * POST /api/auth/email-code/request
 * - 기능 꺼짐 → 404 (요청 처리 안 함)
 * - 형식이 틀린 이메일만 422
 * - 계정 유무·이메일/받은편지함/전체 한도·발송 실패와 무관하게 항상 같은 성공 응답(열거 불가)
 * - IP 한도만 429(계정·이메일과 무관)
 * - 회원 테이블을 아예 조회하지 않는다
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const limits = vi.hoisted(() => ({ blocked: new Set<string>() }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async (key: string, opts: { limit: number }) => {
    const prefix = key.split(':').slice(0, 3).join(':')
    return {
      allowed: !limits.blocked.has(prefix),
      limit: opts.limit,
      remaining: 1,
      reset: 0,
      headers: new Headers(),
    }
  }),
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/auth/emailCode/store', () => ({ issueLoginCode: vi.fn(async () => undefined) }))
vi.mock('@/lib/auth/emailCode/mailer', () => ({ sendLoginCodeEmail: vi.fn(async () => 'sent') }))
// 회원 조회가 일어나면 바로 드러나게 — 요청 단계는 회원 테이블을 보지 않아야 한다.
vi.mock('@/lib/db/prisma', () => ({
  prisma: new Proxy(
    {},
    {
      get(_t, model) {
        return new Proxy(
          {},
          {
            get(_m, op) {
              return vi.fn(() => {
                throw new Error(`unexpected prisma.${String(model)}.${String(op)}`)
              })
            },
          }
        )
      },
    }
  ),
}))

import { issueLoginCode } from '@/lib/auth/emailCode/store'
import { sendLoginCodeEmail } from '@/lib/auth/emailCode/mailer'
import { POST } from '@/app/api/auth/email-code/request/route'

const URL_ = 'http://localhost:3000/api/auth/email-code/request'

function post(body: unknown) {
  return new NextRequest(URL_, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      'x-forwarded-for': '203.0.113.9',
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

async function call(body: unknown) {
  const res = await POST(post(body))
  return { status: res.status, body: await res.json() }
}

function flagOn() {
  vi.stubEnv('AUTH_EMAIL_CODE', 'on')
  vi.stubEnv('RESEND_API_KEY', 're_test_key')
  vi.stubEnv('AUTH_EMAIL_FROM', 'DestinyPal <login@example.com>')
  vi.stubEnv('NEXTAUTH_SECRET', 'test-secret-at-least-32-characters-long!!')
}

describe('POST /api/auth/email-code/request', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    limits.blocked.clear()
    flagOn()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is a 404 when the feature is off, and sends nothing', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE', undefined)
    const r = await call({ email: 'jane@example.com' })
    expect(r.status).toBe(404)
    expect(issueLoginCode).not.toHaveBeenCalled()
    expect(sendLoginCodeEmail).not.toHaveBeenCalled()
  })

  it('is a 404 when Resend is not configured even if the flag says on', async () => {
    vi.stubEnv('RESEND_API_KEY', undefined)
    expect((await call({ email: 'jane@example.com' })).status).toBe(404)
  })

  it('rejects a malformed email with 422 and sends nothing', async () => {
    for (const email of ['nope', 'a@b', 'x@example.com\r\nBcc: evil@example.com', '']) {
      const r = await call({ email })
      expect(r.status).toBe(422)
    }
    expect((await call('not json')).status).toBe(422)
    expect(sendLoginCodeEmail).not.toHaveBeenCalled()
  })

  it('sends a code to the normalized email and answers generically', async () => {
    const r = await call({ email: '  Jane@Example.COM ' })
    expect(r.status).toBe(200)
    expect(r.body).toEqual({
      success: true,
      data: { ok: true, cooldownSeconds: 30, expiresInMinutes: 10 },
    })
    expect(sendLoginCodeEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'jane@example.com', locale: 'en' })
    )
  })

  it('gives the identical answer for any address, when limited, and when sending fails', async () => {
    const baseline = await call({ email: 'someone@example.com' })

    const other = await call({ email: 'nobody-registered@example.org' })
    expect(other).toEqual(baseline)

    vi.mocked(sendLoginCodeEmail).mockResolvedValueOnce('failed')
    expect(await call({ email: 'someone@example.com' })).toEqual(baseline)

    for (const prefix of [
      'email-code:req:cool',
      'email-code:req:email',
      'email-code:req:mbox',
      'email-code:req:global-hour',
      'email-code:req:global-day',
    ]) {
      limits.blocked.clear()
      limits.blocked.add(prefix)
      vi.mocked(sendLoginCodeEmail).mockClear()
      expect(await call({ email: 'someone@example.com' })).toEqual(baseline)
      expect(sendLoginCodeEmail).not.toHaveBeenCalled()
    }
  })

  it('tells the client when its network (IP) limit is hit instead of pretending a code was sent', async () => {
    // IP 한도는 계정·이메일과 무관 — 알려도 열거 통로가 아니고, 숨기면 공유 IP 사용자가
    // 오지 않을 코드를 기다린다.
    limits.blocked.add('email-code:req:ip')
    const r = await call({ email: 'someone@example.com' })
    expect(r.status).toBe(429)
    expect(r.body.error).toMatchObject({ code: 'RATE_LIMITED', message: 'rate_limited' })
    expect(sendLoginCodeEmail).not.toHaveBeenCalled()
  })
})
