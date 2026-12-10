/**
 * 이메일 코드 로그인 — 순수 함수(정규화·코드 생성·키 해시·상수 시간 비교) + 설정 플래그.
 */
import { describe, it, expect, vi } from 'vitest'

import {
  canonicalMailbox,
  codeMatches,
  emailLogTag,
  generateCode,
  hashCode,
  hashEmail,
  normalizeCodeInput,
  normalizeEmail,
} from '@/lib/auth/emailCode/crypto'
import {
  getEmailFrom,
  getGlobalSendCaps,
  isEmailCodeCallbackPath,
  isEmailCodeLoginEnabled,
  rateLimitFailClosed,
} from '@/lib/auth/emailCode/config'

const SECRET = 'test-secret-at-least-32-characters-long!!'

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Jane.Doe+tag@Example.COM ')).toBe('jane.doe+tag@example.com')
  })

  it.each([
    '',
    'no-at-sign',
    'a@b',
    'two@@example.com',
    'a@b@example.com',
    'space in@example.com',
    'comma,list@example.com',
    'a@example.com,b@example.com',
    'semi;colon@example.com',
    '"quoted"@example.com',
    '<angle@example.com>',
    'line\r\nBcc: x@evil.com@example.com',
    'tab\t@example.com',
    '.leadingdot@example.com',
    'double..dot@example.com',
    'a@-bad-.com',
    `${'a'.repeat(65)}@example.com`,
  ])('rejects %j', (raw) => {
    expect(normalizeEmail(raw)).toBeNull()
  })

  it('rejects non-strings and over-long input', () => {
    expect(normalizeEmail(undefined)).toBeNull()
    expect(normalizeEmail(42)).toBeNull()
    expect(normalizeEmail(`${'a'.repeat(60)}@${'b'.repeat(190)}.com`)).toBeNull()
  })
})

describe('canonicalMailbox (rate-limit key and one-account-per-inbox key)', () => {
  it('strips +tags and gmail dots', () => {
    expect(canonicalMailbox('j.a.n.e+promo@gmail.com')).toBe('jane@gmail.com')
    expect(canonicalMailbox('jane@googlemail.com')).toBe('jane@gmail.com')
    expect(canonicalMailbox('j.ane+x@example.com')).toBe('j.ane@example.com')
  })
})

describe('generateCode', () => {
  it('returns 6 digits (default: crypto.randomInt)', () => {
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/)
  })

  it('draws from [0, 1_000_000) and keeps leading zeros', () => {
    const rand = vi.fn(() => 42)
    expect(generateCode(rand)).toBe('000042')
    expect(rand).toHaveBeenCalledWith(0, 1_000_000)
    expect(generateCode(() => 999_999)).toBe('999999')
  })
})

describe('normalizeCodeInput', () => {
  it('accepts exactly 6 digits, ignoring spaces and dashes', () => {
    expect(normalizeCodeInput('123456')).toBe('123456')
    expect(normalizeCodeInput(' 123-456 ')).toBe('123456')
  })
  it.each(['12345', '1234567', 'abcdef', '12345a', '', null, 123456])('rejects %j', (raw) => {
    expect(normalizeCodeInput(raw)).toBeNull()
  })
})

describe('keyed hashes', () => {
  it('hashEmail is deterministic, secret-bound and never contains the email', () => {
    const a = hashEmail('jane@example.com', SECRET)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(hashEmail('jane@example.com', SECRET)).toBe(a)
    expect(hashEmail('jane@example.com', `${SECRET}x`)).not.toBe(a)
    expect(hashEmail('john@example.com', SECRET)).not.toBe(a)
    expect(a).not.toContain('jane')
  })

  it('hashCode is bound to the email (same code, other email → different hash)', () => {
    const h1 = hashCode('jane@example.com', '123456', SECRET)
    const h2 = hashCode('john@example.com', '123456', SECRET)
    expect(h1).not.toBe(h2)
    expect(h1).not.toContain('123456')
  })

  it('codeMatches compares against the stored hash', () => {
    const stored = hashCode('jane@example.com', '123456', SECRET)
    expect(codeMatches('jane@example.com', '123456', stored, SECRET)).toBe(true)
    expect(codeMatches('jane@example.com', '123457', stored, SECRET)).toBe(false)
    expect(codeMatches('john@example.com', '123456', stored, SECRET)).toBe(false)
    expect(codeMatches('jane@example.com', '123456', stored, 'other-secret')).toBe(false)
  })

  it('emailLogTag is a short hash prefix', () => {
    expect(emailLogTag(hashEmail('jane@example.com', SECRET))).toHaveLength(12)
  })
})

