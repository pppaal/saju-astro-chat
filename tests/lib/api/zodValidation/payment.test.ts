/**
 * Payment Schema Tests
 * Comprehensive testing for payment.ts validation schemas
 */
import { describe, it, expect } from 'vitest'
import {
  creditPackKeySchema,
  checkoutRequestSchema,
  creditTypeSchema,
  featureTypeSchema,
  creditCheckRequestSchema,
} from '@/lib/api/zodValidation/payment'

describe('Payment Schema Tests', () => {
  describe('creditPackKeySchema', () => {
    it('should accept all credit pack keys', () => {
      const packs = ['mini', 'standard', 'plus', 'mega', 'ultimate']
      packs.forEach((pack) => {
        expect(creditPackKeySchema.safeParse(pack).success).toBe(true)
      })
    })

    it('should reject invalid credit pack keys', () => {
      expect(creditPackKeySchema.safeParse('small').success).toBe(false)
      expect(creditPackKeySchema.safeParse('large').success).toBe(false)
    })
  })
})

describe('Checkout Schema Tests', () => {
  describe('checkoutRequestSchema', () => {
    it('should accept credit pack checkout', () => {
      expect(
        checkoutRequestSchema.safeParse({
          creditPack: 'standard',
        }).success
      ).toBe(true)
    })

    it('should reject missing creditPack', () => {
      expect(checkoutRequestSchema.safeParse({}).success).toBe(false)
    })

    it('should accept all credit pack options', () => {
      const packs = ['mini', 'standard', 'plus', 'mega', 'ultimate']
      packs.forEach((pack) => {
        expect(checkoutRequestSchema.safeParse({ creditPack: pack }).success).toBe(true)
      })
    })
  })
})

describe('Credit Schema Tests', () => {
  describe('creditTypeSchema', () => {
    it('should accept valid credit types', () => {
      expect(creditTypeSchema.safeParse('reading').success).toBe(true)
      expect(creditTypeSchema.safeParse('compatibility').success).toBe(true)
      expect(creditTypeSchema.safeParse('followUp').success).toBe(true)
    })

    it('should reject invalid credit types', () => {
      expect(creditTypeSchema.safeParse('premium').success).toBe(false)
      expect(creditTypeSchema.safeParse('basic').success).toBe(false)
    })
  })

  describe('featureTypeSchema', () => {
    it('should accept all feature types', () => {
      const features = [
        'advancedAstrology',
        'counselor',
        'dreamAnalysis',
        'compatibility',
        'calendar',
        'pastLife',
        'lifeReading',
      ]
      features.forEach((feature) => {
        expect(featureTypeSchema.safeParse(feature).success).toBe(true)
      })
    })

    it('should reject invalid feature types', () => {
      expect(featureTypeSchema.safeParse('basic').success).toBe(false)
      expect(featureTypeSchema.safeParse('tarot').success).toBe(false)
    })
  })

  describe('creditCheckRequestSchema', () => {
    it('should accept empty request', () => {
      expect(creditCheckRequestSchema.safeParse({}).success).toBe(true)
    })

    it('should accept with credit type', () => {
      expect(
        creditCheckRequestSchema.safeParse({
          type: 'reading',
        }).success
      ).toBe(true)
    })

    it('should accept with amount', () => {
      expect(
        creditCheckRequestSchema.safeParse({
          amount: 5,
        }).success
      ).toBe(true)
    })

    it('should accept with feature', () => {
      expect(
        creditCheckRequestSchema.safeParse({
          feature: 'counselor',
        }).success
      ).toBe(true)
    })

    it('should accept combined fields', () => {
      expect(
        creditCheckRequestSchema.safeParse({
          type: 'reading',
          amount: 10,
          feature: 'dreamAnalysis',
        }).success
      ).toBe(true)
    })

    it('should reject invalid amount', () => {
      expect(creditCheckRequestSchema.safeParse({ amount: 0 }).success).toBe(false)
      expect(creditCheckRequestSchema.safeParse({ amount: 1001 }).success).toBe(false)
    })
  })
})
