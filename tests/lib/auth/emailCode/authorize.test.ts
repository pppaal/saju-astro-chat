/**
 * 이메일 코드 확인(authorize) — 플래그, 입력 검증, IP 한도, 코드 결과 매핑,
 * 신규 회원은 구글 가입과 같은 createAuthUser 로 1회만, 기존(구글) 회원은 그대로 재사용.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// 'next-auth' 루트는 vitest 에서 next/server 를 못 찾아 import 가 실패한다 — 오류 클래스만 흉내.
vi.mock('next-auth', () => ({
  CredentialsSignin: class CredentialsSignin extends Error {
    static type = 'CredentialsSignin'
    code = 'credentials'
  },
}))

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
vi.mock('@/lib/auth/emailCode/store', () => ({ verifyAndConsumeLoginCode: vi.fn() }))
vi.mock('@/lib/referral', () => ({ generateReferralCode: vi.fn(() => 'REFCODE01') }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    account: { findFirst: vi.fn(), create: vi.fn() },
  },
}))
// 실제 createAuthUser 를 감싼 스파이 — "구글 가입과 같은 함수가 한 번 불렸다" 를 본다.
vi.mock('@/lib/auth/createAuthUser', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/createAuthUser')>()
  return { createAuthUser: vi.fn(actual.createAuthUser) }
})

import { prisma } from '@/lib/db/prisma'
import { recordCounter } from '@/lib/metrics/index'
import { logger } from '@/lib/logger'
import { generateReferralCode } from '@/lib/referral'
import { createAuthUser } from '@/lib/auth/createAuthUser'
import { verifyAndConsumeLoginCode } from '@/lib/auth/emailCode/store'
import { authorizeEmailCode } from '@/lib/auth/emailCode/authorize'
import { hashEmail } from '@/lib/auth/emailCode/crypto'

const SECRET = 'test-secret-at-least-32-characters-long!!'
const EMAIL = 'jane@example.com'
const NOW = new Date('2026-12-10T12:00:00Z')

const p = prisma as unknown as {
  user: Record<'findUnique' | 'findFirst' | 'create', ReturnType<typeof vi.fn>>
  account: Record<'findFirst' | 'create', ReturnType<typeof vi.fn>>
}

function req(ip = '203.0.113.7') {
  return new Request('https://app.example.com/api/auth/callback/email-code', {
    method: 'POST',
    headers: { 'x-forwarded-for': ip },
  })
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (err) {
    return (err as { code?: string }).code ?? 'no-code'
  }
  return 'resolved'
}

function enableFlag() {
  vi.stubEnv('AUTH_EMAIL_CODE', 'on')
  vi.stubEnv('RESEND_API_KEY', 're_test_key')
  vi.stubEnv('AUTH_EMAIL_FROM', 'DestinyPal <login@example.com>')
  vi.stubEnv('AUTH_SECRET', undefined)
  vi.stubEnv('NEXTAUTH_SECRET', SECRET)
}

describe('authorizeEmailCode', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    limits.blocked.clear()
    limits.keys.length = 0
    enableFlag()
    vi.mocked(verifyAndConsumeLoginCode).mockResolvedValue('ok')
    p.user.findUnique.mockResolvedValue(null)
    p.user.findFirst.mockResolvedValue(null)
    p.user.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: data.id,
      email: data.email,
      name: data.name ?? null,
      image: data.image ?? null,
      emailVerified: data.emailVerified,
    }))
    p.account.findFirst.mockResolvedValue(null)
    p.account.create.mockResolvedValue({ id: 'acc_1' })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns null without touching anything when the flag is off', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE', 'off')
    await expect(authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW)).resolves.toBe(
      null
    )
    expect(verifyAndConsumeLoginCode).not.toHaveBeenCalled()
    expect(p.user.create).not.toHaveBeenCalled()
  })

  it('rejects malformed email or code as invalid_code before any lookup', async () => {
    expect(await codeOf(authorizeEmailCode({ email: 'nope', code: '123456' }, req(), NOW))).toBe(
      'invalid_code'
    )
    expect(await codeOf(authorizeEmailCode({ email: EMAIL, code: '12345' }, req(), NOW))).toBe(
      'invalid_code'
    )
    expect(await codeOf(authorizeEmailCode(undefined, req(), NOW))).toBe('invalid_code')
    expect(verifyAndConsumeLoginCode).not.toHaveBeenCalled()
  })

  it('normalizes email and code before verifying (hash of the lowercased email)', async () => {
    await authorizeEmailCode({ email: '  Jane@Example.COM ', code: '123 456' }, req(), NOW)
    expect(verifyAndConsumeLoginCode).toHaveBeenCalledWith({
      email: EMAIL,
      emailHash: hashEmail(EMAIL, SECRET),
      code: '123456',
      secret: SECRET,
      now: NOW,
    })
  })

  it('throws rate_limited when the per-IP verify budget is spent', async () => {
    limits.blocked.add('email-code:verify:ip')
    expect(await codeOf(authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW))).toBe(
      'rate_limited'
    )
    expect(verifyAndConsumeLoginCode).not.toHaveBeenCalled()
  })

  it('maps a wrong code to invalid_code and a burned code to too_many_attempts', async () => {
    vi.mocked(verifyAndConsumeLoginCode).mockResolvedValueOnce('invalid')
    expect(await codeOf(authorizeEmailCode({ email: EMAIL, code: '000000' }, req(), NOW))).toBe(
      'invalid_code'
    )
    vi.mocked(verifyAndConsumeLoginCode).mockResolvedValueOnce('locked')
    expect(await codeOf(authorizeEmailCode({ email: EMAIL, code: '000000' }, req(), NOW))).toBe(
      'too_many_attempts'
    )
    expect(p.user.create).not.toHaveBeenCalled()
  })

  it('creates a new member through the same createAuthUser as Google sign-up, exactly once', async () => {
    const user = await authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW)

    expect(createAuthUser).toHaveBeenCalledTimes(1)
    const input = vi.mocked(createAuthUser).mock.calls[0][0]
    expect(input).toMatchObject({ email: EMAIL, name: null, image: null })
    expect(input.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(input.emailVerified).toBeInstanceOf(Date)

    // createAuthUser = 예전 어댑터 createUser 본문: User + UserSettings.referralCode 한 번.
    expect(generateReferralCode).toHaveBeenCalledTimes(1)
    expect(p.user.create).toHaveBeenCalledTimes(1)
    expect(p.user.create.mock.calls[0][0].data.settings).toEqual({
      create: { referralCode: 'REFCODE01' },
    })

    // 로그인 수단 기록용 Account 행 ('email-code').
    expect(p.account.create).toHaveBeenCalledWith({
      data: {
        userId: input.id,
        type: 'email',
        provider: 'email-code',
        providerAccountId: input.id,
      },
    })

    // Auth.js 에 넘기는 user 모양 = 구글과 같은 jwt 입력(id·email·name·image).
    expect(user).toEqual({ id: input.id, email: EMAIL, name: null, image: null })
    expect(recordCounter).toHaveBeenCalledWith('auth.email_code.signup', 1)
  })

  it('reuses an existing Google member with the same email (no new user)', async () => {
    p.user.findUnique.mockResolvedValue({
      id: 'user_google_1',
      email: EMAIL,
      name: 'Jane',
      image: 'https://img.example/jane.png',
    })

    const user = await authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW)

    expect(user).toEqual({
      id: 'user_google_1',
      email: EMAIL,
      name: 'Jane',
      image: 'https://img.example/jane.png',
    })
    expect(createAuthUser).not.toHaveBeenCalled()
    expect(p.user.create).not.toHaveBeenCalled()
    expect(generateReferralCode).not.toHaveBeenCalled()
    // 새 가입 한도는 기존 회원에게 적용하지 않는다.
    expect(limits.keys.some((k) => k.startsWith('email-code:signup:'))).toBe(false)
    expect(recordCounter).not.toHaveBeenCalledWith('auth.email_code.signup', 1)
  })

  it('finds an older mixed-case email row case-insensitively', async () => {
    p.user.findFirst.mockResolvedValue({
      id: 'user_old',
      email: 'Jane@Example.com',
      name: null,
      image: null,
    })
    const user = await authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW)
    expect(user?.id).toBe('user_old')
    expect(p.user.create).not.toHaveBeenCalled()
  })

  it('does not create the account twice when two verifications race (P2002 → re-read)', async () => {
    const existing = { id: 'user_first', email: EMAIL, name: null, image: null }
    p.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(existing)
    p.user.create.mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }))

    const user = await authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW)
    expect(user?.id).toBe('user_first')
    expect(p.user.create).toHaveBeenCalledTimes(1)
  })

  it('refuses a brand-new account once the per-IP daily sign-up budget is spent', async () => {
    limits.blocked.add('email-code:signup:ip')
    expect(await codeOf(authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW))).toBe(
      'signup_limited'
    )
    expect(p.user.create).not.toHaveBeenCalled()
  })

  it('never logs the raw email', async () => {
    await authorizeEmailCode({ email: EMAIL, code: '123456' }, req(), NOW)
    const logged = JSON.stringify([
      vi.mocked(logger.info).mock.calls,
      vi.mocked(logger.warn).mock.calls,
      vi.mocked(recordCounter).mock.calls,
    ])
    expect(logged).not.toContain(EMAIL)
    expect(logged).not.toContain('jane')
  })
})
