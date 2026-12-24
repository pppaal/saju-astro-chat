/**
 * Astro Domain Schema Tests
 * Comprehensive testing for domains/astro-domain.ts validation schemas
 */
import { describe, it, expect } from 'vitest'
import {
  zodiacSignSchema,
  aspectTypeSchema,
  astroElementSchema,
  planetHousesSchema,
  planetSignsSchema,
  transitAspectSchema,
  astroChatContextSchema,
} from '@/lib/api/zodValidation/domains/astro-domain'

describe('Core Enum Schema Tests', () => {
  describe('zodiacSignSchema', () => {
    it('should accept all zodiac signs', () => {
      const signs = [
        'Aries',
        'Taurus',
        'Gemini',
        'Cancer',
        'Leo',
        'Virgo',
        'Libra',
        'Scorpio',
        'Sagittarius',
        'Capricorn',
        'Aquarius',
        'Pisces',
      ]
      signs.forEach((sign) => {
        expect(zodiacSignSchema.safeParse(sign).success).toBe(true)
      })
    })

    it('should reject invalid signs', () => {
      expect(zodiacSignSchema.safeParse('aries').success).toBe(false)
      expect(zodiacSignSchema.safeParse('Ophiuchus').success).toBe(false)
    })
  })

  describe('aspectTypeSchema', () => {
    it('should accept all aspect types', () => {
      const aspects = [
        'conjunction',
        'sextile',
        'square',
        'trine',
        'opposition',
        'semisextile',
        'quincunx',
        'quintile',
        'biquintile',
      ]
      aspects.forEach((aspect) => {
        expect(aspectTypeSchema.safeParse(aspect).success).toBe(true)
      })
    })
  })

  describe('astroElementSchema', () => {
    it('should accept all elements', () => {
      const elements = ['fire', 'earth', 'air', 'water']
      elements.forEach((element) => {
        expect(astroElementSchema.safeParse(element).success).toBe(true)
      })
    })
  })
})

describe('Aspect Schema Tests', () => {
  describe('transitAspectSchema', () => {
    it('should accept valid transit', () => {
      expect(
        transitAspectSchema.safeParse({
          transitPlanet: 'Saturn',
          natalPlanet: 'Sun',
          aspectType: 'conjunction',
          orb: 2.5,
        }).success
      ).toBe(true)
    })

    it('should accept all optional fields', () => {
      expect(
        transitAspectSchema.safeParse({
          transitPlanet: 'Jupiter',
          natalPlanet: 'Moon',
          aspectType: 'trine',
          orb: 4,
          applying: false,
          exactDate: '2024-06-20',
          significance: 'major',
        }).success
      ).toBe(true)
    })

    it('should accept all significance levels', () => {
      const levels = ['major', 'minor', 'background']
      levels.forEach((level) => {
        expect(
          transitAspectSchema.safeParse({
            transitPlanet: 'Mars',
            natalPlanet: 'Venus',
            aspectType: 'sextile',
            orb: 3,
            significance: level,
          }).success
        ).toBe(true)
      })
    })
  })
})

describe('Position Record Schema Tests', () => {
  describe('planetHousesSchema', () => {
    it('should accept valid planet houses', () => {
      expect(
        planetHousesSchema.safeParse({
          Sun: 10,
          Moon: 4,
          Mercury: 10,
          Venus: 11,
        }).success
      ).toBe(true)
    })

    it('should reject invalid house number', () => {
      expect(
        planetHousesSchema.safeParse({
          Sun: 0,
        }).success
      ).toBe(false)

      expect(
        planetHousesSchema.safeParse({
          Sun: 13,
        }).success
      ).toBe(false)
    })
  })

  describe('planetSignsSchema', () => {
    it('should accept valid planet signs', () => {
      expect(
        planetSignsSchema.safeParse({
          Sun: 'Aries',
          Moon: 'Cancer',
          Mercury: 'Gemini',
        }).success
      ).toBe(true)
    })
  })
})

describe('Chat Context Schema Tests', () => {
  describe('astroChatContextSchema', () => {
    it('should accept valid chat context', () => {
      expect(
        astroChatContextSchema.safeParse({
          sunSign: 'Aries',
          moonSign: 'Cancer',
          ascendant: 'Leo',
        }).success
      ).toBe(true)
    })

    it('should accept full context', () => {
      expect(
        astroChatContextSchema.safeParse({
          sunSign: 'Aries',
          moonSign: 'Cancer',
          ascendant: 'Leo',
          sunLongitude: 15.5,
          moonLongitude: 90.25,
          dominantElement: 'fire',
          planetHouses: { Sun: 10, Moon: 4 },
          planetSigns: { Sun: 'Aries', Moon: 'Cancer' },
          activeTransits: [],
        }).success
      ).toBe(true)
    })

    it('should accept minimal context', () => {
      expect(
        astroChatContextSchema.safeParse({
          sunSign: 'Leo',
        }).success
      ).toBe(true)
    })
  })
})
