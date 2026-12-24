import { describe, it, expect } from 'vitest'
import {
  SolarReturnRequestSchema,
  LunarReturnRequestSchema,
  FixedStarsRequestSchema,
  EclipsesRequestSchema,
  ProgressionsRequestSchema,
} from '@/lib/api/astrology-validation'

/**
 * Zod schema validation for astrology API routes.
 * Tests valid inputs (defaults applied) and invalid inputs (rejection branches).
 * Only the exported schemas are reachable; internal helpers are not exported.
 */

const validBirth = {
  date: '1990-05-15',
  time: '14:30',
  latitude: 37.5665,
  longitude: 126.978,
  timeZone: 'Asia/Seoul',
}

describe('api/astrology-validation', () => {
  describe('SolarReturnRequestSchema', () => {
    it('accepts valid data with optional year', () => {
      const r = SolarReturnRequestSchema.safeParse({ ...validBirth, year: 2025 })
      expect(r.success).toBe(true)
      if (r.success) {
        expect(r.data.year).toBe(2025)
        expect(r.data.includeAspects).toBe(true) // inherited default
      }
    })

    it('accepts data without year', () => {
      expect(SolarReturnRequestSchema.safeParse(validBirth).success).toBe(true)
    })

    it('rejects a non-integer year', () => {
      expect(SolarReturnRequestSchema.safeParse({ ...validBirth, year: 2025.5 }).success).toBe(
        false
      )
    })
  })

  describe('LunarReturnRequestSchema', () => {
    it('accepts valid data with year and month', () => {
      const r = LunarReturnRequestSchema.safeParse({ ...validBirth, year: 2025, month: 6 })
      expect(r.success).toBe(true)
      if (r.success) expect(r.data.month).toBe(6)
    })

    it('rejects month out of range', () => {
      expect(LunarReturnRequestSchema.safeParse({ ...validBirth, month: 0 }).success).toBe(false)
      expect(LunarReturnRequestSchema.safeParse({ ...validBirth, month: 13 }).success).toBe(false)
    })

    it('accepts boundary months 1 and 12', () => {
      expect(LunarReturnRequestSchema.safeParse({ ...validBirth, month: 1 }).success).toBe(true)
      expect(LunarReturnRequestSchema.safeParse({ ...validBirth, month: 12 }).success).toBe(true)
    })
  })

  describe('FixedStarsRequestSchema', () => {
    it('defaults orb to 1.0', () => {
      const r = FixedStarsRequestSchema.safeParse(validBirth)
      expect(r.success).toBe(true)
      if (r.success) expect(r.data.orb).toBe(1.0)
    })

    it('rejects an orb above 5', () => {
      expect(FixedStarsRequestSchema.safeParse({ ...validBirth, orb: 6 }).success).toBe(false)
    })
  })

  describe('EclipsesRequestSchema', () => {
    it('defaults orb to 3.0 and allows up to 10', () => {
      const r = EclipsesRequestSchema.safeParse(validBirth)
      expect(r.success).toBe(true)
      if (r.success) expect(r.data.orb).toBe(3.0)
      expect(EclipsesRequestSchema.safeParse({ ...validBirth, orb: 10 }).success).toBe(true)
    })

    it('rejects an orb above 10', () => {
      expect(EclipsesRequestSchema.safeParse({ ...validBirth, orb: 10.5 }).success).toBe(false)
    })
  })

  describe('ProgressionsRequestSchema', () => {
    it('accepts an optional valid targetDate', () => {
      const r = ProgressionsRequestSchema.safeParse({ ...validBirth, targetDate: '2025-01-01' })
      expect(r.success).toBe(true)
      if (r.success) expect(r.data.targetDate).toBe('2025-01-01')
    })

    it('accepts data without targetDate', () => {
      expect(ProgressionsRequestSchema.safeParse(validBirth).success).toBe(true)
    })

    it('rejects a malformed targetDate', () => {
      expect(
        ProgressionsRequestSchema.safeParse({ ...validBirth, targetDate: '01-01-2025' }).success
      ).toBe(false)
    })

    it('rejects an impossible calendar targetDate (2025-13-40)', () => {
      expect(
        ProgressionsRequestSchema.safeParse({ ...validBirth, targetDate: '2025-13-40' }).success
      ).toBe(false)
    })

    it('accepts a future targetDate (transits/progressions may target the future)', () => {
      expect(
        ProgressionsRequestSchema.safeParse({ ...validBirth, targetDate: '2099-01-01' }).success
      ).toBe(true)
    })
  })
})
