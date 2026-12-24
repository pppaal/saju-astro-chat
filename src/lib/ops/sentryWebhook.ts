// src/lib/ops/sentryWebhook.ts
//
// Sentry 웹훅(내부 인티그레이션) 검증 + 페이로드에서 "새 오류인지"만 읽기.
// 오류 제목·위치·링크는 읽지 않는다 — 알림에도 우리 로그에도 옮기지 않는다(Sentry 에서 본다).
//
// 서명: Sentry 내부 인티그레이션은 raw body 를 Client Secret 으로 HMAC-SHA256
// 한 hex 를 'sentry-hook-signature' 헤더로 보낸다. SENTRY_CLIENT_SECRET 으로
// 타이밍-세이프 비교한다(미설정이면 검증 불가 → 호출부가 비활성 처리).

import { createHmac } from 'crypto'
import { timingSafeCompare } from '@/lib/security/timingSafe'

export function sentryClientSecret(): string | null {
  return (process.env.SENTRY_CLIENT_SECRET || '').trim() || null
}

/** raw body 와 헤더 서명을 Client Secret 으로 검증. */
export function verifySentrySignature(rawBody: string, signature: string | null): boolean {
  const secret = sentryClientSecret()
  if (!secret || !signature) return false
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')
  return timingSafeCompare(signature, expected)
}

export interface SentryIssueSummary {
  /** 멱등 키 — 같은 Sentry 이슈는 한 번만 알린다. */
  id: string
  level: string
  action: string
}

/** 이미 아는 오류를 정리했다는 훅 — 새 오류가 아니다. */
const SETTLED_ACTIONS = new Set(['resolved', 'assigned', 'archived', 'ignored'])
const ERROR_LEVELS = new Set(['error', 'fatal'])

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : null

/**
 * Sentry 웹훅 페이로드에서 이슈 번호·심각도를 뽑는다. issue-alert(data.event)와
 * issue 훅(data.issue) 형태를 모두 관대하게 처리한다. 번호가 없으면 null.
 */
export function parseSentryIssue(payload: unknown): SentryIssueSummary | null {
  const root = obj(payload)
  const data = obj(root?.data)
  const issue = obj(data?.issue)
  const event = obj(data?.event)
  const id = issue
    ? str(issue.id) || str(issue.shortId)
    : str(event?.issue_id) || str(event?.event_id)
  if (!id) return null
  return { id, level: str((issue ?? event)?.level) || 'error', action: str(root?.action) }
}

/** 관리자에게 알릴 새 오류인지 — 정리된 이슈와 경고·안내 수준은 아니다. */
export function isNewSiteError({ level, action }: SentryIssueSummary): boolean {
  return ERROR_LEVELS.has(level) && !SETTLED_ACTIONS.has(action)
}
