// 구글 로그인 → 같은 이메일의 기존 계정 연결 가드 (Auth.js signIn 콜백에서 호출).
//
// 배경: 이메일 코드 로그인(AUTH_EMAIL_CODE)으로 가입한 사람은 Account 행이
// 'email-code' 하나뿐이다. 이 사람이 나중에 같은 이메일의 구글로 로그인하면
// Auth.js 는 기본적으로 OAuthAccountNotLinked 로 막는다 → 계정이 둘로 갈리거나
// 로그인이 막힌다. 그래서 구글 provider 에 allowDangerousEmailAccountLinking 을
// 켜고, 실제 연결은 여기서 *좁게* 허용한다:
//   - 구글이 이메일 소유를 확인했고(email_verified === true)
//   - 기존 계정의 로그인 수단이 이메일 코드뿐일 때(= 그 이메일로 코드를 받아 증명한 계정)
// 그 밖에 연결이 일어날 상황(카카오 계정, 로그인 수단 없는 옛 행, 다른 구글 계정)은
// 예전과 똑같이 OAuthAccountNotLinked 로 보낸다. 이메일 코드 계정의 이메일은 사용자가 바꿀 수
// 없다(PATCH /api/me/email 은 비어 있는 이메일만, 구글·이메일 코드 계정이 없는 행에만 쓴다) —
// 그래서 "이메일 코드뿐인 행" 의 이메일은 코드로 증명된 주소 그대로다. 연결이 필요 없는 평소 로그인/신규
// 가입은 그대로 통과(true).

import { prisma } from '@/lib/db/prisma'
import { withDbRetry } from '@/lib/db/retry'
import { logger } from '@/lib/logger'
import { EMAIL_CODE_PROVIDER_ID } from '@/lib/auth/emailCode/config'

/** Auth.js 가 OAuthAccountNotLinked 를 던질 때 보내던 곳과 같은 주소(pages.signIn). */
export const OAUTH_ACCOUNT_NOT_LINKED_URL = '/auth/signin?error=OAuthAccountNotLinked'
/** 판정 중 DB 오류 — "잠시 후 다시 시도" 안내 페이지. */
export const LINK_CHECK_FAILED_URL = '/auth/error?error=Configuration'

export interface GoogleLinkingInput {
  /** Auth.js 가 소문자로 바꾼 구글 프로필 이메일. */
  email: string | null | undefined
  /** 구글 sub (Account.providerAccountId). */
  providerAccountId: string
  /** 구글 프로필의 email_verified. */
  emailVerified: unknown
}

/**
 * @returns true = 진행(연결 없음 또는 허용된 연결), string = 그 주소로 보냄(거절).
 */
export async function checkGoogleEmailLinking(input: GoogleLinkingInput): Promise<true | string> {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  // 이메일 없는 프로필은 Auth.js 가 이메일로 사용자를 찾지 않는다 — 연결 경로 아님.
  if (!email) return true

  try {
    const existing = await withDbRetry(
      () =>
        prisma.user.findUnique({
          where: { email },
          select: { id: true, accounts: { select: { provider: true, providerAccountId: true } } },
        }),
      { label: 'auth.googleLink.userByEmail' }
    )
    // 이 이메일의 계정이 없으면 신규 가입(또는 sub 로 찾는 기존 구글 사용자) — 연결 아님.
    if (!existing) return true
    // 바로 이 구글 계정이 이미 연결된 평소 로그인.
    if (
      existing.accounts.some(
        (a) => a.provider === 'google' && a.providerAccountId === input.providerAccountId
      )
    ) {
      return true
    }
    // Auth.js 는 이메일보다 (google, sub) 계정을 먼저 본다 — 이 구글 계정이 다른 사용자에
    // 연결돼 있으면(구글 쪽 이메일이 바뀐 경우 등) 그 사용자로 로그인하고 연결은 없다.
    const byAccount = await withDbRetry(
      () =>
        prisma.account.findFirst({
          where: { provider: 'google', providerAccountId: input.providerAccountId },
          select: { id: true },
        }),
      { label: 'auth.googleLink.accountBySub' }
    )
    if (byAccount) return true

    // 여기부터는 Auth.js 가 이 이메일의 기존 계정에 구글을 *연결* 하려는 상황.
    const onlyEmailCode =
      existing.accounts.length > 0 &&
      existing.accounts.every((a) => a.provider === EMAIL_CODE_PROVIDER_ID)
    if (onlyEmailCode && input.emailVerified === true) {
      logger.info('[auth] google linked to email-code account', { userId: existing.id })
      return true
    }
    logger.warn('[auth] google sign-in not linked to existing account', {
      userId: existing.id,
      reason: onlyEmailCode ? 'google_email_unverified' : 'other_sign_in_method',
    })
    return OAUTH_ACCOUNT_NOT_LINKED_URL
  } catch (err) {
    logger.error('[auth] google linking check failed', err)
    return LINK_CHECK_FAILED_URL
  }
}
