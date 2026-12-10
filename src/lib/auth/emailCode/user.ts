// 이메일 코드 확인 성공 후 — 이메일로 기존 회원을 찾거나, 구글 신규 가입과 같은 함수로 만든다.
//
// - 기존 회원: 그 행의 이메일이 *로그인 수단이 증명한* 주소일 때만 그 회원으로 로그인한다.
//   = 'google' 계정(구글이 준 이메일) 또는 'email-code' 계정(전에 코드로 증명)이 있는 행.
//   그 밖의 행(카카오만 — 카카오 이메일은 미검증 / 로그인 수단 없는 옛 껍데기 행 /
//   passwordHash 만 있는 옛 행)은 이메일이 증명된 적이 없으므로 이어 주지 않고
//   'account_conflict' 로 거절한다(googleEmailLinking 과 같은 정책).
//   /api/me/email 은 비어 있는 이메일만 채우고 구글·이메일 코드 행은 건드리지 못하므로,
//   위 두 계정이 있는 행의 이메일은 사용자가 직접 써 넣은 값일 수 없다.
// - 없으면: createAuthUser (구글 가입과 같은 함수) → 가입 보너스·추천 연결이 구글과 같은
//   lazy 경로로 한 번만 일어난다(createAuthUser.ts 주석 참고).
// - 'email-code' Account 의 providerAccountId 는 "받은편지함 키"(canonicalMailbox 의 해시)다.
//   (provider, providerAccountId) 가 unique 라서 같은 받은편지함(+태그·gmail 점 변형)으로는
//   이메일 코드 계정이 하나만 생긴다 → 변형 주소로 새 계정(가입 보너스)을 찍어 낼 수 없다.
//   새 회원은 User 와 이 Account 를 한 번의 중첩 create(한 트랜잭션)로 만든다.
// - 이 Account 는 어드민 "실회원" 집계(realUserWhere: Account 보유)에도 잡히고, 나중에 같은
//   이메일의 구글 로그인을 이 계정에 안전하게 이을 수 있게 한다(googleEmailLinking).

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

interface FoundUser extends EmailCodeUser {
  accounts: Array<{ provider: string }>
}

/** 이 provider 계정이 있으면 User.email 은 로그인 수단이 증명한 주소다. */
const EMAIL_PROVING_PROVIDERS: readonly string[] = ['google', EMAIL_CODE_PROVIDER_ID]

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  image: true,
  accounts: { select: { provider: true } },
} as const

function isUniqueViolation(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) return err.code === 'P2002'
  return (err as { code?: string } | null)?.code === 'P2002'
}

function toEmailCodeUser(user: EmailCodeUser): EmailCodeUser {
  return { id: user.id, email: user.email, name: user.name, image: user.image }
}

/** 정규화된(소문자) 이메일로 회원 찾기 — 정확히 일치 우선, 없으면 대소문자 무시(옛 행 대비). */
export async function findUserByEmail(email: string): Promise<FoundUser | null> {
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

/** 이 행의 이메일을 로그인 수단(구글·이메일 코드)이 증명했는가. */
export function hasEmailProvingAccount(user: { accounts?: Array<{ provider: string }> }): boolean {
  return (user.accounts ?? []).some((a) => EMAIL_PROVING_PROVIDERS.includes(a.provider))
}

/** 같은 받은편지함 키로 이미 이메일 코드 계정이 있는가. */
async function mailboxHasAccount(mailboxKey: string): Promise<boolean> {
  const found = await withDbRetry(
    () =>
      prisma.account.findFirst({
        where: { provider: EMAIL_CODE_PROVIDER_ID, providerAccountId: mailboxKey },
        select: { id: true },
      }),
    { label: 'emailCode.accountByMailbox' }
  )
  return Boolean(found)
}

/**
 * 'email-code' Account 행 보장(있으면 그대로). 같은 받은편지함 키를 다른 회원이 이미 갖고
 * 있으면(P2002) 만들지 않는다. 실패해도 로그인은 막지 않는다.
 */
export async function ensureEmailCodeAccount(userId: string, mailboxKey: string): Promise<void> {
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
        providerAccountId: mailboxKey,
      },
    })
  } catch (err) {
    if (isUniqueViolation(err)) return
    logger.warn('[email-code] ensureEmailCodeAccount failed', { userId, err })
  }
}

export type EmailCodeUserResult =
  | { status: 'ok'; user: EmailCodeUser; isNewUser: boolean }
  /** 새 계정 한도(canCreate 거절). */
  | { status: 'signup_limited' }
  /** 이 이메일의 기존 행이 로그인 수단으로 증명된 적 없는 행 — 이어 주지 않는다. */
  | { status: 'account_conflict' }
  /** 같은 받은편지함의 다른 표기(+태그·gmail 점)로 이미 이메일 코드 계정이 있다. */
  | { status: 'mailbox_in_use' }

async function adoptExisting(user: FoundUser, mailboxKey: string): Promise<EmailCodeUserResult> {
  if (!hasEmailProvingAccount(user)) {
    logger.warn('[email-code] existing account not adopted (email never proven)', {
      userId: user.id,
      providers: (user.accounts ?? []).map((a) => a.provider),
    })
    return { status: 'account_conflict' }
  }
  await ensureEmailCodeAccount(user.id, mailboxKey)
  return { status: 'ok', user: toEmailCodeUser(user), isNewUser: false }
}

/**
 * 이메일 코드로 로그인할 회원.
 * @param mailboxKey 받은편지함 키 — hashEmail(canonicalMailbox(email)).
 * @param canCreate  새 계정을 만들어도 되는가(한도). 기존 회원 로그인에는 부르지 않는다.
 */
export async function findOrCreateEmailCodeUser(
  email: string,
  options: { mailboxKey: string; canCreate: () => Promise<boolean> }
): Promise<EmailCodeUserResult> {
  const existing = await findUserByEmail(email)
  if (existing) return adoptExisting(existing, options.mailboxKey)

  // 같은 받은편지함으로 이미 이메일 코드 계정이 있으면 변형 주소로 새 계정을 만들지 않는다.
  // (그 계정으로 로그인시키지도 않는다 — +태그를 따로 쓰는 catch-all 도메인에서는 다른 사람의
  // 받은편지함일 수 있다.)
  if (await mailboxHasAccount(options.mailboxKey)) return { status: 'mailbox_in_use' }
  if (!(await options.canCreate())) return { status: 'signup_limited' }

  try {
    // 구글 가입과 같은 함수·같은 모양의 입력(id 는 Auth.js 처럼 랜덤 UUID). 이메일 코드가
    // 소유를 증명했으므로 emailVerified 는 지금 시각. Account 도 같은 트랜잭션으로 만든다.
    const created = await createAuthUser(
      { id: randomUUID(), email, name: null, image: null, emailVerified: new Date() },
      {
        account: {
          type: 'email',
          provider: EMAIL_CODE_PROVIDER_ID,
          providerAccountId: options.mailboxKey,
        },
      }
    )
    return {
      status: 'ok',
      user: {
        id: created.id,
        email: created.email ?? email,
        name: created.name ?? null,
        image: created.image ?? null,
      },
      isNewUser: true,
    }
  } catch (err) {
    if (!isUniqueViolation(err)) throw err
    // 같은 이메일로 동시에 두 번 확인됨 → 먼저 만든 행을 쓴다.
    // 같은 받은편지함의 다른 표기가 동시에 만들어짐 → 이쪽은 만들지 않는다.
    const raced = await findUserByEmail(email)
    if (raced) return adoptExisting(raced, options.mailboxKey)
    return { status: 'mailbox_in_use' }
  }
}
