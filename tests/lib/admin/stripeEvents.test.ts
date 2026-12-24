/**
 * 웹훅 모니터 분류 — 처리 대상 타입 목록이 실제 웹훅 switch 와 같아야 한다.
 * (웹훅 라우트는 돈 경로라 이 상수를 import 하지 않으므로 소스를 읽어 대조한다.)
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  HANDLED_STRIPE_EVENT_TYPES,
  classifyFailure,
  explainWebhookError,
  isDisputeEventType,
  STUCK_AFTER_MS,
} from '@/lib/admin/stripeEvents'

describe('stripeEvents', () => {
  it('lists exactly the event types the Stripe webhook switch handles', () => {
    const src = readFileSync(
      path.join(process.cwd(), 'src/app/api/webhook/stripe/route.ts'),
      'utf8'
    )
    const cases = Array.from(src.matchAll(/case '([a-z_.]+)':/g)).map((m) => m[1])
    expect(new Set(cases)).toEqual(new Set(HANDLED_STRIPE_EVENT_TYPES))
  })

  it('classifies failure rows by error and age', () => {
    const now = new Date('2026-12-09T12:00:00Z')
    expect(classifyFailure({ errorMsg: 'boom', processedAt: now }, now)).toBe('failed')
    expect(
      classifyFailure({ errorMsg: null, processedAt: new Date(now.getTime() - 60_000) }, now)
    ).toBe('processing')
    expect(
      classifyFailure(
        { errorMsg: null, processedAt: new Date(now.getTime() - STUCK_AFTER_MS - 1) },
        now
      )
    ).toBe('stuck')
  })

  it('explains common Prisma errors in plain Korean and leaves unknown ones alone', () => {
    expect(explainWebhookError("P1001: Can't reach database server")).toContain('연결되지 않았어요')
    expect(
      explainWebhookError('P2024: Timed out fetching a new connection from the connection pool')
    ).toContain('너무 바빴어요')
    // 화면에 그대로 나오는 문장이다 — 짧은 기술 말이 아니라 끝까지 쓴 한국어여야 한다.
    for (const raw of [
      "P1001: Can't reach database server",
      'connection pool',
      'P2034: write conflict',
      'Request timed out',
      'bad metadata',
    ]) {
      expect(explainWebhookError(raw), raw).toMatch(/요\.$/)
      expect(explainWebhookError(raw), raw).not.toMatch(/DB|메타데이터|장애/)
    }
    expect(explainWebhookError('something odd')).toBeNull()
    expect(explainWebhookError(null)).toBeNull()
  })

  it('flags dispute events', () => {
    expect(isDisputeEventType('charge.dispute.created')).toBe(true)
    expect(isDisputeEventType('charge.refunded')).toBe(false)
  })
})
