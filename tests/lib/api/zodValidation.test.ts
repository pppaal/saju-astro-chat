/**
 * Zod Validation Tests
 * API 입력 검증 스키마 테스트
 */

import { describe, it, expect } from 'vitest'
import {
  dateSchema,
  timeSchema,
  timezoneSchema,
  latitudeSchema,
  longitudeSchema,
  genderSchema,
  localeSchema,
  astrologyRequestSchema,
} from '@/lib/api/zodValidation'

describe('ZodValidation', () => {
  describe('dateSchema', () => {
    it('should accept valid date format YYYY-MM-DD', () => {
      expect(dateSchema.safeParse('2024-06-15').success).toBe(true)
      expect(dateSchema.safeParse('1990-01-01').success).toBe(true)
      expect(dateSchema.safeParse('2023-12-31').success).toBe(true)
    })

    it('should reject invalid date format', () => {
      expect(dateSchema.safeParse('06-15-2024').success).toBe(false)
      expect(dateSchema.safeParse('2024/06/15').success).toBe(false)
      expect(dateSchema.safeParse('20240615').success).toBe(false)
    })

    it('should reject invalid month values', () => {
      expect(dateSchema.safeParse('2024-00-15').success).toBe(false)
      expect(dateSchema.safeParse('2024-13-15').success).toBe(false)
    })

    it('should reject invalid day values', () => {
      expect(dateSchema.safeParse('2024-06-00').success).toBe(false)
      expect(dateSchema.safeParse('2024-06-32').success).toBe(false)
    })

    it('should reject impossible dates like Feb 30', () => {
      expect(dateSchema.safeParse('2024-02-30').success).toBe(false)
      expect(dateSchema.safeParse('2023-02-29').success).toBe(false) // Non-leap year
    })

    it('should accept Feb 29 on leap years', () => {
      expect(dateSchema.safeParse('2024-02-29').success).toBe(true)
      expect(dateSchema.safeParse('2000-02-29').success).toBe(true)
    })
  })

  describe('timeSchema', () => {
    it('should accept valid 24-hour time format', () => {
      expect(timeSchema.safeParse('00:00').success).toBe(true)
      expect(timeSchema.safeParse('12:30').success).toBe(true)
      expect(timeSchema.safeParse('23:59').success).toBe(true)
    })

    it('should accept valid 12-hour time format with AM/PM', () => {
      expect(timeSchema.safeParse('10:30 AM').success).toBe(true)
      expect(timeSchema.safeParse('12:00 PM').success).toBe(true)
      expect(timeSchema.safeParse('11:59PM').success).toBe(true)
    })

    it('should reject invalid time format', () => {
      expect(timeSchema.safeParse('24:00').success).toBe(false)
      expect(timeSchema.safeParse('12:60').success).toBe(false)
      expect(timeSchema.safeParse('1230').success).toBe(false)
    })

    it('should accept single digit hour', () => {
      expect(timeSchema.safeParse('9:30').success).toBe(true)
      expect(timeSchema.safeParse('5:00 AM').success).toBe(true)
    })
  })

  describe('timezoneSchema', () => {
    it('should accept valid timezone strings', () => {
      expect(timezoneSchema.safeParse('Asia/Seoul').success).toBe(true)
      expect(timezoneSchema.safeParse('America/New_York').success).toBe(true)
      expect(timezoneSchema.safeParse('UTC').success).toBe(true)
    })

    it('should reject empty timezone', () => {
      expect(timezoneSchema.safeParse('').success).toBe(false)
    })

    it('should reject timezone with invalid characters', () => {
      expect(timezoneSchema.safeParse('Asia/Seoul!').success).toBe(false)
      expect(timezoneSchema.safeParse('Asia Seoul').success).toBe(false)
    })
  })

  describe('latitudeSchema', () => {
    it('should accept valid latitude values', () => {
      expect(latitudeSchema.safeParse(0).success).toBe(true)
      expect(latitudeSchema.safeParse(37.5665).success).toBe(true)
      expect(latitudeSchema.safeParse(-33.8688).success).toBe(true)
      expect(latitudeSchema.safeParse(90).success).toBe(true)
      expect(latitudeSchema.safeParse(-90).success).toBe(true)
    })

    it('should reject out of range latitude', () => {
      expect(latitudeSchema.safeParse(91).success).toBe(false)
      expect(latitudeSchema.safeParse(-91).success).toBe(false)
    })
  })

  describe('longitudeSchema', () => {
    it('should accept valid longitude values', () => {
      expect(longitudeSchema.safeParse(0).success).toBe(true)
      expect(longitudeSchema.safeParse(126.978).success).toBe(true)
      expect(longitudeSchema.safeParse(-122.4194).success).toBe(true)
      expect(longitudeSchema.safeParse(180).success).toBe(true)
      expect(longitudeSchema.safeParse(-180).success).toBe(true)
    })

    it('should reject out of range longitude', () => {
      expect(longitudeSchema.safeParse(181).success).toBe(false)
      expect(longitudeSchema.safeParse(-181).success).toBe(false)
    })
  })

  describe('genderSchema', () => {
    it('should accept valid gender values', () => {
      expect(genderSchema.safeParse('Male').success).toBe(true)
      expect(genderSchema.safeParse('Female').success).toBe(true)
      expect(genderSchema.safeParse('Other').success).toBe(true)
      expect(genderSchema.safeParse('male').success).toBe(true)
      expect(genderSchema.safeParse('female').success).toBe(true)
      const mResult = genderSchema.safeParse('M')
      const fResult = genderSchema.safeParse('F')
      expect(mResult.success).toBe(true)
      expect(fResult.success).toBe(true)
      if (mResult.success) {
        expect(mResult.data).toBe('male')
      }
      if (fResult.success) {
        expect(fResult.data).toBe('female')
      }
    })

    it('should reject invalid gender values', () => {
      expect(genderSchema.safeParse('x').success).toBe(false)
      expect(genderSchema.safeParse('unknown').success).toBe(false)
      expect(genderSchema.safeParse('').success).toBe(false)
      expect(genderSchema.safeParse('0').success).toBe(false)
    })
  })

  describe('localeSchema', () => {
    it('should accept supported locales', () => {
      expect(localeSchema.safeParse('ko').success).toBe(true)
      expect(localeSchema.safeParse('en').success).toBe(true)
    })

    it('should reject unsupported locales', () => {
      expect(localeSchema.safeParse('kr').success).toBe(false)
      expect(localeSchema.safeParse('us').success).toBe(false)
      // ja/zh no longer supported (en/ko-only app)
      expect(localeSchema.safeParse('ja').success).toBe(false)
      expect(localeSchema.safeParse('zh').success).toBe(false)
    })
  })

  describe('astrologyRequestSchema', () => {
    const validRequest = {
      date: '2024-06-15',
      time: '10:30',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    }

    it('should accept valid astrology request', () => {
      expect(astrologyRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept string latitude/longitude and transform', () => {
      const stringCoords = {
        ...validRequest,
        latitude: '37.5665',
        longitude: '126.978',
      }
      const result = astrologyRequestSchema.safeParse(stringCoords)
      expect(result.success).toBe(true)
      if (result.success) {
        expect(typeof result.data.latitude).toBe('number')
        expect(typeof result.data.longitude).toBe('number')
      }
    })

    it('should accept optional locale', () => {
      const withLocale = { ...validRequest, locale: 'ko' }
      expect(astrologyRequestSchema.safeParse(withLocale).success).toBe(true)
    })
  })

  // dreamAnalysisSchema removed from src (dream service deprecated).

  // iChingRequestSchema removed from src.

  // paginationParamsSchema removed from src.
})
