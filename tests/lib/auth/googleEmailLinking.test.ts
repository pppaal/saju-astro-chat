/**
 * 구글 → 같은 이메일 기존 계정 연결 가드. 이메일 코드로만 가입한 계정에, 구글이 이메일을
 * 확인한 경우에만 연결을 허용하고 나머지는 예전 OAuthAccountNotLinked 와 같게 막는다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    account: { findFirst: vi.fn() },
  },
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { prisma } from '@/lib/db/prisma'
import {
  LINK_CHECK_FAILED_URL,
  OAUTH_ACCOUNT_NOT_LINKED_URL,
  checkGoogleEmailLinking,
} from '@/lib/auth/googleEmailLinking'

const p = prisma as unknown as {
  user: { findUnique: ReturnType<typeof vi.fn> }
  account: { findFirst: ReturnType<typeof vi.fn> }
}

const SUB = 'google-sub-123'

function existing(accounts: Array<{ provider: string; providerAccountId: string }>) {
  p.user.findUnique.mockResolvedValue({ id: 'user_1', accounts })
}

describe('checkGoogleEmailLinking', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    p.user.findUnique.mockResolvedValue(null)
    p.account.findFirst.mockResolvedValue(null)
  })

  it('passes a brand-new Google sign-up (no user with this email)', async () => {
    await expect(
      checkGoogleEmailLinking({
        email: 'new@example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(true)
  })

  it('passes a profile without email without querying', async () => {
    await expect(
      checkGoogleEmailLinking({ email: null, providerAccountId: SUB, emailVerified: true })
    ).resolves.toBe(true)
    expect(p.user.findUnique).not.toHaveBeenCalled()
  })

  it('passes the usual sign-in of an already linked Google account', async () => {
    existing([{ provider: 'google', providerAccountId: SUB }])
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: false,
      })
    ).resolves.toBe(true)
  })

  it('passes when this Google account already belongs to another user (no linking happens)', async () => {
    existing([{ provider: 'kakao', providerAccountId: 'k1' }])
    p.account.findFirst.mockResolvedValue({ id: 'acc_google' })
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(true)
  })

  it('links Google into an email-code-only account when Google verified the email', async () => {
    existing([{ provider: 'email-code', providerAccountId: 'user_1' }])
    await expect(
      checkGoogleEmailLinking({
        email: 'A@Example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(true)
    expect(p.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'a@example.com' } })
    )
  })

  it('refuses when Google did not verify the email', async () => {
    existing([{ provider: 'email-code', providerAccountId: 'user_1' }])
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: undefined,
      })
    ).resolves.toBe(OAUTH_ACCOUNT_NOT_LINKED_URL)
  })

  it('keeps the old OAuthAccountNotLinked for every other existing account', async () => {
    // 다른 구글 계정
    existing([{ provider: 'google', providerAccountId: 'other-sub' }])
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(OAUTH_ACCOUNT_NOT_LINKED_URL)
    // 카카오 + 이메일 코드
    existing([
      { provider: 'kakao', providerAccountId: 'k1' },
      { provider: 'email-code', providerAccountId: 'user_1' },
    ])
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(OAUTH_ACCOUNT_NOT_LINKED_URL)
    // 로그인 수단이 없는 옛 행
    existing([])
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(OAUTH_ACCOUNT_NOT_LINKED_URL)
  })

  it('sends to the retry page on a DB error instead of linking', async () => {
    p.user.findUnique.mockRejectedValue(new Error('boom'))
    await expect(
      checkGoogleEmailLinking({
        email: 'a@example.com',
        providerAccountId: SUB,
        emailVerified: true,
      })
    ).resolves.toBe(LINK_CHECK_FAILED_URL)
  })
})
