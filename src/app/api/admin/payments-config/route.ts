/**
 * Admin Payments Config Check API (read-only)
 *
 * GET /api/admin/payments-config[?refresh=1]
 *
 * pricing.ts 의 팩마다 STRIPE_PRICE_CREDIT_* env 가 있는지, 그 Stripe Price 의 통화·금액이
 * USD 정가와 맞는지, Checkout 기본 결제수단 설정에서 Apple Pay / Google Pay 가 켜져 있는지를
 * 돌려준다. Stripe 는 prices.retrieve · paymentMethodConfigurations.list 만(읽기 전용) 부르고
 * 결과를 60초 캐시한다. 시크릿 키·전체 Price id 는 내보내지 않는다(모드·끝 8글자만).
 */

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { formatZodErrors } from '@/lib/api/zodValidation'
import { getStripeOrNull } from '@/lib/stripe/client'
import {
  runPaymentsConfigCheck,
  type PaymentsConfigReport,
  type StripeReadOnly,
} from '@/lib/admin/paymentsConfigCheck'

export const dynamic = 'force-dynamic'

const CACHE_MS = 60_000

const querySchema = z.object({ refresh: z.enum(['1']).optional() }).strict()

let cached: { at: number; report: PaymentsConfigReport } | null = null

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const parsed = querySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams))
    if (!parsed.success) {
      return apiError(
        ErrorCodes.VALIDATION_ERROR,
        'refresh must be 1 when given',
        formatZodErrors(parsed.error)
      )
    }
    const nowMs = Date.now()
    if (!parsed.data.refresh && cached && nowMs - cached.at < CACHE_MS) {
      return apiSuccess({ ...cached.report, cached: true } as unknown as Record<string, unknown>)
    }
    try {
      const stripe = getStripeOrNull() as unknown as StripeReadOnly | null
      const report = await runPaymentsConfigCheck({
        env: process.env,
        stripe,
        now: new Date(nowMs),
        onLookupError: (pack, code) =>
          logger.warn('[admin/payments-config] stripe lookup failed', { pack, code }),
      })
      cached = { at: nowMs, report }
      return apiSuccess({ ...report, cached: false } as unknown as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/payments-config] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/payments-config', limit: 10, windowSeconds: 60 })
)
