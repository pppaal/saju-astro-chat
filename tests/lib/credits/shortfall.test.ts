/**
 * What is missing when an action is refused for too few credits: which numbers of an answer may be shown, how
 * many credits are missing, and which pack is enough. All pack sizes come from the price list.
 */

import { describe, expect, it } from 'vitest'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import {
  isEnough,
  missingCredits,
  packForMissingCredits,
  readCreditNumbers,
} from '@/lib/credits/shortfall'

describe('readCreditNumbers', () => {
  it('takes both numbers out of an answer', () => {
    expect(readCreditNumbers({ error: 'x', required: 25, remaining: 5 })).toEqual({
      required: 25,
      remaining: 5,
    })
    expect(readCreditNumbers({ required: 1, remaining: 0 })).toEqual({ required: 1, remaining: 0 })
  })

  it('leaves out what is not in the answer', () => {
    expect(readCreditNumbers({ required: 25 })).toEqual({ required: 25 })
    expect(readCreditNumbers({ remaining: 3 })).toEqual({ remaining: 3 })
    expect(readCreditNumbers({ error: 'insufficient_credits' })).toEqual({})
  })

  it.each([undefined, null, '', 'text', 402, true, [], [25, 5]])('gives nothing for %j', (body) => {
    expect(readCreditNumbers(body)).toEqual({})
  })

  it.each(['25', null, NaN, Infinity, -1, 2.5, {}, [3], true])(
    'does not take %j for a number of credits',
    (value) => {
      expect(readCreditNumbers({ required: value, remaining: value })).toEqual({})
    }
  )

  it('does not take 0 for what an action takes', () => {
    expect(readCreditNumbers({ required: 0, remaining: 0 })).toEqual({ remaining: 0 })
  })

  it('drops a balance that would have been enough: it is out of date', () => {
    expect(readCreditNumbers({ required: 2, remaining: 2 })).toEqual({ required: 2 })
    expect(readCreditNumbers({ required: 2, remaining: 30 })).toEqual({ required: 2 })
  })
})

describe('missingCredits', () => {
  it('is what the action takes minus what is there', () => {
    expect(missingCredits({ required: 25, remaining: 5 })).toBe(20)
    expect(missingCredits({ required: 1, remaining: 0 })).toBe(1)
  })

  it('counts an unknown balance as nothing, so that a pack for it is always enough', () => {
    expect(missingCredits({ required: 25 })).toBe(25)
  })

  it('is unknown when nobody said what the action takes', () => {
    expect(missingCredits({ remaining: 5 })).toBeNull()
    expect(missingCredits({})).toBeNull()
  })
})

describe('packForMissingCredits', () => {
  const grid = Object.values(CREDIT_PACKS)
    .filter((p) => !p.firstPurchaseOnly)
    .sort((a, b) => a.credits - b.credits)

  it('is the smallest pack of the price page that is enough, for every possible gap', () => {
    const largest = grid[grid.length - 1]
    for (let missing = 1; missing <= largest.credits; missing++) {
      const pack = packForMissingCredits(missing)
      expect(pack, `missing ${missing}`).not.toBeNull()
      expect(pack!.credits).toBeGreaterThanOrEqual(missing)
      for (const other of grid) {
        if (other.credits < pack!.credits) expect(other.credits).toBeLessThan(missing)
      }
    }
    expect(packForMissingCredits(largest.credits + 1)).toBeNull()
  })

  it('names no pack for a gap that is not known', () => {
    expect(packForMissingCredits(null)).toBeNull()
  })

  it('never names the first-purchase pack', () => {
    for (let missing = 1; missing <= CREDIT_PACKS.starter.credits; missing++) {
      expect(packForMissingCredits(missing)!.firstPurchaseOnly).toBeFalsy()
    }
  })
})

describe('isEnough', () => {
  it('is true only when the pack closes the gap', () => {
    const { starter } = CREDIT_PACKS
    expect(isEnough(starter, 1)).toBe(true)
    expect(isEnough(starter, starter.credits)).toBe(true)
    expect(isEnough(starter, starter.credits + 1)).toBe(false)
  })

  it('is never true for a gap that is not known', () => {
    expect(isEnough(CREDIT_PACKS.ultimate, null)).toBe(false)
  })
})
