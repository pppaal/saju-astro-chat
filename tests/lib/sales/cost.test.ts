// What one call can cost at most, with the longest input there can be: it must leave room inside the limits of a day and a
// month. A longer prompt makes this test fail before it makes a Monday fail. All numbers are made up.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))

import { LONGEST_MONTH, LONGEST_WEEK } from './longestInput'
import { MONTH_SYSTEM, monthFacts } from '@/lib/sales/month'
import { SALES_SYSTEM, salesFacts } from '@/lib/sales/prompt'
import { worstUsd } from '@/lib/sales/think'
import {
  ASKED_DAY_CAP_USD,
  ASKED_MONTH_CAP_USD,
  SALES_DAY_CAP_USD,
  SALES_MONTH_CAP_USD,
} from '@/lib/sales/types'

const week = worstUsd({ system: SALES_SYSTEM, facts: salesFacts(LONGEST_WEEK) })
const month = worstUsd({ system: MONTH_SYSTEM, facts: monthFacts(LONGEST_MONTH) })

describe('the worst case of one call, with the longest input', () => {
  it('fits twice into a day, and once into what the button may use', () => {
    for (const most of [week, month]) {
      expect(most).toBeGreaterThan(0.3)
      expect(2 * most).toBeLessThan(SALES_DAY_CAP_USD)
    }
    expect(week).toBeLessThan(ASKED_DAY_CAP_USD)
    expect(3 * week).toBeLessThan(ASKED_MONTH_CAP_USD)
  })

  it('five Mondays fit into a month, one of them the look at the month before, even if every call is lost', () => {
    expect(4 * week + month).toBeLessThan(SALES_MONTH_CAP_USD)
  })

  it('the lists of the request do not grow with what is kept', () => {
    const more = <T>(list: T[]) => [...list, ...list]
    const { state } = LONGEST_WEEK
    const grown = { ...state, changes: more(state.changes), fixed: more(state.fixed) }
    expect(salesFacts({ ...LONGEST_WEEK, state: grown })).toBe(salesFacts(LONGEST_WEEK))
    const { seen, rows, given } = LONGEST_MONTH
    const all = {
      ...LONGEST_MONTH,
      seen: { ...seen, changes: more(seen.changes), fixed: more(seen.fixed) },
      rows: more([...rows]),
      given,
    }
    expect(monthFacts(all)).toBe(monthFacts(LONGEST_MONTH))
  })
})
