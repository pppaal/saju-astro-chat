/**
 * Birth time unknown (v21): the natal Moon can sit up to ~6.5° from the noon-anchor
 * position, so transits *to* the natal Moon are dropped from the calendar. The moving
 * (transiting) Moon is the real sky and stays.
 */
import { describe, it, expect } from 'vitest'
import { isNatalMoonDependentSignal, isTransitToNatalMoon } from '@/lib/calendar-engine/index'
import type { ActiveSignal } from '@/lib/calendar-engine/types'

const transit = (planets: string[], kind: ActiveSignal['kind'] = 'transit') =>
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

describe('isNatalMoonDependentSignal (time unknown drops every natal-Moon signal)', () => {
  it('drops transits, eclipses, progressions and solar arcs that touch the natal Moon', () => {
    expect(isNatalMoonDependentSignal(transit(['Mars', 'Moon']))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['NorthNode', 'Moon']))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['Moon'], 'eclipse'))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['Venus', 'Moon'], 'progression'))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['Moon', 'Sun'], 'progressed-moon'))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['Moon', 'Mars'], 'solar-arc'))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['Sun', 'Moon'], 'solar-arc'))).toBe(true)
    expect(isNatalMoonDependentSignal(transit(['Moon'], 'lunar-return'))).toBe(true)
  })

  it('keeps the moving Moon, other natal points and non-astro signals', () => {
    expect(isNatalMoonDependentSignal(transit(['Moon', 'Venus']))).toBe(false)
    expect(isNatalMoonDependentSignal(transit(['Saturn'], 'eclipse'))).toBe(false)
    expect(isNatalMoonDependentSignal(transit(['Sun', 'Venus'], 'progression'))).toBe(false)
    expect(isNatalMoonDependentSignal(transit(['Sun', 'Mars'], 'solar-arc'))).toBe(false)
    expect(isNatalMoonDependentSignal(transit(['Moon', 'Sun'], 'moon-phase'))).toBe(false)
    const saju = { ...transit(['Mars', 'Moon']), source: 'saju' } as ActiveSignal
    expect(isNatalMoonDependentSignal(saju)).toBe(false)
  })
})
