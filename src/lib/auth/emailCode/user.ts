// 이메일 코드 확인 성공 후 — 이메일로 기존 회원을 찾거나, 구글 신규 가입과 같은 함수로 만든다.
//
// - 기존 회원(구글로 가입했어도): 코드가 이메일 소유를 증명하므로 *그 회원* 으로 로그인.
// - 없으면: createAuthUser (구글 가입과 같은 함수) → 가입 보너스·추천 연결이 구글과 같은
//   lazy 경로로 한 번만 일어난다(createAuthUser.ts 주석 참고).
// - 'email-code' Account 행을 하나 둔다: 어드민 "실회원" 집계(realUserWhere: Account 보유)에
//   잡히고, 나중에 같은 이메일의 구글 로그인을 이 계정에 안전하게 이을 수 있게(googleEmailLinking).

import { randomUUID } from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { withDbRetry } from '@/lib/db/retry'
import { logger } from '@/lib/logger'
import { createAuthUser } from '@/lib/auth/createAuthUser'
import { EMAIL_CODE_PROVIDER_ID } from './config'

export interface EmailCodeUser {
  id: string
  email: string | null
  name: string | null
  image: string | null
}

const USER_SELECT = { id: true, email: true, name: true, image: true } as const

function isUniqueViolation(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) return err.code === 'P2002'
  return (err as { code?: string } | null)?.code === 'P2002'
}

/** 정규화된(소문자) 이메일로 회원 찾기 — 정확히 일치 우선, 없으면 대소문자 무시(옛 행 대비). */
export async function findUserByEmail(email: string): Promise<EmailCodeUser | null> {
  const exact = await withDbRetry(
    () => prisma.user.findUnique({ where: { email }, select: USER_SELECT }),
    { label: 'emailCode.userByEmail' }
  )
  if (exact) return exact
  return withDbRetry(
    () =>
      prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        orderBy: { createdAt: 'asc' },
        select: USER_SELECT,
      }),
    { label: 'emailCode.userByEmailInsensitive' }
  )
}

/** 'email-code' Account 행 보장(있으면 그대로). 실패해도 로그인은 막지 않는다. */
export async function ensureEmailCodeAccount(userId: string): Promise<void> {
  try {
    const existing = await prisma.account.findFirst({
      where: { userId, provider: EMAIL_CODE_PROVIDER_ID },
      select: { id: true },
    })
    if (existing) return
    await prisma.account.create({
      data: {
        userId,
        type: 'email',
        provider: EMAIL_CODE_PROVIDER_ID,
        providerAccountId: userId,
      },
    })
  } catch (err) {
    if (isUniqueViolation(err)) return
    logger.warn('[email-code] ensureEmailCodeAccount failed', { userId, err })
  }
}

/**
 * 이메일 코드로 로그인할 회원. `canCreate` 가 false 면 새 계정을 만들지 않고 null.
 */
export async function findOrCreateEmailCodeUser(
  email: string,
  options: { canCreate: () => Promise<boolean> }
): Promise<{ user: EmailCodeUser; isNewUser: boolean } | null> {
  let user = await findUserByEmail(email)
  let isNewUser = false

  if (!user) {
    if (!(await options.canCreate())) return null
    try {
      // 구글 가입과 같은 함수·같은 모양의 입력(id 는 Auth.js 처럼 랜덤 UUID).
      // 이메일 코드가 소유를 증명했으므로 emailVerified 는 지금 시각.
      const created = await createAuthUser({
        id: randomUUID(),
        email,
        name: null,
        image: null,
        emailVerified: new Date(),
      })
      user = {
        id: created.id,
        email: created.email ?? email,
        name: created.name ?? null,
        image: created.image ?? null,
      }
      isNewUser = true
    } catch (err) {
      // 같은 이메일로 동시에 두 번 확인된 경우 — 먼저 만든 행을 쓴다.
      if (!isUniqueViolation(err)) throw err
      user = await findUserByEmail(email)
      if (!user) throw err
    }
  }

  await ensureEmailCodeAccount(user.id)
  return { user, isNewUser }
}