describe('isEmailCodeLoginEnabled', () => {
  const on = {
    AUTH_EMAIL_CODE: 'on',
    RESEND_API_KEY: 're_test',
    AUTH_EMAIL_FROM: 'DestinyPal <login@mail.example.com>',
    NEXTAUTH_SECRET: SECRET,
  }

  it('is on only when all env vars are set', () => {
    expect(isEmailCodeLoginEnabled(on)).toBe(true)
    expect(isEmailCodeLoginEnabled({ ...on, AUTH_EMAIL_CODE: 'ON ' })).toBe(true)
    expect(isEmailCodeLoginEnabled({ ...on, AUTH_EMAIL_CODE: undefined })).toBe(false)
    expect(isEmailCodeLoginEnabled({ ...on, AUTH_EMAIL_CODE: 'true' })).toBe(false)
    expect(isEmailCodeLoginEnabled({ ...on, RESEND_API_KEY: '' })).toBe(false)
    expect(isEmailCodeLoginEnabled({ ...on, RESEND_API_KEY: 'replace_me' })).toBe(false)
    expect(isEmailCodeLoginEnabled({ ...on, AUTH_EMAIL_FROM: undefined })).toBe(false)
    expect(isEmailCodeLoginEnabled({ ...on, NEXTAUTH_SECRET: undefined })).toBe(false)
    expect(
      isEmailCodeLoginEnabled({ ...on, NEXTAUTH_SECRET: undefined, AUTH_SECRET: SECRET })
    ).toBe(true)
  })

  it('treats a sender with a line break as unset (header injection guard)', () => {
    expect(getEmailFrom({ AUTH_EMAIL_FROM: 'a@example.com\r\nBcc: x@evil.com' })).toBeNull()
    expect(isEmailCodeLoginEnabled({ ...on, AUTH_EMAIL_FROM: 'a@example.com\nBcc: x' })).toBe(false)
    expect(getEmailFrom({ AUTH_EMAIL_FROM: ' DestinyPal <a@example.com> ' })).toBe(
      'DestinyPal <a@example.com>'
    )
  })

  it('recognises the Credentials callback path', () => {
    expect(isEmailCodeCallbackPath('/api/auth/callback/email-code')).toBe(true)
    expect(isEmailCodeCallbackPath('/api/auth/callback/email-code/')).toBe(true)
    expect(isEmailCodeCallbackPath('/api/auth/callback/google')).toBe(false)
  })
})

describe('limits config', () => {
  it('fails closed everywhere except local development', () => {
    expect(rateLimitFailClosed({ NODE_ENV: 'production' })).toBe(true)
    expect(rateLimitFailClosed({ NODE_ENV: 'test' })).toBe(true)
    expect(rateLimitFailClosed({})).toBe(true)
    expect(rateLimitFailClosed({ NODE_ENV: 'development' })).toBe(false)
  })

  it('reads site-wide send caps from env with safe defaults', () => {
    expect(getGlobalSendCaps({})).toEqual({ perHour: 200, perDay: 1000 })
    expect(
      getGlobalSendCaps({
        AUTH_EMAIL_CODE_MAX_SENDS_PER_HOUR: ' 50 ',
        AUTH_EMAIL_CODE_MAX_SENDS_PER_DAY: '300',
      })
    ).toEqual({ perHour: 50, perDay: 300 })
    for (const bad of ['0', '-5', '1.5', 'abc', '']) {
      expect(getGlobalSendCaps({ AUTH_EMAIL_CODE_MAX_SENDS_PER_HOUR: bad }).perHour).toBe(200)
    }
  })
})
