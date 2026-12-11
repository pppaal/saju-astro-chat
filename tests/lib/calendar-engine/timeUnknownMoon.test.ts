/**
 * Birth time unknown (v21): the natal Moon can sit up to ~6.5° from the noon-anchor
 * position, so transits *to* the natal Moon are dropped from the calendar. The moving
 * (transiting) Moon is the real sky and stays.
 */
import { describe, it, expect } from 'vitest'
import { isTransitToNatalMoon } from '@/lib/calendar-engine/index'
import type { ActiveSignal } from '@/lib/calendar-engine/types'

const transit = (planets: [string, string], kind: ActiveSignal['kind'] = 'transit') =>
  ({
    id: `astro.transit.${planets[0]}|${planets[1]}|square.2026-12-01`,
    source: 'astro',
    kind,
    name: 'x',
    polarity: -1,
    layer: 'daily',
    active: { start: '', peak: '', end: '' },
    weight: 1,
    evidence: { module: 'astro-transit', planets, detail: {} },
  }) as unknown as ActiveSignal

describe('isTransitToNatalMoon', () => {
  it('matches a transit whose natal point is the Moon', () => {
    expect(isTransitToNatalMoon(transit(['Mars', 'Moon']))).toBe(true)
    expect(isTransitToNatalMoon(transit(['Moon', 'Moon']))).toBe(true)
  })

  it('keeps the transiting Moon to other points, and other kinds', () => {
    expect(isTransitToNatalMoon(transit(['Moon', 'Venus']))).toBe(false)
    expect(isTransitToNatalMoon(transit(['Mars', 'Moon'], 'moon-phase'))).toBe(false)
  })
})
