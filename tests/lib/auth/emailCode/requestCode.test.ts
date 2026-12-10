/**
 * 코드 요청 — 한도(IP·30초·이메일·받은편지함·사이트 전체 발송 상한, 전부 fail-closed),
 * 저장은 해시만, 발송 실패/한도 시에도 호출부가 같은 응답을 줄 수 있게 결과만 돌려준다.
 * 로그·한도 키에 원문 이메일 없음.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const limits = vi.hoisted(() => ({ blocked: new Set<string>(), keys: [] as string[] }))

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async (key: string, opts: { limit: number; windowSeconds: number }) => {
    limits.keys.push(key)
    const prefix = key.split(':').slice(0, 3).join(':')
    return { allowed: !limits.blocked.has(prefix), limit: opts.limit, remaining: 0 }
  }),
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/auth/emailCode/store', () => ({ issueLoginCode: vi.fn(async () => undefined) }))
vi.mock('@/lib/auth/emailCode/mailer', () => ({ sendLoginCodeEmail: vi.fn(async () => 'sent') }))

import { rateLimit } from '@/lib/rateLimit'
import { recordCounter } from '@/lib/metrics/index'
import { logger } from '@/lib/logger'
import { issueLoginCode } from '@/lib/auth/emailCode/store'
import { sendLoginCodeEmail } from '@/lib/auth/emailCode/mailer'
import { codeMatches, hashEmail } from '@/lib/auth/emailCode/crypto'
import { requestLoginCode, resetGlobalCapAlertForTests } from '@/lib/auth/emailCode/requestCode'

const SECRET = 'test-secret-at-least-32-characters-long!!'
const EMAIL = 'jane+promo@example.com'

function run() {
  return requestLoginCode({ email: EMAIL, ip: '203.0.113.7', locale: 'en', secret: SECRET })
}

describe('requestLoginCode', () => {
  beforeEach(() => {
    limits.blocked.clear()
    limits.keys = []
    vi.clearAllMocks()
    resetGlobalCapAlertForTests()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('issues a hashed code and emails the plain code', async () => {
    await expect(run()).resolves.toBe('sent')
    const issued = vi.mocked(issueLoginCode).mock.calls[0][0]
    expect(issued.emailHash).toBe(hashEmail(EMAIL, SECRET))
    const sent = vi.mocked(sendLoginCodeEmail).mock.calls[0][0]
    expect(sent.to).toBe(EMAIL)
    expect(sent.code).toMatch(/^\d{6}$/)
    expect(sent.locale).toBe('en')
    expect(codeMatches(EMAIL, sent.code, issued.codeHash, SECRET)).toBe(true)
  })

  it('applies IP 20/h, 30 s cooldown, email 5/h, mailbox and site-wide limits, all fail-closed', async () => {
    await run()
    const calls = vi
      .mocked(rateLimit)
      .mock.calls.map(([key, opts]) => [
        key.split(':').slice(0, 3).join(':'),
        opts?.limit,
        opts?.windowSeconds,
        opts?.failClosed,
      ])
    expect(calls).toEqual([
      ['email-code:req:ip', 20, 3600, true],
      ['email-code:req:cool', 1, 30, true],
      ['email-code:req:email', 5, 3600, true],
      ['email-code:req:mbox', 8, 3600, true],
      ['email-code:req:global-hour', 200, 3600, true],
      ['email-code:req:global-day', 1000, 86400, true],
    ])
  })

  it('reads the site-wide caps from env (bad values fall back to defaults)', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE_MAX_SENDS_PER_HOUR', '40')
    vi.stubEnv('AUTH_EMAIL_CODE_MAX_SENDS_PER_DAY', 'lots')
    await run()
    const limitsByKey = Object.fromEntries(
      vi.mocked(rateLimit).mock.calls.map(([key, opts]) => [key, opts?.limit])
    )
    expect(limitsByKey['email-code:req:global-hour']).toBe(40)
    expect(limitsByKey['email-code:req:global-day']).toBe(1000)
  })

  it.each([
    ['email-code:req:global-hour', 'limited_global_hour'],
    ['email-code:req:global-day', 'limited_global_day'],
  ])('site-wide cap %s: sends nothing and raises one alert per window', async (prefix, result) => {
    limits.blocked.add(prefix)
    await expect(run()).resolves.toBe(result)
    await expect(run()).resolves.toBe(result)
    expect(issueLoginCode).not.toHaveBeenCalled()
    expect(sendLoginCodeEmail).not.toHaveBeenCalled()
    expect(recordCounter).toHaveBeenCalledWith('auth.email_code.global_cap', 1, {
      window: result.replace('limited_', ''),
    })
    // 공격 중 오류 로그 폭주 방지 — 두 번 걸려도 경보 로그는 한 번.
    expect(vi.mocked(logger.error)).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain('jane')
  })

  it('never puts the raw email into limiter keys or logs', async () => {
    limits.blocked.add('email-code:req:email')
    await run()
    for (const key of limits.keys) expect(key).not.toContain('jane')
    expect(JSON.stringify(vi.mocked(logger.info).mock.calls)).not.toContain('jane')
  })

  it.each([
    ['email-code:req:ip', 'limited_ip'],
    ['email-code:req:cool', 'limited_cooldown'],
    ['email-code:req:email', 'limited_email'],
    ['email-code:req:mbox', 'limited_mailbox'],
  ])('when %s is hit: no code issued, no email, counter recorded', async (prefix, result) => {
    limits.blocked.add(prefix)
    await expect(run()).resolves.toBe(result)
    expect(issueLoginCode).not.toHaveBeenCalled()
    expect(sendLoginCodeEmail).not.toHaveBeenCalled()
    expect(recordCounter).toHaveBeenCalledWith('auth.email_code.request', 1, { result })
  })

  it('reports send_failed (caller still answers generically)', async () => {
    vi.mocked(sendLoginCodeEmail).mockResolvedValueOnce('failed')
    await expect(run()).resolves.toBe('send_failed')
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain('jane')
  })
})
