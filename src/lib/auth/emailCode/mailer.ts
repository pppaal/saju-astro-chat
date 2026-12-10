// 이메일 코드 메일 — 문구(ko/en)와 Resend 발송.
//
// - 보내는 사람: AUTH_EMAIL_FROM (Resend 에서 인증한 도메인 주소).
// - 본문: 일반 텍스트 + 최소 HTML. 코드 크게, "10분 후 만료", "요청 안 했으면 무시".
//   링크·이미지·추적 픽셀 없음.
// - 헤더 주입 방지: 수신자는 normalizeEmail 을 통과한 단일 주소만, 제목은 숫자 코드 +
//   고정 문구, 보내는 사람은 CR/LF 없는 값만(getEmailFrom). Resend 는 JSON API 라
//   SMTP 헤더를 직접 쓰진 않지만 같은 규칙을 지킨다.
// - 짧은 타임아웃. 실패해도 호출부는 일반 응답을 준다(이메일은 로그에 남기지 않음).

import { randomUUID } from 'crypto'
import { Resend } from 'resend'
import type { AppLocale } from '@/i18n/localeSwitch'
import { logger } from '@/lib/logger'
import {
  CODE_LENGTH,
  CODE_TTL_MINUTES,
  SEND_TIMEOUT_MS,
  getEmailFrom,
  isSafeHeaderValue,
} from './config'
import { normalizeEmail } from './crypto'

export interface LoginCodeEmail {
  subject: string
  text: string
  html: string
}

const COPY = {
  en: {
    subject: (code: string) => `${code} is your DestinyPal sign-in code`,
    intro: 'Your DestinyPal sign-in code is:',
    howTo: `Enter it on the sign-in screen. It expires in ${CODE_TTL_MINUTES} minutes and can be used once.`,
    ignore: "If you didn't ask for this code, you can ignore this email.",
  },
  ko: {
    subject: (code: string) => `DestinyPal 로그인 코드: ${code}`,
    intro: 'DestinyPal 로그인 코드입니다:',
    howTo: `로그인 화면에 입력해 주세요. ${CODE_TTL_MINUTES}분 뒤에 만료되고 한 번만 쓸 수 있어요.`,
    ignore: '직접 요청하지 않았다면 이 메일은 무시하셔도 됩니다.',
  },
} as const

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isValidCode(code: string): boolean {
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)
}

/** 메일 제목·텍스트·HTML 만들기(순수 함수). */
export function buildLoginCodeEmail(code: string, locale: AppLocale): LoginCodeEmail {
  const c = COPY[locale] ?? COPY.en
  const text = `${c.intro}\n\n${code}\n\n${c.howTo}\n\n${c.ignore}\n`
  const html = [
    '<!doctype html>',
    `<html lang="${locale}"><head><meta charset="utf-8">`,
    '<meta name="viewport" content="width=device-width,initial-scale=1"></head>',
    '<body style="margin:0;padding:24px;background:#ffffff;color:#111827;',
    "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;\">",
    '<div style="max-width:440px;margin:0 auto;">',
    `<p style="font-size:15px;line-height:1.5;margin:0 0 12px;">${escapeHtml(c.intro)}</p>`,
    '<p style="font-size:36px;line-height:1.2;font-weight:700;letter-spacing:8px;margin:0 0 16px;',
    `font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">${escapeHtml(code)}</p>`,
    `<p style="font-size:15px;line-height:1.5;margin:0 0 16px;">${escapeHtml(c.howTo)}</p>`,
    `<p style="font-size:13px;line-height:1.5;color:#6b7280;margin:0;">${escapeHtml(c.ignore)}</p>`,
    '</div></body></html>',
  ].join('')
  return { subject: c.subject(code), text, html }
}

export type SendResult = 'sent' | 'failed'

/**
 * 코드 메일 발송. 성공 'sent', 그 밖(설정 누락·검증 실패·Resend 오류·타임아웃)은 'failed'.
 * throw 하지 않는다. 로그에는 이메일·코드를 남기지 않는다.
 */
export async function sendLoginCodeEmail(params: {
  to: string
  code: string
  locale: AppLocale
}): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = getEmailFrom()
  if (!apiKey || !from) {
    logger.warn('[email-code] send skipped: email sender not configured')
    return 'failed'
  }
  // 단일 수신자·안전한 문자만(정규화 결과와 정확히 같아야 함).
  if (normalizeEmail(params.to) !== params.to || !isValidCode(params.code)) {
    logger.warn('[email-code] send skipped: invalid recipient or code shape')
    return 'failed'
  }
  const message = buildLoginCodeEmail(params.code, params.locale)
  if (!isSafeHeaderValue(message.subject)) return 'failed'

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const resend = new Resend(apiKey)
    const result = await Promise.race([
      resend.emails.send({
        from,
        to: [params.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        // 메일 앱이 코드 메일들을 한 스레드로 묶지 않게(최신 코드가 바로 보이게).
        headers: { 'X-Entity-Ref-ID': randomUUID() },
      }),
      new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), SEND_TIMEOUT_MS)
      }),
    ])
    if (result === 'timeout') {
      logger.warn('[email-code] send timed out', { timeoutMs: SEND_TIMEOUT_MS })
      return 'failed'
    }
    if (result.error) {
      const err = result.error as { name?: string; statusCode?: number | null }
      logger.warn('[email-code] send failed', { name: err.name, statusCode: err.statusCode })
      return 'failed'
    }
    return 'sent'
  } catch (err) {
    logger.warn('[email-code] send threw', { name: err instanceof Error ? err.name : 'unknown' })
    return 'failed'
  } finally {
    if (timer) clearTimeout(timer)
  }
}
