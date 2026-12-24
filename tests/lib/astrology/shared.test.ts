import { isSwissEphError, findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import type { House } from '@/lib/astrology/foundation/types'

// Note: getPlanetList, natalToJD, jdToISO, isoToJD, getSwissEphFlags require actual Swiss Ephemeris
// which is server-only and cannot be tested in jsdom environment.
// These tests focus on pure functions that don't require Swiss Ephemeris.

describe('astrology shared utilities', () => {
  describe('isSwissEphError', () => {
    it('returns true for objects with error property', () => {
      expect(isSwissEphError({ error: 'Some error' })).toBe(true)
    })

    it('returns false for objects without error property', () => {
      expect(isSwissEphError({ data: 'some data' })).toBe(false)
      expect(isSwissEphError({ julianDayUT: 2460000 })).toBe(false)
    })

    it('returns false for non-objects', () => {
      expect(isSwissEphError(null)).toBe(false)
      expect(isSwissEphError(undefined)).toBe(false)
      expect(isSwissEphError('string')).toBe(false)
      expect(isSwissEphError(123)).toBe(false)
    })

    it('returns false for arrays', () => {
      expect(isSwissEphError([1, 2, 3])).toBe(false)
    })
  })

  describe('findHouseForLongitude', () => {
    // Mock houses with 30-degree equal houses starting at 0 degrees Aries
    const equalHouses: House[] = [
      { house: 1, cusp: 0, sign: 'Aries', degree: 0, minute: 0 },
      { house: 2, cusp: 30, sign: 'Taurus', degree: 0, minute: 0 },
      { house: 3, cusp: 60, sign: 'Gemini', degree: 0, minute: 0 },
      { house: 4, cusp: 90, sign: 'Cancer', degree: 0, minute: 0 },
      { house: 5, cusp: 120, sign: 'Leo', degree: 0, minute: 0 },
      { house: 6, cusp: 150, sign: 'Virgo', degree: 0, minute: 0 },
      { house: 7, cusp: 180, sign: 'Libra', degree: 0, minute: 0 },
      { house: 8, cusp: 210, sign: 'Scorpio', degree: 0, minute: 0 },
      { house: 9, cusp: 240, sign: 'Sagittarius', degree: 0, minute: 0 },
      { house: 10, cusp: 270, sign: 'Capricorn', degree: 0, minute: 0 },
      { house: 11, cusp: 300, sign: 'Aquarius', degree: 0, minute: 0 },
      { house: 12, cusp: 330, sign: 'Pisces', degree: 0, minute: 0 },
    ]

    it('finds house 1 for longitude at 0 degrees', () => {
      expect(findHouseForLongitude(0, equalHouses)).toBe(1)
    })

    it('finds house 1 for longitude at 15 degrees', () => {
      expect(findHouseForLongitude(15, equalHouses)).toBe(1)
    })

    it('finds house 2 for longitude at 30 degrees', () => {
      expect(findHouseForLongitude(30, equalHouses)).toBe(2)
    })

    it('finds house 7 for longitude at 180 degrees', () => {
      expect(findHouseForLongitude(180, equalHouses)).toBe(7)
    })

    it('finds house 12 for longitude at 345 degrees', () => {
      expect(findHouseForLongitude(345, equalHouses)).toBe(12)
    })

    it('handles longitude at house cusp boundaries', () => {
      // At exactly 30 degrees, should be in house 2
      expect(findHouseForLongitude(30, equalHouses)).toBe(2)
      // Just before 30, should be in house 1
      expect(findHouseForLongitude(29.99, equalHouses)).toBe(1)
    })

    it('normalizes longitude over 360', () => {
      expect(findHouseForLongitude(375, equalHouses)).toBe(1) // 375 - 360 = 15
      expect(findHouseForLongitude(390, equalHouses)).toBe(2) // 390 - 360 = 30
    })

    it('handles negative longitude', () => {
      expect(findHouseForLongitude(-15, equalHouses)).toBe(12) // -15 + 360 = 345
    })

    // Test with offset houses (ASC not at 0 degrees)
    it('works with offset house cusps', () => {
      const offsetHouses: House[] = [
        { house: 1, cusp: 15, sign: 'Aries', degree: 15, minute: 0 },
        { house: 2, cusp: 45, sign: 'Taurus', degree: 15, minute: 0 },
        { house: 3, cusp: 75, sign: 'Gemini', degree: 15, minute: 0 },
        { house: 4, cusp: 105, sign: 'Cancer', degree: 15, minute: 0 },
        { house: 5, cusp: 135, sign: 'Leo', degree: 15, minute: 0 },
        { house: 6, cusp: 165, sign: 'Virgo', degree: 15, minute: 0 },
        { house: 7, cusp: 195, sign: 'Libra', degree: 15, minute: 0 },
        { house: 8, cusp: 225, sign: 'Scorpio', degree: 15, minute: 0 },
        { house: 9, cusp: 255, sign: 'Sagittarius', degree: 15, minute: 0 },
        { house: 10, cusp: 285, sign: 'Capricorn', degree: 15, minute: 0 },
        { house: 11, cusp: 315, sign: 'Aquarius', degree: 15, minute: 0 },
        { house: 12, cusp: 345, sign: 'Pisces', degree: 15, minute: 0 },
      ]

      expect(findHouseForLongitude(0, offsetHouses)).toBe(12) // 0 is before house 1 cusp at 15
      expect(findHouseForLongitude(20, offsetHouses)).toBe(1) // 20 is in house 1 (15-45)
      expect(findHouseForLongitude(50, offsetHouses)).toBe(2) // 50 is in house 2 (45-75)
    })
  })
})
