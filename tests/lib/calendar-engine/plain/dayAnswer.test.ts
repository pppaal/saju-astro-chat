/** What a day says first: the lead row of `acts`, or the older line and reason in plain words. */
import { describe, expect, it } from 'vitest'
import { actRows, dayAnswer, foldReasons } from '@/lib/calendar-engine/plain/dayAnswer'
import type { PlainDay } from '@/lib/calendar-engine/plain/plainTypes'
import { actsOf, makeMonth } from '../../../components/calendar/fortune/fixture'

const old = (d: number): PlainDay => makeMonth('2026-12').days[d - 1]
const withActs = (d: number): PlainDay => ({ ...old(d), acts: actsOf(d, old(d).k) })

describe('dayAnswer', () => {
  it('gives the lead row of the day, untouched', () => {
    const good = withActs(5)
    expect(good.k).toBe('good')
    expect(dayAnswer(good, 'en')).toEqual({ line: good.acts!.do!.text, why: good.acts!.do!.why })
    const easy = withActs(4)
    expect(easy.k).toBe('easy')
    expect(dayAnswer(easy, 'en').line).toBe(easy.acts!.leave!.text)
  })

  it('falls back to the older line, without "today" on another day', () => {
    const day = {
      ...old(6),
      lineParts: { area: 'work', rest: 'Tasks tend to move today.' },
    }
    expect(dayAnswer(day, 'en').line).toBe('Tasks tend to move that day.')
    expect(dayAnswer(day, 'en', { isToday: true }).line).toBe('Tasks tend to move today.')
    expect(dayAnswer(day, 'en').why).toContain('In Korean astrology')
    expect(dayAnswer({ ...day, ev: null }, 'en').why).toBeNull()
  })

  it('lists the rows with the side of the mark first, and only the rows there are', () => {
    const easy = withActs(4)
    expect(actRows(easy).map((r) => r.side)).toEqual(['leave', 'do'])
    expect(actRows({ ...easy, acts: { ...easy.acts!, do: null } }).map((r) => r.side)).toEqual([
      'leave',
    ])
    expect(actRows(old(4))).toEqual([])
  })

  it('opens the fold with the reasons the window has named, each once', () => {
    const day = withActs(4)
    const [a, b] = day.ev!.saju
    const extra = { ...a, key: 'rel:子|time|b', long: 'Rat day rubs against your birth-hour Goat' }
    const ev = { ...day.ev!, saju: [a, b], groups: [a, b, extra] }
    const order = (keys?: string[]) =>
      foldReasons({ ...day, ev, acts: { ...day.acts!, keys } }).map((r) => r.key)
    expect(order([extra.key, b.key])).toEqual([extra.key, b.key, a.key])
    // A saved month from before: the card's own rows.
    expect(order()).toEqual([a.key, b.key])
    expect(foldReasons({ ...day, ev: null })).toEqual([])
  })
})
