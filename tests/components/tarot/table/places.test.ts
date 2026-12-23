import { describe, expect, it } from 'vitest'
import { cardHeight, columnOf, placeOf, tableWidth } from '@/components/tarot/table/places'
import { seatsFor } from '@/lib/tarot/table/seats'

const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
]

describe('places on the table', () => {
  it('keeps every seat and every card of the answer row on the screen', () => {
    for (const size of SIZES) {
      for (const n of [1, 3, 5, 7]) {
        const seats = seatsFor('Will things get easier?', n)
        for (const view of ['seats', 'row'] as const) {
          for (let i = 0; i < n; i++) {
            const p = placeOf(i, view, seats, size)
            expect(p.x - p.w / 2).toBeGreaterThanOrEqual(view === 'row' ? 19.9 : 0)
            expect(p.x + p.w / 2).toBeLessThanOrEqual(tableWidth(size))
            expect(p.y - cardHeight(p.w) / 2).toBeGreaterThanOrEqual(48)
          }
        }
      }
    }
  })

  it('leaves room for the words under an open card on a phone', () => {
    const size = { width: 360, height: 640 }
    const seats = seatsFor('x', 3)
    for (const at of [0, 1, 2]) {
      const p = placeOf(at, 'open', seats, size, { at, reading: true })
      expect(p.x).toBe(180)
      expect(p.y + cardHeight(p.w) / 2).toBeLessThan(size.height * 0.56)
    }
  })

  it('puts what tips it between the two sides', () => {
    const seats = seatsFor('Should I stay in this job or start looking?', 3)
    expect([0, 1, 2].map((i) => columnOf(i, seats))).toEqual([0, 2, 1])
    expect([0, 1, 2].map((i) => columnOf(i, seatsFor('x', 3)))).toEqual([0, 1, 2])
  })
})
