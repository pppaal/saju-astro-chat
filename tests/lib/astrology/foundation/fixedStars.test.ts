// @vitest-environment node
// tests/lib/astrology/foundation/fixedStars.test.ts
import { describe, it, expect } from 'vitest'
import {
  correctForPrecession,
  findFixedStarConjunctions,
  getAllFixedStars,
} from '../../../../src/lib/astrology/foundation/fixedStars'
import type { Chart } from '../../../../src/lib/astrology/foundation/types'

// Helper to create a mock chart
function createMockChart(overrides?: Partial<Chart>): Chart {
  return {
    planets: [
      {
        name: 'Sun',
        longitude: 149.83,
        sign: 'Leo',
        degree: 29,
        minute: 50,
        formatted: "29°50' Leo",
        house: 5,
      },
      {
        name: 'Moon',
        longitude: 104.08,
        sign: 'Cancer',
        degree: 14,
        minute: 5,
        formatted: "14°05' Cancer",
        house: 3,
      },
      {
        name: 'Mercury',
        longitude: 76.83,
        sign: 'Gemini',
        degree: 16,
        minute: 50,
        formatted: "16°50' Gemini",
        house: 2,
      },
      {
        name: 'Venus',
        longitude: 203.83,
        sign: 'Libra',
        degree: 23,
        minute: 50,
        formatted: "23°50' Libra",
        house: 7,
      },
      {
        name: 'Mars',
        longitude: 56.17,
        sign: 'Taurus',
        degree: 26,
        minute: 10,
        formatted: "26°10' Taurus",
        house: 1,
      },
      {
        name: 'Jupiter',
        longitude: 249.77,
        sign: 'Sagittarius',
        degree: 9,
        minute: 46,
        formatted: "9°46' Sagittarius",
        house: 9,
      },
      {
        name: 'Saturn',
        longitude: 285.32,
        sign: 'Capricorn',
        degree: 15,
        minute: 19,
        formatted: "15°19' Capricorn",
        house: 10,
      },
      {
        name: 'Uranus',
        longitude: 301.78,
        sign: 'Aquarius',
        degree: 1,
        minute: 47,
        formatted: "1°47' Aquarius",
        house: 11,
      },
      {
        name: 'Neptune',
        longitude: 333.87,
        sign: 'Pisces',
        degree: 3,
        minute: 52,
        formatted: "3°52' Pisces",
        house: 12,
      },
      {
        name: 'Pluto',
        longitude: 204.14,
        sign: 'Libra',
        degree: 24,
        minute: 14,
        formatted: "24°14' Libra",
        house: 7,
      },
      {
        name: 'True Node',
        longitude: 100.0,
        sign: 'Cancer',
        degree: 10,
        minute: 0,
        formatted: "10°00' Cancer",
        house: 3,
      },
    ],
    ascendant: {
      name: 'Ascendant',
      longitude: 30.0,
      sign: 'Aries',
      degree: 0,
      minute: 0,
      formatted: "0°00' Aries",
      house: 1,
    },
    mc: {
      name: 'MC',
      longitude: 120.0,
      sign: 'Cancer',
      degree: 0,
      minute: 0,
      formatted: "0°00' Cancer",
      house: 10,
    },
    houses: Array.from({ length: 12 }, (_, i) => ({
      index: i + 1,
      cusp: i * 30,
      sign: 'Aries',
      formatted: `${i * 30}° Aries`,
    })),
    ...overrides,
  } as Chart
}

