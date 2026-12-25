import { describe, expect, it } from 'vitest'
import {
  aroundCard,
  cardHeight,
  columnOf,
  placeOf,
  tableWidth,
  underSeats,
} from '@/components/tarot/table/places'
import { seatsFor } from '@/lib/tarot/table/seats'

const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
  { width: 667, height: 375 },
  { width: 740, height: 360 },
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
            // 답 위의 줄은 화면을 다 쓰고, 자리는 글이 오른쪽에 오면 왼쪽 절반만 쓴다.
            const right = view === 'row' ? size.width - 19.9 : tableWidth(size)
            expect(p.x + p.w / 2).toBeLessThanOrEqual(right)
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

  // 글자를 키운 전화: 단추 밑의 값까지 보이고, 자리 이름이 윗줄에 닿지 않는다.
  it('makes the open card smaller when the letters are bigger', () => {
    const seats = seatsFor('x', 3)
    for (const { width, height } of SIZES.slice(0, 3)) {
      for (const letters of [1.3, 1.6]) {
        const size = { width, height, letters }
        const { title, words } = aroundCard(placeOf(0, 'open', seats, size), size, false)
        expect(title).toBeGreaterThanOrEqual(48)
        expect(height - words).toBeGreaterThanOrEqual(155 * letters ** 1.5)
        const reading = placeOf(0, 'open', seats, size, { at: 0, reading: true })
        const plain = placeOf(0, 'open', seats, { width, height }, { at: 0, reading: true })
        expect(aroundCard(reading, size, true).title).toBeGreaterThanOrEqual(48)
        expect(reading.w).toBeLessThan(plain.w)
      }
    }
  })

  it('starts the words below the seats and their names', () => {
    for (const size of SIZES) {
      for (const n of [1, 3, 5, 7]) {
        const seats = seatsFor('Will things get easier?', n)
        const under = underSeats(seats, size)
        const lowest = seats.map((_, i) => {
          const p = placeOf(i, 'seats', seats, size)
          return p.y + cardHeight(p.w) / 2
        })
        // 이름표는 석 장까지만 있고, 두 줄이 될 수 있다.
        expect(under).toBeGreaterThanOrEqual(Math.max(...lowest) + (n > 3 ? 10 : 44))
        // 넓은 화면이 아니면 더미가 쓸 자리도 남아야 한다.
        expect(size.height - under).toBeGreaterThan(size.height * 0.4)
      }
    }
  })

  it('puts what tips it between the two sides', () => {
    const seats = seatsFor('Should I stay in this job or start looking?', 3)
    expect([0, 1, 2].map((i) => columnOf(i, seats))).toEqual([0, 2, 1])
    expect([0, 1, 2].map((i) => columnOf(i, seatsFor('x', 3)))).toEqual([0, 1, 2])
  })
})
