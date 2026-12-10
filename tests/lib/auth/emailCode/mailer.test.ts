/**
 * 이메일 코드 메일 — 문구(ko/en), 헤더 주입 방지, Resend 호출, 타임아웃/실패 처리.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const resendMock = vi.hoisted(() => ({ send: vi.fn() }))

vi.mock('resend', () => ({
  Resend: vi.fn(function Resend() {
    return { emails: { send: resendMock.send } }
  }),
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { Resend } from 'resend'
import { logger } from '@/lib/logger'
import { buildLoginCodeEmail, sendLoginCodeEmail } from '@/lib/auth/emailCode/mailer'

const ENV_KEYS = ['RESEND_API_KEY', 'AUTH_EMAIL_FROM'] as const
const saved: Record<string, string | undefined> = {}

describe('buildLoginCodeEmail', () => {
  it('EN: code in subject and body, 10-minute expiry, ignore line, no links or images', () => {
    const m = buildLoginCodeEmail('042817', 'en')
    expect(m.subject).toBe('042817 is your DestinyPal sign-in code')
    expect(m.text).toContain('042817')
    expect(m.text).toContain('expires in 10 minutes')
    expect(m.text).toContain("If you didn't ask for this code, you can ignore this email.")
    expect(m.html).toContain('042817')
    expect(m.html).toContain('font-size:36px')
    for (const body of [m.text, m.html]) {
      expect(body).not.toMatch(/https?:\/\//)
      expect(body).not.toMatch(/<img|<a\s/i)
    }
  })

  it('KO copy pair', () => {
    const m = buildLoginCodeEmail('042817', 'ko')
    expect(m.subject).toBe('DestinyPal 로그인 코드: 042817')
    expect(m.text).toContain('10분 뒤에 만료')
    expect(m.text).toContain('무시하셔도 됩니다')
    expect(m.html).toContain('lang="ko"')
  })
})

describe('sendLoginCodeEmail', () => {
  beforeEach(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k]
    process.env.RESEND_API_KEY = 're_test_key'
    process.env.AUTH_EMAIL_FROM = 'DestinyPal <login@mail.example.com>'
    resendMock.send.mockReset()
    vi.mocked(Resend).mockClear()
    vi.mocked(logger.warn).mockClear()
  })
  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
    vi.useRealTimers()
  })

  it('sends one message to one recipient from AUTH_EMAIL_FROM', async () => {
    resendMock.send.mockResolvedValue({ data: { id: 'msg_1' }, error: null })
    await expect(
      sendLoginCodeEmail({ to: 'jane@example.com', code: '123456', locale: 'en' })
    ).resolves.toBe('sent')
    expect(Resend).toHaveBeenCalledWith('re_test_key')
    const payload = resendMock.send.mock.calls[0][0]
    expect(payload.from).toBe('DestinyPal <login@mail.example.com>')
    expect(payload.to).toEqual(['jane@example.com'])
    expect(payload.subject).toBe('123456 is your DestinyPal sign-in code')
    expect(payload.text).toContain('123456')
    expect(payload.html).toContain('123456')
  })

  it.each([
    'jane@example.com\r\nBcc: victim@example.com',
    'jane@example.com, other@example.com',
    'Jane@Example.com',
    'not-an-email',
  ])('refuses an unsafe or non-normalized recipient %j (no API call)', async (to) => {
    await expect(sendLoginCodeEmail({ to, code: '123456', locale: 'en' })).resolves.toBe('failed')
    expect(resendMock.send).not.toHaveBeenCalled()
  })

  it('refuses a sender with a line break', async () => {
    process.env.AUTH_EMAIL_FROM = 'login@mail.example.com\nBcc: x@evil.com'
    await expect(
      sendLoginCodeEmail({ to: 'jane@example.com', code: '123456', locale: 'en' })
    ).resolves.toBe('failed')
    expect(resendMock.send).not.toHaveBeenCalled()
  })

  it('refuses a non-6-digit code', async () => {
    await expect(
      sendLoginCodeEmail({ to: 'jane@example.com', code: '12345\n', locale: 'en' })
    ).resolves.toBe('failed')
    expect(resendMock.send).not.toHaveBeenCalled()
  })

  it('returns failed on a Resend error without logging the address', async () => {
    resendMock.send.mockResolvedValue({
      data: null,
      error: { name: 'validation_error', statusCode: 422, message: 'bad jane@example.com' },
    })
    await expect(
      sendLoginCodeEmail({ to: 'jane@example.com', code: '123456', locale: 'en' })
    ).resolves.toBe('failed')
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain('jane@example.com')
  })

  it('returns failed when Resend throws', async () => {
    resendMock.send.mockRejectedValue(new Error('network down for jane@example.com'))
    await expect(
      sendLoginCodeEmail({ to: 'jane@example.com', code: '123456', locale: 'en' })
    ).resolves.toBe('failed')
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain('jane@example.com')
  })

  it('times out after 5 s and returns failed', async () => {
    vi.useFakeTimers()
    resendMock.send.mockReturnValue(new Promise(() => {}))
    const pending = sendLoginCodeEmail({ to: 'jane@example.com', code: '123456', locale: 'en' })
    await vi.advanceTimersByTimeAsync(5000)
    await expect(pending).resolves.toBe('failed')
  })

  it('returns failed when not configured', async () => {
    delete process.env.RESEND_API_KEY
    await expect(
      sendLoginCodeEmail({ to: 'jane@example.com', code: '123456', locale: 'en' })
    ).resolves.toBe('failed')
    expect(resendMock.send).not.toHaveBeenCalled()
  })
})
