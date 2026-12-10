// 코드 요청 처리 — 한도 확인 → 코드 생성·저장 → 메일 발송.
//
// 계정 존재 여부를 드러내지 않는다: 계정이 있든 없든(없으면 확인 때 새로 만든다), 이메일·
// 받은편지함 한도에 걸리든, 사이트 전체 발송 상한에 걸리든, 메일 발송이 실패하든 호출부는
// *같은* 일반 응답을 준다(IP 한도만 예외 — 계정·이메일과 무관하므로 호출부가 429 로 알린다).
// 지표·로그는 결과 종류만 남기고 이메일은 해시 태그(앞 12자)로만 남긴다. 한도 키도 이메일
// 해시다(원문 이메일은 레이트리밋 백엔드 로그에도 남지 않게). 한도는 모두 fail-closed.

import { rateLimit } from '@/lib/rateLimit'
import { recordCounter } from '@/lib/metrics/index'
import { logger } from '@/lib/logger'
import type { AppLocale } from '@/i18n/localeSwitch'
import {
  PER_EMAIL_PER_HOUR,
  PER_IP_PER_HOUR,
  PER_MAILBOX_PER_HOUR,
  RESEND_COOLDOWN_SECONDS,
  getGlobalSendCaps,
  rateLimitFailClosed,
} from './config'
import { canonicalMailbox, emailLogTag, generateCode, hashCode, hashEmail } from './crypto'
import { issueLoginCode } from './store'
import { sendLoginCodeEmail } from './mailer'

export type RequestLimitHit = 'ip' | 'cooldown' | 'email' | 'mailbox' | 'global_hour' | 'global_day'

/**
 * 한도 확인(앞에서 걸리면 뒤 카운터는 올리지 않는다). 걸린 한도 이름, 없으면 null.
 * 사이트 전체 발송 상한은 맨 뒤 — 다른 한도에 걸려 보내지 않을 요청은 상한을 쓰지 않는다.
 */
export async function checkRequestLimits(params: {
  ip: string
  emailHash: string
  mailboxHash: string
}): Promise<RequestLimitHit | null> {
  const caps = getGlobalSendCaps()
  const checks: Array<[RequestLimitHit, string, number, number]> = [
    ['ip', `email-code:req:ip:${params.ip}`, PER_IP_PER_HOUR, 3600],
    ['cooldown', `email-code:req:cool:${params.emailHash}`, 1, RESEND_COOLDOWN_SECONDS],
    ['email', `email-code:req:email:${params.emailHash}`, PER_EMAIL_PER_HOUR, 3600],
    ['mailbox', `email-code:req:mbox:${params.mailboxHash}`, PER_MAILBOX_PER_HOUR, 3600],
    ['global_hour', 'email-code:req:global-hour', caps.perHour, 3600],
    ['global_day', 'email-code:req:global-day', caps.perDay, 24 * 3600],
  ]
  const failClosed = rateLimitFailClosed()
  for (const [name, key, limit, windowSeconds] of checks) {
    const result = await rateLimit(key, { limit, windowSeconds, failClosed })
    if (!result.allowed) return name
  }
  return null
}

/** 전체 발송 상한 경보 — 인스턴스당 10분에 한 번만(공격 중 오류 로그 폭주 방지). */
const GLOBAL_ALERT_INTERVAL_MS = 10 * 60 * 1000
let lastGlobalAlertAt = 0

function alertGlobalCap(limit: RequestLimitHit, now: Date): void {
  recordCounter('auth.email_code.global_cap', 1, { window: limit })
  if (now.getTime() - lastGlobalAlertAt < GLOBAL_ALERT_INTERVAL_MS) return
  lastGlobalAlertAt = now.getTime()
  logger.error(
    '[email-code] site-wide code email cap reached — codes are NOT being sent until the window resets',
    { limit, caps: getGlobalSendCaps() }
  )
}

/** 테스트 전용 — 경보 간격 상태 초기화. */
export function resetGlobalCapAlertForTests(): void {
  lastGlobalAlertAt = 0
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
    if (limited === 'global_hour' || limited === 'global_day') {
      alertGlobalCap(limited, params.now ?? new Date())
    }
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
