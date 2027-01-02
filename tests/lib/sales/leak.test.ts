import { describe, expect, it } from 'vitest'
import { findLeak, highestLikelyShare, noSaleChance } from '@/lib/sales/leak'
import { SALES_STEPS, type Count, type SalesStep } from '@/lib/sales/types'

/** Made-up numbers of a product where everybody goes on. */
const healthy: Record<SalesStep, Count> = {
  came: 1000,
  got: 700,
  pressed: 300,
  signin: 200,
  stopped: 40,
  inapp: 3,
  no_credits: 60,
  checkout: 20,
  used: 120,
  used_paid: 10,
  sold: 4,
}
const leakOf = (changes: Partial<Record<SalesStep, Count>>) => findLeak({ ...healthy, ...changes })

describe('the leak', () => {
  it('is not there when enough people go on everywhere', () => {
    expect(leakOf({})).toEqual({ kind: 'ok' })
  })

  it('is the first step where clearly fewer go on than should', () => {
    expect(leakOf({ got: 200 })).toEqual({
      kind: 'leak',
      at: 'got',
      from: 1000,
      to: 200,
      share: 0.4,
    })
    expect(leakOf({ pressed: 20 })).toMatchObject({ at: 'pressed', from: 700, to: 20 })
    expect(leakOf({ stopped: 190 })).toMatchObject({ at: 'signin', from: 200, to: 10 })
    expect(leakOf({ no_credits: 400, checkout: 5 })).toMatchObject({
      at: 'checkout',
      from: 400,
      to: 5,
    })
    // Two leaks: the earlier one counts.
    expect(leakOf({ pressed: 20, stopped: 190 })).toMatchObject({ at: 'pressed' })
  })

  it('needs at least 30 people', () => {
    expect(leakOf({ came: 29, got: 0, pressed: 0, signin: 0, stopped: 0, no_credits: 0 })).toEqual({
      kind: 'few',
      at: 'got',
      from: 29,
    })
    expect(leakOf({ came: 30, got: 0 })).toMatchObject({ kind: 'leak', at: 'got', from: 30 })
  })

  it('is not named when it can still be chance', () => {
    // 12 of 40 are 30 percent, but with so few people the true share can well be 40.
    expect(leakOf({ came: 40, got: 12, pressed: 5 })).not.toMatchObject({ at: 'got', kind: 'leak' })
    expect(leakOf({ came: 400, got: 120 })).toMatchObject({ kind: 'leak', at: 'got' })
  })

  it('looks past a step with few people for a later leak, and names the first such step otherwise', () => {
    expect(leakOf({ signin: 10, stopped: 9 })).toEqual({ kind: 'few', at: 'signin', from: 10 })
    expect(leakOf({ signin: 10, stopped: 9, no_credits: 400, checkout: 2 })).toMatchObject({
      kind: 'leak',
      at: 'checkout',
    })
  })

  it.each(['none', 'new'] as const)('measures against everybody who came when got is %s', (got) => {
    expect(leakOf({ got })).toEqual({ kind: 'ok' })
    expect(leakOf({ got, pressed: 40 })).toMatchObject({ at: 'pressed', from: 1000, to: 40 })
  })

  it('says few, from nobody, while the events are too young for every step', () => {
    const young = { got: 'new', pressed: 'new', signin: 'new', stopped: 'new' } as const
    expect(leakOf({ ...young, no_credits: 'new', checkout: 'new' })).toEqual({
      kind: 'few',
      at: 'pressed',
      from: 0,
    })
  })

  it('does not guess when a number could not be read', () => {
    expect(leakOf({ came: 'unread' })).toEqual({ kind: 'unread' })
    expect(leakOf({ stopped: 'unread' })).toEqual({ kind: 'unread' })
    // An earlier leak stands on its own numbers.
    expect(leakOf({ got: 200, checkout: 'unread' })).toMatchObject({ kind: 'leak', at: 'got' })
    const unread = Object.fromEntries(SALES_STEPS.map((s) => [s, 'unread']))
    expect(leakOf(unread)).toEqual({ kind: 'unread' })
  })

  it('takes more people after a step than at it as everybody', () => {
    expect(leakOf({ no_credits: 30, checkout: 90 })).toEqual({ kind: 'ok' })
    expect(highestLikelyShare(90, 30)).toBeCloseTo(1, 5)
  })
})

describe('the upper end of the likely share', () => {
  it('matches the Wilson interval', () => {
    // Computed by hand for z = 1.645.
    expect(highestLikelyShare(0, 30)).toBeCloseTo(2.706025 / 30 / (1 + 2.706025 / 30), 6)
    expect(highestLikelyShare(10, 100)).toBeCloseTo(0.1607, 3)
    expect(highestLikelyShare(0, 0)).toBe(1)
  })
})

describe('the chance that nobody buys', () => {
  it.each([
    [0, 100],
    [100, 61],
    [200, 37],
    [600, 5],
    [5000, 0],
  ])('%i visitors: %i percent', (visitors, percent) => {
    expect(noSaleChance(visitors)).toBe(percent)
  })
})
