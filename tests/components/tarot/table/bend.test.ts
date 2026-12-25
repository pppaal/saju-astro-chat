import { describe, expect, it } from 'vitest'
import { bendOf, fallMs, letGo, liftOf, sideOf } from '@/components/tarot/table/bend'

const [W, H] = [270, 450]

describe('the bending card', () => {
  it('lies flat with only its back showing until someone lifts it', () => {
    const flat = bendOf(0, W, H)
    expect(flat.rise).toBeCloseTo(0)
    expect(flat.strips.every((strip) => strip.back)).toBe(true)
    expect(flat.right - flat.left).toBeCloseTo(2 * flat.halfWidth)
  })

  it('shows the front only where it has come over', () => {
    const half = bendOf(0.5, W, H)
    const backs = half.strips.map((strip) => strip.back)
    expect(half.rise).toBeGreaterThan(20)
    expect(backs[0]).toBe(true)
    expect(backs.lastIndexOf(true)).toBeLessThan(backs.indexOf(false))
  })

  it('is flat again, front up and straight, at the end', () => {
    const over = bendOf(1, W, H)
    expect(over.slant).toBe(0)
    expect(over.rise).toBeCloseTo(0)
    expect(over.strips.some((strip) => strip.back)).toBe(false)
    expect(over.right - over.left).toBeCloseTo(W)
  })
})

describe('the hand on the card', () => {
  it('lifts the corner it pulls away from, on either side', () => {
    expect([sideOf(-20), sideOf(20)]).toEqual([1, -1])
    expect(liftOf(0, -100, 0, 1, W)).toBeCloseTo(liftOf(0, 100, 0, -1, W))
    expect(liftOf(0, 100, 0, 1, W)).toBe(0)
  })

  it('never turns the card before it is let go', () => {
    expect(liftOf(0.2, -4000, 0, 1, W)).toBeLessThan(1)
  })

  it('tells a tap, a turn and a change of mind apart', () => {
    expect(letGo({ moved: 3, lifted: 0, speed: 0 })).toBe('tap')
    expect(letGo({ moved: 90, lifted: 0.5, speed: 0 })).toBe('over')
    expect(letGo({ moved: 90, lifted: 0.2, speed: 1.2 })).toBe('over')
    expect(letGo({ moved: 90, lifted: 0.2, speed: 0.1 })).toBe('back')
  })

  it('falls faster the further it was lifted', () => {
    expect(fallMs(0.9)).toBeLessThan(fallMs(0.4))
  })
})
