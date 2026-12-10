/**
 * POST /api/auth/email-code/request  { email }
 *
 * 이메일 6자리 로그인 코드 요청. AUTH_EMAIL_CODE=on + RESEND_API_KEY + AUTH_EMAIL_FROM 일
 * 때만 살아 있고, 꺼져 있으면 404. 확인(로그인)은 Auth.js Credentials provider
 * 'email-code' (POST /api/auth/callback/email-code) 가 한다.
 *
 * 계정 존재 여부를 드러내지 않는다 — 형식이 맞는 이메일이면 계정이 있든 없든, 이메일·
 * 받은편지함·30초·사이트 전체 발송 한도에 걸리든, 메일 발송이 실패하든 항상 같은 성공 응답.
 * 형식이 틀린 이메일만 422, IP 한도만 429(rate_limited) — IP 한도는 계정·이메일과 무관해
 * 알려도 열거 통로가 아니고, 알리지 않으면 공유 IP(통신사 CGNAT·학교 와이파이) 사용자가 오지
 * 않을 코드를 기다린다. CSRF(Origin 검사)는 withApiMiddleware 가, 한도는 requestLoginCode 가
 * 맡는다(한도에 걸려도 일반 응답을 줘야 해서 미들웨어 한도 대신).
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  apiError,
  apiSuccess,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { enabledLocale } from '@/i18n/localeSwitch'
import {
  CODE_TTL_MINUTES,
  RESEND_COOLDOWN_SECONDS,
  getAuthSecret,
  isEmailCodeLoginEnabled,
} from '@/lib/auth/emailCode/config'
import { normalizeEmail } from '@/lib/auth/emailCode/crypto'
import { requestLoginCode } from '@/lib/auth/emailCode/requestCode'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const ROUTE = '/api/auth/email-code/request'

const requestSchema = z.object({ email: z.string().max(320) })

const GENERIC_RESPONSE = {
  ok: true,
  cooldownSeconds: RESEND_COOLDOWN_SECONDS,
  expiresInMinutes: CODE_TTL_MINUTES,
}

const handler = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    const raw = await req.json().catch(() => null)
    const parsed = requestSchema.safeParse(raw)
    const email = parsed.success ? normalizeEmail(parsed.data.email) : null
    if (!email) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_email')
    }
    const secret = getAuthSecret()
    if (!secret) {
      return apiError(ErrorCodes.NOT_FOUND, 'not_found')
    }

    const result = await requestLoginCode({
      email,
      ip: context.ip,
      locale: enabledLocale(context.locale),
      secret,
    })
    if (result === 'limited_ip') {
      return apiError(ErrorCodes.RATE_LIMITED, 'rate_limited')
    }
    return apiSuccess(GENERIC_RESPONSE)
  },
  { route: ROUTE, maxBodyBytes: 2048 }
)

export const POST = async (req: NextRequest, ...args: unknown[]): Promise<NextResponse> => {
  // 기능이 꺼져 있으면 라우트 자체가 없는 것처럼(CSRF·본문 검사 전에).
  if (!isEmailCodeLoginEnabled()) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  return handler(req, ...args)
}