describe('fixedStars', () => {
  describe('correctForPrecession', () => {
    it('should return same longitude for year 2000', () => {
      const baseLongitude = 149.83 // Regulus at 29 Leo 50
      const corrected = correctForPrecession(baseLongitude, 2000)

      expect(corrected).toBeCloseTo(baseLongitude, 2)
    })

    it('should add precession for future years', () => {
      const baseLongitude = 149.83 // Regulus
      const corrected2020 = correctForPrecession(baseLongitude, 2020)
      const corrected2024 = correctForPrecession(baseLongitude, 2024)

      expect(corrected2020).toBeGreaterThan(baseLongitude)
      expect(corrected2024).toBeGreaterThan(corrected2020)
    })

    it('should subtract precession for past years', () => {
      const baseLongitude = 149.83
      const corrected1980 = correctForPrecession(baseLongitude, 1980)

      expect(corrected1980).toBeLessThan(baseLongitude)
    })

    it('should normalize result to 0-360 range', () => {
      const baseLongitude = 359.0
      const corrected = correctForPrecession(baseLongitude, 2050)

      expect(corrected).toBeGreaterThanOrEqual(0)
      expect(corrected).toBeLessThan(360)
    })

    it('should apply consistent precession rate', () => {
      const baseLongitude = 100.0
      const diff10years =
        correctForPrecession(baseLongitude, 2010) - correctForPrecession(baseLongitude, 2000)
      const diff20years =
        correctForPrecession(baseLongitude, 2020) - correctForPrecession(baseLongitude, 2000)

      expect(diff20years).toBeCloseTo(diff10years * 2, 1)
    })
  })

  describe('getAllFixedStars', () => {
    it('should return array of all fixed stars', () => {
      const stars = getAllFixedStars()

      expect(Array.isArray(stars)).toBe(true)
      expect(stars.length).toBeGreaterThan(40) // Should have 50+ stars
    })

    it('should include all Royal Stars', () => {
      const stars = getAllFixedStars()
      const names = stars.map((s) => s.name)

      expect(names).toContain('Regulus')
      expect(names).toContain('Aldebaran')
      expect(names).toContain('Antares')
      expect(names).toContain('Fomalhaut')
    })

    it('should have valid data for all stars', () => {
      const stars = getAllFixedStars()

      for (const star of stars) {
        expect(star.name).toBeDefined()
        expect(star.longitude).toBeGreaterThanOrEqual(0)
        expect(star.longitude).toBeLessThan(360)
        expect(star.magnitude).toBeDefined()
        expect(star.constellation).toBeDefined()
      }
    })

    it('should return a copy not original array', () => {
      const stars1 = getAllFixedStars()
      const stars2 = getAllFixedStars()

      expect(stars1).not.toBe(stars2) // Different array instances
      expect(stars1.length).toBe(stars2.length)
    })
  })

  describe('findFixedStarConjunctions', () => {
    it('should find conjunctions in chart', () => {
      const chart = createMockChart()
      const conjunctions = findFixedStarConjunctions(chart, 2024, 1.0)

      expect(Array.isArray(conjunctions)).toBe(true)
    })

    it('should find Sun conjunct Regulus', () => {
      const chart = createMockChart({
        planets: [
          {
            name: 'Sun',
            longitude: 149.83,
            sign: 'Leo',
            degree: 29,
            minute: 50,
            formatted: "29°50' Leo",
            house: 5,
          },
        ],
      } as any)

      const conjunctions = findFixedStarConjunctions(chart, 2000, 1.0)
      const regulusConj = conjunctions.find((c) => c.star.name === 'Regulus' && c.planet === 'Sun')

      expect(regulusConj).toBeDefined()
      expect(regulusConj?.orb).toBeLessThan(1.0)
    })

    it('should include ascendant in conjunction search', () => {
      const chart = createMockChart({
        ascendant: {
          name: 'Ascendant',
          longitude: 149.8,
          sign: 'Leo',
          degree: 29,
          minute: 48,
          formatted: "29°48' Leo",
          house: 1,
        },
      } as any)

      const conjunctions = findFixedStarConjunctions(chart, 2000, 1.0)
      const ascConj = conjunctions.find((c) => c.planet === 'Ascendant')

      expect(ascConj).toBeDefined()
    })

    it('should include MC in conjunction search', () => {
      const chart = createMockChart({
        mc: {
          name: 'MC',
          longitude: 149.85,
          sign: 'Leo',
          degree: 29,
          minute: 51,
          formatted: "29°51' Leo",
          house: 10,
        },
      } as any)

      const conjunctions = findFixedStarConjunctions(chart, 2000, 1.0)
      const mcConj = conjunctions.find((c) => c.planet === 'MC')

      expect(mcConj).toBeDefined()
    })

    it('includeAngles: false tests the planets only (transit charts — re-audit STAR-2)', () => {
      const chart = createMockChart({
        planets: [
          {
            name: 'Sun',
            longitude: 149.83,
            sign: 'Leo',
            degree: 29,
            minute: 50,
            formatted: "29°50' Leo",
            house: 5,
          },
        ],
        ascendant: { name: 'Ascendant', longitude: 56.17, sign: 'Taurus', house: 1 },
        mc: { name: 'MC', longitude: 285.32, sign: 'Capricorn', house: 10 },
      } as any)

      const withAngles = findFixedStarConjunctions(chart, 2000, 1.0)
      expect(withAngles.map((c) => c.planet).sort()).toEqual(['Ascendant', 'MC', 'Sun'])
      const planetsOnly = findFixedStarConjunctions(chart, 2000, 1.0, { includeAngles: false })
      expect(planetsOnly.map((c) => `${c.planet}:${c.star.name}`)).toEqual(['Sun:Regulus'])
    })

    it('should sort conjunctions by orb', () => {
      const chart = createMockChart()
      const conjunctions = findFixedStarConjunctions(chart, 2024, 2.0)

      for (let i = 0; i < conjunctions.length - 1; i++) {
        expect(conjunctions[i].orb).toBeLessThanOrEqual(conjunctions[i + 1].orb)
      }
    })

    it('should respect orb parameter', () => {
      const chart = createMockChart()
      const tight = findFixedStarConjunctions(chart, 2024, 0.5)
      const wide = findFixedStarConjunctions(chart, 2024, 2.0)

      expect(wide.length).toBeGreaterThanOrEqual(tight.length)
    })

    it('should have valid conjunction structure', () => {
      const chart = createMockChart()
      const conjunctions = findFixedStarConjunctions(chart, 2024, 2.0)

      for (const conj of conjunctions) {
        expect(conj.star).toBeDefined()
        expect(conj.star.name).toBeDefined()
        expect(conj.planet).toBeDefined()
        expect(conj.orb).toBeGreaterThanOrEqual(0)
        expect(conj.description).toBeDefined()
        expect(typeof conj.description).toBe('string')
      }
    })

    it('should handle charts with no conjunctions', () => {
      const chart = createMockChart({
        planets: [
          {
            name: 'Sun',
            longitude: 10.0,
            sign: 'Aries',
            degree: 10,
            minute: 0,
            formatted: "10°00' Aries",
            house: 1,
          },
        ],
      } as any)

      const conjunctions = findFixedStarConjunctions(chart, 2024, 0.1)

      expect(conjunctions).toBeDefined()
      expect(Array.isArray(conjunctions)).toBe(true)
    })

    it('should find multiple conjunctions for same planet', () => {
      const chart = createMockChart({
        planets: [
          {
            name: 'Sun',
            longitude: 82.0,
            sign: 'Gemini',
            degree: 22,
            minute: 0,
            formatted: "22°00' Gemini",
            house: 2,
          },
        ],
      } as any)

      const conjunctions = findFixedStarConjunctions(chart, 2000, 2.0)
      const sunConj = conjunctions.filter((c) => c.planet === 'Sun')

      // Multiple Orion belt stars near this position
      expect(sunConj.length).toBeGreaterThanOrEqual(1)
    })
  })

  describe('Star database integrity', () => {
    // 회귀 가드: 같은 별의 중복 항목(Vega/Wega, Alcyone/Pleiades)이 다시 들어오지 않게.
    it('중복 항성 항목이 없다 (이름 유니크 + 동일 지점 별자리 모순 없음)', () => {
      const stars = getAllFixedStars()
      // 이름 유니크(대소문자 무시)
      const names = stars.map((s) => s.name.toLowerCase())
      expect(new Set(names).size).toBe(names.length)
      // 제거된 중복 별은 사라졌고, 정본은 남아있다
      expect(names).not.toContain('wega')
      expect(names).not.toContain('pleiades')
      expect(names).toContain('vega')
      // 진짜 중복(같은 별의 이름 별칭)만 잡는다: 경도·밝기가 거의 동일하면
      // 같은 물리적 별을 두 번 넣은 것이다. 단순 경도 근접만으로는 판정하지
      // 않는다 — 서로 다른 실제 별이 황도 경도상 매우 가까이(별자리 경계를 넘어)
      // 놓일 수 있기 때문(예: Deneb Algedi=Delta Capricorni 23°33' Aquarius 와
      // Sadalsuud=Beta Aquarii 23°24' Aquarius 는 0.14° 차의 서로 다른 별).
      for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
          const d = Math.abs(stars[i].longitude - stars[j].longitude)
          const nearLon = Math.min(d, 360 - d)
          const nearMag = Math.abs(stars[i].magnitude - stars[j].magnitude)
          const looksLikeSameStar = nearLon < 0.02 && nearMag < 0.02
          expect(
            looksLikeSameStar,
            `중복 의심: ${stars[i].name} / ${stars[j].name} (Δlon=${nearLon.toFixed(3)}, Δmag=${nearMag.toFixed(2)})`
          ).toBe(false)
        }
      }
    })

    it('should have keywords for all stars', () => {
      const stars = getAllFixedStars()

      for (const star of stars) {
        expect(star.keywords).toBeDefined()
        expect(Array.isArray(star.keywords)).toBe(true)
        expect(star.keywords.length).toBeGreaterThan(0)
      }
    })

    it('should have interpretations for all stars', () => {
      const stars = getAllFixedStars()

      for (const star of stars) {
        expect(star.interpretation).toBeDefined()
        expect(typeof star.interpretation).toBe('string')
        expect(star.interpretation.length).toBeGreaterThan(0)
      }
    })
  })
})
