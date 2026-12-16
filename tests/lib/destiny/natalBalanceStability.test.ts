/**
 * natalBalanceStability — 출생시각 미상일 때 '도움 되는 오행'(주용신)이 출생 시각에 기대는가
 * (cal4 plan §5). 안정이면 수월한 시간을 시각 없이 보여 주고, 아니면 'Depends on your birth hour'.
 *
 * 합성 출생만 쓴다(tests/golden/day-cross-golden.json 의 사람들 + 예시 인물).
 */
import { describe, it, expect } from 'vitest'
import { natalBalanceStability } from '@/lib/destiny/natalStability'

const LA_1999 = {
  birthDate: '1999-08-30',
  gender: 'male' as const,
  timeZone: 'America/Los_Angeles',
  longitude: -118.2437,
}
const CHICAGO_1994 = {
  birthDate: '1994-03-12',
  gender: 'female' as const,
  timeZone: 'America/Chicago',
  longitude: -87.6298,
}
const SAMPLE = {
  birthDate: '1995-02-09',
  gender: 'male' as const,
  timeZone: 'Asia/Seoul',
  longitude: 126.978,
}

describe('natalBalanceStability', () => {
  it('LA 1999: the helpful element is Water at every birth hour, so hours can show', () => {
    const r = natalBalanceStability(LA_1999)
    expect(r.stable).toBe(true)
    expect(r.elements).toEqual(['수'])
  })

  it('the sample person is stable too', () => {
    expect(natalBalanceStability(SAMPLE).stable).toBe(true)
  })

  it('Chicago 1994: the helpful element changes with the birth hour, so hours depend on it', () => {
    const r = natalBalanceStability(CHICAGO_1994)
    expect(r.stable).toBe(false)
    expect(r.elements.length).toBeGreaterThan(1)
    // The three-pillar reading comes first.
    expect(r.elements[0]).toBe('토')
  })

  it('is birth-only: same answer every call, no clock read', () => {
    const a = natalBalanceStability({ ...CHICAGO_1994 })
    const b = natalBalanceStability({ ...CHICAGO_1994 })
    expect(b).toEqual(a)
  })
})
