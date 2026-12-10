/**
 * authOptions 의 이메일 코드 로그인 연결부:
 * - 플래그 꺼짐 → 'email-code' provider 없음 / 켜짐 → Credentials provider 등록
 * - 어댑터 createUser 와 이메일 코드 가입이 같은 createAuthUser 를 쓴다
 * - Credentials 로그인(account.provider='email-code', profile 없음)에서 콜백·이벤트가
 *   구글과 같은 토큰 모양을 만들고 깨지지 않는다
 * - 구글 로그인은 연결 가드(checkGoogleEmailLinking)를 거친다
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    user: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    account: { create: vi.fn(), findFirst: vi.fn(), delete: vi.fn() },
  },
}))
vi.mock('@/lib/auth/tokenRevoke', () => ({
  revokeGoogleTokensForAccount: vi.fn(),
  revokeGoogleTokensForUser: vi.fn(async () => ({ cleared: false, reason: 'no_account' })),
}))
vi.mock('@/lib/security/tokenCrypto', () => ({
  encryptToken: vi.fn((token) => (token ? `encrypted_${token}` : null)),
  hasTokenEncryptionKey: vi.fn(() => true),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@sentry/nextjs', () => ({
  withScope: vi.fn((callback) =>
    callback({ setTag: vi.fn(), setExtra: vi.fn(), setUser: vi.fn() })
  ),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
}))
vi.mock('next-auth/providers/google', () => ({
  default: vi.fn((opts: Record<string, unknown>) => ({ id: 'google', name: 'Google', opts })),
}))
vi.mock('next-auth/providers/kakao', () => ({
  default: vi.fn(() => ({ id: 'kakao', name: 'Kakao' })),
}))
vi.mock('@/lib/auth/createAuthUser', () => ({
  createAuthUser: vi.fn(async (u: Record<string, unknown>) => ({ id: 'user_new', ...u })),
}))
vi.mock('@/lib/auth/googleEmailLinking', () => ({
  checkGoogleEmailLinking: vi.fn(async () => true),
}))

import { createAuthUser } from '@/lib/auth/createAuthUser'
import { checkGoogleEmailLinking } from '@/lib/auth/googleEmailLinking'

type AnyProvider = { id?: string; type?: string; options?: { id?: string } }
const providerId = (p: AnyProvider) => p.options?.id ?? p.id

function flagOn() {
  vi.stubEnv('AUTH_EMAIL_CODE', 'on')
  vi.stubEnv('RESEND_API_KEY', 're_test_key')
  vi.stubEnv('AUTH_EMAIL_FROM', 'DestinyPal <login@example.com>')
}

async function load() {
  vi.resetModules()
  return (await import('@/lib/auth/authOptions')).authOptions
}

describe('authOptions — email-code sign-in', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NEXTAUTH_SECRET', 'test-secret-at-least-32-characters-long!!')
    vi.stubEnv('GOOGLE_CLIENT_ID', 'gid')
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'gsecret')
    vi.stubEnv('AUTH_EMAIL_CODE', undefined)
    vi.stubEnv('RESEND_API_KEY', undefined)
    vi.stubEnv('AUTH_EMAIL_FROM', undefined)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('does not register the provider when the flag is off', async () => {
    const opts = await load()
    expect((opts.providers as AnyProvider[]).map(providerId)).not.toContain('email-code')
  })

  it('does not register it when the flag is on but Resend/from are missing', async () => {
    vi.stubEnv('AUTH_EMAIL_CODE', 'on')
    const opts = await load()
    expect((opts.providers as AnyProvider[]).map(providerId)).not.toContain('email-code')
  })

  it('registers a Credentials provider with id "email-code" when fully configured', async () => {
    flagOn()
    const opts = await load()
    const provider = (opts.providers as AnyProvider[]).find((p) => providerId(p) === 'email-code')
    expect(provider).toBeDefined()
    expect(provider?.type).toBe('credentials')
  })

  it('turns on Google email linking (guarded by the signIn callback)', async () => {
    const opts = await load()
    const google = (opts.providers as Array<{ id: string; opts?: Record<string, unknown> }>).find(
      (p) => p.id === 'google'
    )
    expect(google?.opts?.allowDangerousEmailAccountLinking).toBe(true)
  })

  it('creates Google users through the same createAuthUser as email-code sign-up', async () => {
    const opts = await load()
    const adapter = opts.adapter as { createUser: (u: unknown) => Promise<unknown> }
    await adapter.createUser({ email: 'new@example.com', emailVerified: null })
    expect(createAuthUser).toHaveBeenCalledTimes(1)
    expect(createAuthUser).toHaveBeenCalledWith({ email: 'new@example.com', emailVerified: null })
  })

  it('signIn callback accepts an email-code sign-in without a DB lookup or profile', async () => {
    flagOn()
    const opts = await load()
    const signIn = opts.callbacks!.signIn! as (args: unknown) => Promise<unknown>
    const result = await signIn({
      user: { id: 'user_1', email: 'jane@example.com' },
      account: { provider: 'email-code', type: 'credentials', providerAccountId: 'user_1' },
      credentials: { email: 'jane@example.com', code: '123456' },
    })
    expect(result).toBe(true)
    expect(checkGoogleEmailLinking).not.toHaveBeenCalled()
  })

  it('signIn callback runs the linking guard for Google and returns its verdict', async () => {
    vi.mocked(checkGoogleEmailLinking).mockResolvedValueOnce(
      '/auth/signin?error=OAuthAccountNotLinked'
    )
    const opts = await load()
    const signIn = opts.callbacks!.signIn! as (args: unknown) => Promise<unknown>
    const result = await signIn({
      user: { id: 'x', email: 'jane@example.com' },
      account: { provider: 'google', type: 'oidc', providerAccountId: 'sub-1' },
      profile: { email_verified: true },
    })
    expect(result).toBe('/auth/signin?error=OAuthAccountNotLinked')
    expect(checkGoogleEmailLinking).toHaveBeenCalledWith({
      email: 'jane@example.com',
      providerAccountId: 'sub-1',
      emailVerified: true,
    })
  })

  it('jwt + session callbacks give an email-code user the same shape as a Google user', async () => {
    const opts = await load()
    const jwt = opts.callbacks!.jwt! as (args: unknown) => Promise<Record<string, unknown>>
    const session = opts.callbacks!.session! as (args: unknown) => Promise<{
      user: Record<string, unknown>
    }>
    const user = { id: 'user_1', email: 'jane@example.com', name: null, image: null }

    const fromEmailCode = await jwt({
      token: { sub: 'user_1' },
      user,
      account: { provider: 'email-code', type: 'credentials', providerAccountId: 'user_1' },
    })
    const fromGoogle = await jwt({
      token: { sub: 'user_1' },
      user,
      account: { provider: 'google', type: 'oidc', providerAccountId: 'sub-1' },
      profile: { email_verified: true },
    })
    expect(fromEmailCode).toEqual(fromGoogle)
    expect(fromEmailCode).toMatchObject({ id: 'user_1', email: 'jane@example.com' })

    const s = await session({ session: { user: {}, expires: '' }, token: fromEmailCode })
    expect(s.user).toMatchObject({ id: 'user_1', email: 'jane@example.com' })
  })

  it('events.signIn / signOut do not throw for an email-code account (production)', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const opts = await load()
    await expect(
      opts.events!.signIn!({
        user: { id: 'user_1', email: 'jane@example.com' },
        account: { provider: 'email-code', type: 'credentials', providerAccountId: 'user_1' },
      } as never)
    ).resolves.toBeUndefined()
    await expect(
      opts.events!.signOut!({ token: { id: 'user_1' } } as never)
    ).resolves.toBeUndefined()
  })
})
