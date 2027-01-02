import { describe, expect, it } from 'vitest'
import { findLeak, highestLikelyShare, noSaleChance } from '@/lib/sales/leak'
import { SALES_STEPS, type Count, type SalesProduct, type SalesStep } from '@/lib/sales/types'

/** Made-up numbers of a product where everybody goes on. */
const healthy: Record<SalesStep, Count> = {
  came: 1000,
  got: 700,
  pressed: 300,
  signin: 200,
  stopped: 40,
  unclear: 0,
  inapp: 3,
  no_credits: 60,
  checkout: 20,
  used: 120,
  used_paid: 10,
  sold: 4,
}
const leakOf = (changes: Partial<Record<SalesStep, Count>>, product: SalesProduct = 'couple') =>
  findLeak(product, { ...healthy, ...changes })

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
      fineBefore: false,
    })
    expect(leakOf({ came: 30, got: 0 })).toMatchObject({ kind: 'leak', at: 'got', from: 30 })
  })

  it('is not named when it can still be chance', () => {
    // 12 of 40 are 30 percent, but with so few people the true share can well be 40.
    expect(leakOf({ came: 40, got: 12, pressed: 5 })).not.toMatchObject({ at: 'got', kind: 'leak' })
    expect(leakOf({ came: 400, got: 120 })).toMatchObject({ kind: 'leak', at: 'got' })
  })

  it('looks past a step with few people for a later leak, and names the first such step otherwise', () => {
    expect(leakOf({ signin: 10, stopped: 9 })).toEqual({
      kind: 'few',
      at: 'signin',
      from: 10,
      fineBefore: true,
    })
    expect(leakOf({ signin: 10, stopped: 9, no_credits: 400, checkout: 2 })).toMatchObject({
      kind: 'leak',
      at: 'checkout',
    })
  })

  it.each(['none', 'new'] as const)('measures against everybody who came when got is %s', (got) => {
    expect(leakOf({ got })).toEqual({ kind: 'ok' })
    expect(leakOf({ got, pressed: 40 })).toMatchObject({ at: 'pressed', from: 1000, to: 40 })
  })

  it('keeps what was found before the step with few people', () => {
    const few = { came: 400, got: 300, pressed: 120, signin: 100, stopped: 20, checkout: 12 }
    expect(leakOf({ ...few, no_credits: 6 })).toEqual({
      kind: 'few',
      at: 'checkout',
      from: 6,
      fineBefore: true,
    })
    // Nobody ran out of credits: there is nothing to find out at that step.
    expect(leakOf({ ...few, no_credits: 0 })).toEqual({ kind: 'ok' })
    // Nobody came at all: that is not fine.
    expect(leakOf({ came: 0, got: 0, pressed: 0, signin: 0, stopped: 0, no_credits: 0 })).toEqual({
      kind: 'few',
      at: 'got',
      from: 0,
      fineBefore: false,
    })
  })

  it('tells "too young" from "too few people"', () => {
    const young = { got: 'new', pressed: 'new', signin: 'new', stopped: 'new' } as const
    const later = { unclear: 'new', no_credits: 'new', checkout: 'new' } as const
    expect(leakOf({ ...young, ...later })).toEqual({ kind: 'new', at: 'pressed' })
    // So few came that more days of counting would not help either.
    expect(leakOf({ ...young, ...later, came: 12 })).toMatchObject({ kind: 'few', from: 12 })
  })

  it('tarot: the card of the day is one of two ways, so everybody who came is compared', () => {
    // 80 of 100 asked the cards at once, 20 took the card of the day.
    const many = { came: 100, got: 20, pressed: 82, signin: 0, stopped: 0, no_credits: 0 }
    expect(leakOf(many, 'tarot')).toEqual({ kind: 'ok' })
    expect(leakOf(many, 'couple')).toMatchObject({ kind: 'leak', at: 'got' })
    expect(leakOf({ ...many, came: 1000, got: 20, pressed: 20 }, 'tarot')).toMatchObject({
      kind: 'leak',
      at: 'pressed',
      from: 1000,
      to: 20,
    })
  })

  it('leaves out of the sign-in pair whom we cannot follow', () => {
    // 40 saw the window, 40 went on in another browser.
    expect(leakOf({ signin: 40, stopped: 0, unclear: 40 })).toMatchObject({
      kind: 'few',
      at: 'signin',
      from: 0,
    })
    expect(leakOf({ signin: 100, stopped: 48, unclear: 50 })).toMatchObject({
      kind: 'leak',
      at: 'signin',
      from: 50,
      to: 2,
    })
    expect(leakOf({ unclear: 'unread' })).toEqual({ kind: 'unread' })
    // Nobody saw the window: nothing to find out.
    expect(leakOf({ signin: 0, stopped: 0, unclear: 0 })).toEqual({ kind: 'ok' })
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
    // 1 stands for "not even 1", 99 for "nearly always": never 0 and never 100.
    [0, 99],
    [1, 99],
    [2, 99],
    [3, 98],
    [100, 61],
    [200, 37],
    [600, 5],
    [860, 2],
    [1058, 1],
    [5000, 1],
  ])('%i visitors: %i percent', (visitors, percent) => {
    expect(noSaleChance(visitors)).toBe(percent)
  })
})
