/**
 * Payment, Credits & Stripe Schemas
 */

import { z } from 'zod'

// ============ Payment & Checkout Schemas ============

export const creditPackKeySchema = z.enum([
  'starter',
  'mini',
  'standard',
  'plus',
  'mega',
  'ultimate',
])

// 크레딧 전용 — 구독 결제는 폐지됐고 일회성 크레딧팩만 결제한다.
export const checkoutRequestSchema = z.object({
  creditPack: creditPackKeySchema,
})

// ============ Credits Schemas ============

export const creditTypeSchema = z.enum(['reading', 'compatibility', 'followUp'])

export const featureTypeSchema = z.enum([
  'advancedAstrology',
  'counselor',
  'dreamAnalysis',
  'compatibility',
  'calendar',
  'pastLife',
  'lifeReading',
])

export const creditCheckRequestSchema = z.object({
  type: creditTypeSchema.optional(),
  amount: z.number().int().min(1).max(1000).optional(),
  feature: featureTypeSchema.optional(),
})
