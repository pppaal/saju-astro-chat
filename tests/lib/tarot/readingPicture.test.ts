import { describe, expect, it } from 'vitest'
import { layCards, wrap, wrapEvenly } from '@/lib/tarot/readingPicture'

const letters = (line: string) => line.length

describe('wrap', () => {
  it('breaks at words', () => {
    expect(wrap('One calm step at a time', 4, 12, letters)).toEqual([
      'One calm',
      'step at a',
      'time',
    ])
  })

  it('ends with a sign when there is more than the last line holds', () => {
    expect(wrap('One calm step at a time, and rest', 2, 12, letters)).toEqual([
      'One calm',
      'step at a…',
    ])
  })

  it('lets one long word stand alone and gives nothing for nothing', () => {
    expect(wrap('Extraordinarily so', 2, 12, letters)).toEqual(['Extraordinarily', 'so'])
    expect(wrap('  ', 2, 12, letters)).toEqual([])
  })
})

describe('wrapEvenly', () => {
  const text = 'The short answer is yes, but not this week.'

  it('leaves no lonely word on the last line', () => {
    expect(wrap(text, 4, 20, letters)).toEqual([
      'The short answer is',
      'yes, but not this',
      'week.',
    ])
    expect(wrapEvenly(text, 4, 20, letters)).toEqual([
      'The short answer',
      'is yes, but not',
      'this week.',
    ])
  })

  it('never cuts more off than a plain wrap', () => {
    expect(wrapEvenly(text, 2, 20, letters)).toEqual(wrap(text, 2, 20, letters))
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

  it('takes two rows when that makes the cards larger', () => {
    const rows = (n: number) => new Set(layCards(n, box, 2 / 3).map(({ y }) => Math.round(y))).size
    expect([1, 2, 3, 5, 7, 10].map(rows)).toEqual([1, 1, 1, 2, 2, 2])
  })
})
