import { describe, expect, it } from 'vitest'
import { longestSpan } from '@/lib/calendar-engine/plain/hourSpan'

const h = (n: number) => n * 60

describe('longestSpan: the longest stretch of the smoother hours', () => {
  it('reads both languages', () => {
    expect(longestSpan('3:00 pm – 11:00 pm')).toEqual({ from: h(15), to: h(23) })
    expect(longestSpan('오후 3:00 – 오후 11:00')).toEqual({ from: h(15), to: h(23) })
    expect(longestSpan('12:00 am – 1:30 am')).toEqual({ from: 0, to: 90 })
    expect(longestSpan('오후 12:00 – 오후 1:00')).toEqual({ from: h(12), to: h(13) })
  })

  it('takes the longest one, also when it ends after midnight', () => {
    expect(longestSpan('5:00 am – 7:00 am, 11:00 am – 3:00 pm and 7:00 pm – 9:00 pm')).toEqual({
      from: h(11),
      to: h(15),
    })
    expect(longestSpan('1:00 pm – 3:00 pm and 9:00 pm – 1:00 am')).toEqual({
      from: h(21),
      to: h(1),
    })
  })

  it('says nothing about words it does not know', () => {
    expect(longestSpan(null)).toBeNull()
    expect(longestSpan('Depends on your birth hour')).toBeNull()
    expect(longestSpan('3:00 pm – later')).toBeNull()
  })
})
