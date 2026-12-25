// 신규 회원 생성 — 구글(OAuth) 가입과 이메일 코드 가입이 *같은* 함수를 쓴다.
//
// 가입 보너스·추천 연결은 여기서 하지 않는다(구글 가입도 마찬가지):
//   - 가입 보너스(signupBonus.ts): 첫 크레딧 조회 때 getUserCredits → initializeUserCredits 가
//     UserCredits 행이 없으면 만든다(lazy, P2002 로 1회 보장).
//   - 추천 연결: 로그인 직후 클라이언트 ReferralLinker 가 dp_ref 쿠키를 보고
//     POST /api/referral/link (가입 24시간 이내만, updateMany referrerId:null 로 1회 보장).
// 그래서 두 가입 경로가 이 함수로 User(+UserSettings.referralCode)를 만들기만 하면
// 보너스·추천은 완전히 같은 경로로, 한 번만 일어난다.

import type { AdapterUser } from 'next-auth/adapters'
import { prisma } from '@/lib/db/prisma'
import { withDbRetry } from '@/lib/db/retry'
import { generateReferralCode } from '@/lib/referral'
import { logger } from '@/lib/logger'

export type NewAuthUser = Omit<AdapterUser, 'id'> & { id?: string }

/** 같은 트랜잭션으로 함께 만들 로그인 수단 행(이메일 코드 가입만 쓴다 — 구글은 Auth.js 가 linkAccount). */
export interface NewAuthAccount {
  type: string
  provider: string
  providerAccountId: string
}

export async function createAuthUser(
  user: NewAuthUser,
  options: { account?: NewAuthAccount } = {}
): Promise<AdapterUser> {
  try {
    const referralCode = generateReferralCode()
    const createdUser = await withDbRetry(
      () =>
        prisma.user.create({
          data: {
            ...user,
            settings: {
              create: {
                referralCode,
              },
            },
            ...(options.account ? { accounts: { create: options.account } } : {}),
          },
        }),
      { label: 'adapter.createUser' }
    )
    return createdUser as AdapterUser
  } catch (error) {
    logger.error('[auth] createUser failed:', error)
    throw error
  }
}
