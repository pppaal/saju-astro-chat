// 이메일 코드 확인 — Auth.js Credentials provider('email-code') 의 authorize 본체.
//
// 흐름: 플래그 확인 → 입력 정규화 → IP 당 확인 시도 한도 → 이메일당 하루 확인 한도 →
// 코드 확인·소각(store) → 회원 찾기/생성(user) → Auth.js 에 user 반환. Auth.js 가 이 user 로
// jwt 콜백을 부르므로 토큰 모양(id·email·name)은 구글 로그인과 같다.
// 모든 한도는 fail-closed(rateLimitFailClosed) — Upstash 가 없으면 메모리 카운터로 떨어지지 않는다.
//
// 실패 코드(클라이언트 ?code= 로 노출 — 코드를 맞히기 전에는 계정 존재 여부를 드러내지 않는다):
//   invalid_code       코드가 틀림/만료/없음/이미 사용됨
//   too_many_attempts  이 코드로 5번 시도 — 새 코드 필요
//   attempts_exhausted 이 이메일로 오늘 확인 시도가 너무 많음(새 코드로도 안 풀림)
//   rate_limited       이 네트워크에서 확인 시도가 너무 많음
//   signup_limited     이 네트워크에서 오늘 새 계정이 너무 많이 만들어짐
//   account_conflict   (코드는 맞음) 이 이메일의 기존 계정이 이메일이 증명된 적 없는 계정
//   mailbox_in_use     (코드는 맞음) 같은 받은편지함의 다른 표기로 이미 계정이 있음
// 마지막 둘은 코드를 맞힌(= 받은편지함을 가진) 사람에게만 가므로 열거 통로가 아니다.
// 원문 이메일·코드는 로그/지표에 남기지 않는다(이메일 해시 앞 12자 태그만).

import { CredentialsSignin, type User } from 'next-auth'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { recordCounter } from '@/lib/metrics/index'
import { logger } from '@/lib/logger'
import {
  NEW_ACCOUNTS_PER_IP_PER_DAY,
  VERIFY_PER_EMAIL_PER_DAY,
  VERIFY_PER_IP_PER_15_MIN,
  getAuthSecret,
  isEmailCodeLoginEnabled,
  rateLimitFailClosed,
} from './config'
import {
  canonicalMailbox,
  emailLogTag,
  hashEmail,
  normalizeCodeInput,
  normalizeEmail,
} from './crypto'
import { verifyAndConsumeLoginCode } from './store'
import { findOrCreateEmailCodeUser } from './user'

export type EmailCodeErrorCode =
  | 'invalid_code'
  | 'too_many_attempts'
  | 'attempts_exhausted'
  | 'rate_limited'
  | 'signup_limited'
  | 'account_conflict'
  | 'mailbox_in_use'

/** Auth.js 가 `?error=CredentialsSignin&code=<code>` 로 클라이언트에 넘기는 오류. */
export class EmailCodeSigninError extends CredentialsSignin {
  constructor(code: EmailCodeErrorCode) {
    super()
    this.code = code
  }
}

export async function authorizeEmailCode(
  credentials: Partial<Record<string, unknown>> | undefined,
  request: Request,
  now: Date = new Date()
): Promise<User | null> {
  const secret = getAuthSecret()
  // 플래그가 꺼지면 provider 자체가 등록되지 않지만, 한 번 더 막는다(fail-closed).
  if (!isEmailCodeLoginEnabled() || !secret) return null

  const email = normalizeEmail(credentials?.email)
  const code = normalizeCodeInput(credentials?.code)
  if (!email || !code) throw new EmailCodeSigninError('invalid_code')

  const failClosed = rateLimitFailClosed()
  const ip = getClientIp(request.headers)
  const ipLimit = await rateLimit(`email-code:verify:ip:${ip}`, {
    limit: VERIFY_PER_IP_PER_15_MIN,
    windowSeconds: 15 * 60,
    failClosed,
  })
  if (!ipLimit.allowed) {
    recordCounter('auth.email_code.verify', 1, { result: 'rate_limited' })
    throw new EmailCodeSigninError('rate_limited')
  }

  const emailHash = hashEmail(email, secret)
  // 이메일당 하루 확인 한도 — 코드당 5회 한도는 새 코드마다 다시 시작하므로, 새 코드를 계속
  // 받아 가며 맞혀 보는 것을 이 한도가 막는다(키는 이메일 해시, 원문 아님).
  const emailLimit = await rateLimit(`email-code:verify:email:${emailHash}`, {
    limit: VERIFY_PER_EMAIL_PER_DAY,
    windowSeconds: 24 * 60 * 60,
    failClosed,
  })
  if (!emailLimit.allowed) {
    recordCounter('auth.email_code.verify', 1, { result: 'attempts_exhausted' })
    throw new EmailCodeSigninError('attempts_exhausted')
  }

  const outcome = await verifyAndConsumeLoginCode({ email, emailHash, code, secret, now })
  if (outcome !== 'ok') {
    recordCounter('auth.email_code.verify', 1, { result: outcome })
    throw new EmailCodeSigninError(outcome === 'locked' ? 'too_many_attempts' : 'invalid_code')
  }

  const result = await findOrCreateEmailCodeUser(email, {
    mailboxKey: hashEmail(canonicalMailbox(email), secret),
    // 새 계정만 IP 당 하루 한도 — 기존 회원 로그인은 영향 없음. 이 분기는 코드를 맞힌
    // (= 받은편지함을 가진) 사람만 오므로 계정 존재 여부를 캐는 통로가 되지 않는다.
    canCreate: async () => {
      const r = await rateLimit(`email-code:signup:ip:${ip}`, {
        limit: NEW_ACCOUNTS_PER_IP_PER_DAY,
        windowSeconds: 24 * 60 * 60,
        failClosed,
      })
      return r.allowed
    },
  })
  if (result.status !== 'ok') {
    recordCounter('auth.email_code.verify', 1, { result: result.status })
    logger.info('[email-code] sign-in refused', {
      reason: result.status,
      emailTag: emailLogTag(emailHash),
    })
    throw new EmailCodeSigninError(result.status)
  }

  recordCounter('auth.email_code.verify', 1, { result: 'ok' })
  if (result.isNewUser) recordCounter('auth.email_code.signup', 1)
  logger.info('[email-code] sign-in ok', {
    userId: result.user.id,
    isNewUser: result.isNewUser,
    emailTag: emailLogTag(emailHash),
  })

  return {
    id: result.user.id,
    email: result.user.email ?? email,
    name: result.user.name,
    image: result.user.image,
  }
}
