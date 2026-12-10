// 코드 요청 처리 — 한도 확인 → 코드 생성·저장 → 메일 발송.
//
// 계정 존재 여부를 드러내지 않는다: 계정이 있든 없든(없으면 확인 때 새로 만든다), 한도에
// 걸리든, 메일 발송이 실패하든 호출부는 *같은* 일반 응답을 준다. 지표·로그는 결과 종류만
// 남기고 이메일은 해시 태그(앞 12자)로만 남긴다. 한도 키도 이메일 해시다(원문 이메일은
// 레이트리밋 백엔드 로그에도 남지 않게).

import { rateLimit } from '@/lib/rateLimit'
import { recordCounter } from '@/lib/metrics/index'
import { logger } from '@/lib/logger'
import type { AppLocale } from '@/i18n/localeSwitch'
import {
  PER_EMAIL_PER_HOUR,
  PER_IP_PER_HOUR,
  PER_MAILBOX_PER_HOUR,
  RESEND_COOLDOWN_SECONDS,
} from './config'
import { canonicalMailbox, emailLogTag, generateCode, hashCode, hashEmail } from './crypto'
import { issueLoginCode } from './store'
import { sendLoginCodeEmail } from './mailer'

export type RequestLimitHit = 'ip' | 'cooldown' | 'email' | 'mailbox'

/** 한도 확인(앞에서 걸리면 뒤 카운터는 올리지 않는다). 걸린 한도 이름, 없으면 null. */
export async function checkRequestLimits(params: {
  ip: string
  emailHash: string
  mailboxHash: string
}): Promise<RequestLimitHit | null> {
  const checks: Array<[RequestLimitHit, string, number, number]> = [
    ['ip', `email-code:req:ip:${params.ip}`, PER_IP_PER_HOUR, 3600],
    ['cooldown', `email-code:req:cool:${params.emailHash}`, 1, RESEND_COOLDOWN_SECONDS],
    ['email', `email-code:req:email:${params.emailHash}`, PER_EMAIL_PER_HOUR, 3600],
    ['mailbox', `email-code:req:mbox:${params.mailboxHash}`, PER_MAILBOX_PER_HOUR, 3600],
  ]
  for (const [name, key, limit, windowSeconds] of checks) {
    const result = await rateLimit(key, { limit, windowSeconds })
    if (!result.allowed) return name
  }
  return null
}

export type RequestCodeResult = 'sent' | 'send_failed' | `limited_${RequestLimitHit}`

/**
 * 정규화된 이메일로 코드를 요청한다. 결과는 지표용 — 호출부는 결과와 무관하게 같은 응답을 준다.
 * DB 오류는 throw(호출부 500) — 계정 존재와 무관한 장애라 열거 통로가 아니다.
 */
export async function requestLoginCode(params: {
  email: string
  ip: string
  locale: AppLocale
  secret: string
  now?: Date
}): Promise<RequestCodeResult> {
  const { email, secret } = params
  const emailHash = hashEmail(email, secret)
  const mailboxHash = hashEmail(canonicalMailbox(email), secret)
  const emailTag = emailLogTag(emailHash)

  const limited = await checkRequestLimits({ ip: params.ip, emailHash, mailboxHash })
  if (limited) {
    recordCounter('auth.email_code.request', 1, { result: `limited_${limited}` })
    logger.info('[email-code] request rate-limited', { limit: limited, emailTag })
    return `limited_${limited}`
  }

  const code = generateCode()
  await issueLoginCode({ emailHash, codeHash: hashCode(email, code, secret), now: params.now })

  const sent = await sendLoginCodeEmail({ to: email, code, locale: params.locale })
  if (sent !== 'sent') {
    recordCounter('auth.email_code.request', 1, { result: 'send_failed' })
    logger.warn('[email-code] code email not sent', { emailTag })
    return 'send_failed'
  }
  recordCounter('auth.email_code.request', 1, { result: 'sent' })
  return 'sent'
}
