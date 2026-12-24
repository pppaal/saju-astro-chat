/**
 * Tests for compatibility page helper functions
 * src/app/compatibility/lib/helpers.ts
 */
import { describe, it, expect } from 'vitest'
import { makeEmptyPerson } from '@/app/compatibility/lib/helpers'

describe('compatibility helpers', () => {
  describe('makeEmptyPerson — 빈 폼 생성', () => {
    it('returns a fully blank person with sensible defaults', () => {
      const person = makeEmptyPerson()
      expect(person.name).toBe('')
      expect(person.date).toBe('')
      expect(person.time).toBe('')
      expect(person.cityQuery).toBe('')
      expect(person.lat).toBeNull()
      expect(person.lon).toBeNull()
      expect(person.suggestions).toEqual([])
      expect(person.showDropdown).toBe(false)
    })

    it('defaults timeZone to a non-empty IANA-style string', () => {
      const person = makeEmptyPerson()
      // getUserTimezone() in happy-dom may resolve, else falls back to Asia/Seoul.
      expect(typeof person.timeZone).toBe('string')
      expect(person.timeZone.length).toBeGreaterThan(0)
    })

    it('merges provided defaults over the blank base', () => {
      const person = makeEmptyPerson({
        name: 'Alice',
        date: '1990-01-01',
        time: '12:30',
        lat: 37.5,
        lon: 127.0,
        showDropdown: true,
        relation: 'lover',
      })
      expect(person.name).toBe('Alice')
      expect(person.date).toBe('1990-01-01')
      expect(person.time).toBe('12:30')
      expect(person.lat).toBe(37.5)
      expect(person.lon).toBe(127.0)
      expect(person.showDropdown).toBe(true)
      expect(person.relation).toBe('lover')
    })

    it('can override timeZone explicitly', () => {
      const person = makeEmptyPerson({ timeZone: 'America/New_York' })
      expect(person.timeZone).toBe('America/New_York')
    })

    it('treats an empty defaults object the same as no argument', () => {
      const a = makeEmptyPerson({})
      const b = makeEmptyPerson()
      expect(a).toEqual(b)
    })

    it('returns a new object on each call (no shared reference)', () => {
      const a = makeEmptyPerson()
      const b = makeEmptyPerson()
      expect(a).not.toBe(b)
      expect(a.suggestions).not.toBe(b.suggestions)
    })
  })
})
