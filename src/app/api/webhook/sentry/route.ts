// src/app/api/webhook/sentry/route.ts
//
// Sentry 웹훅 → 관리자 폰 알림. 사이트에 처음 보는 오류가 생기면 "새 오류가 생겼어요"만
// 알린다(@/lib/admin/adminAlert: 하루 한 번, 밤에는 미룸). 오류 내용은 알림·우리 로그·바깥
// 어디에도 옮기지 않는다 — Sentry 에서 본다.
//
// 보안: raw body 를 Client Secret 으로 HMAC 검증(skipCsrf — 머신 콜러).
// 멱등: 같은 Sentry 이슈는 7일에 한 번만 센다(Redis dedupe).
// 게이트: 시크릿 미설정이면 조용히 비활성(200, skipped). 알림이 실패해도 200 — 실패한 알림은
// 낮에 도는 작업이 다시 보내므로 Sentry 가 재시도할 필요가 없다.

import { NextRequest, NextResponse } from 'next/server'
import { withApiMiddleware } from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { recordCounter } from '@/lib/metrics/index'
import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import { raiseAdminAlert } from '@/lib/admin/adminAlert'
import {
  isNewSiteError,
  parseSentryIssue,
  sentryClientSecret,
  verifySentrySignature,
} from '@/lib/ops/sentryWebhook'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DEDUPE_TTL_SECONDS = 7 * 24 * 60 * 60
const dedupeKey = (id: string) => `site-error:${id}`

export const POST = withApiMiddleware(
  async (request: NextRequest) => {
    const skip = (skipped: string) => NextResponse.json({ ok: true, skipped })
    if (!sentryClientSecret()) return skip('not_configured')

    const rawBody = await request.text()
    const signature = request.headers.get('sentry-hook-signature')
    if (!verifySentrySignature(rawBody, signature)) {
      recordCounter('site_error.webhook.auth_error', 1)
      return NextResponse.json({ error: 'invalid_signature' }, { status: 401 })
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
    }

    const issue = parseSentryIssue(payload)
    // 이슈가 없는 훅(예: 설치/검증 핑)과 새 오류가 아닌 훅(해결됨·경고) — 정상 200.
    if (!issue) return skip('no_issue')
    if (!isNewSiteError(issue)) return skip('not_new_error')

    const key = dedupeKey(issue.id)
    if (await cacheGet<string>(key)) return skip('duplicate')

    recordCounter('site_error.new', 1, { level: issue.level })
    logger.warn('[webhook/sentry] new site error', { sentryIssue: issue.id, level: issue.level })
    const alert = await raiseAdminAlert('site_error')
    await cacheSet(key, '1', DEDUPE_TTL_SECONDS)
    return NextResponse.json({ ok: true, alert })
  },
  { route: 'webhook/sentry', skipCsrf: true }
)
