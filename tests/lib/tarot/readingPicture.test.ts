import { describe, expect, it } from 'vitest'
import { layCards, wrap } from '@/lib/tarot/readingPicture'

describe('wrap', () => {
  const fits = (line: string) => line.length <= 12

  it('breaks at words', () => {
    expect(wrap('One calm step at a time', 4, fits)).toEqual(['One calm', 'step at a', 'time'])
  })

  it('ends with a sign when there is more than the last line holds', () => {
    expect(wrap('One calm step at a time, and rest', 2, fits)).toEqual(['One calm', 'step at a…'])
  })

  it('lets one long word stand alone and gives nothing for nothing', () => {
    expect(wrap('Extraordinarily so', 2, fits)).toEqual(['Extraordinarily', 'so'])
    expect(wrap('  ', 2, fits)).toEqual([])
  })
})

describe('layCards', () => {
  const box = { x: 84, y: 200, width: 912, height: 700 }

  it.each([1, 2, 3, 5, 6, 7, 10])('%i cards lie inside the box, apart and equally large', (n) => {
    const places = layCards(n, box, 2 / 3)
    expect(places).toHaveLength(n)
    for (const { x, y, width, height } of places) {
      expect(x).toBeGreaterThanOrEqual(box.x - 0.01)
      expect(y).toBeGreaterThanOrEqual(box.y - 0.01)
      expect(x + width).toBeLessThanOrEqual(box.x + box.width + 0.01)
      expect(y + height).toBeLessThanOrEqual(box.y + box.height + 0.01)
      expect(width / height).toBeCloseTo(2 / 3)
    }
    for (const [i, a] of places.entries()) {
      for (const b of places.slice(i + 1)) {
        const apart = b.x >= a.x + a.width || b.y >= a.y + a.height
        expect(apart).toBe(true)
      }
    }
  })
})
