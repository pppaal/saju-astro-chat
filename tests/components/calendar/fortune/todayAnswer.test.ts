/**
 * What the main screen says about today (todayAnswer): the name of the day, its things and its picture. A month
 * stored before the thirteen kinds still gives the name of the mark and the older sentence.
 */
import { describe, expect, it } from 'vitest'
import { todayAnswer } from '@/components/calendar/fortune/todayAnswer'
import { dayTitle } from '@/components/calendar/fortune/calendarView'
import { drawnState } from '@/lib/calendar-engine/plain/plainWords'
import { makeMonth } from './fixture'

const month = makeMonth('2026-12', { acts: true })
/** The first day that carries this mark; 'plain' is a day without one. */
const day = (mark: string, m = month) =>
  m.days.find((d) => drawnState(d.k) === (mark === 'plain' ? 'none' : mark))!
const swap = (iso: string, acts: object) => ({
  ...month,
  days: month.days.map((d) => (d.iso === iso ? { ...d, acts: { ...d.acts!, ...acts } } : d)),
})

describe('todayAnswer', () => {
  it('has the name, the picture and the things of the day', () => {
    for (const k of ['good', 'best', 'easy', 'plain']) {
      const d = day(k)
      const out = todayAnswer(month, d.iso, 'en')!
      expect(out).toMatchObject({ date: d.iso, kind: k, title: dayTitle(d, 'en') })
      expect(out.about).toBe(d.acts!.kind)
      expect(d.acts!.words!.join(' · ').startsWith(out.line)).toBe(true)
    }
  })

  it('leaves the third thing out when the band has no room for it, and says when somebody is young', () => {
    const d = day('good')
    const words = ['showing what you finished', 'a job interview', 'asking for more money']
    const out = todayAnswer(swap(d.iso, { words, young: true }), d.iso, 'en')!
    expect(out.line).toBe('showing what you finished · a job interview')
    expect(out.young).toBe(true)
    expect('young' in todayAnswer(month, d.iso, 'en')!).toBe(false)
  })

  it('a good day without one kind has its line instead of things', () => {
    const d = day('good')
    const any = swap(d.iso, { kind: 'any', words: undefined, title: 'A good day' })
    expect(todayAnswer(any, d.iso, 'en')).toMatchObject({
      about: 'any',
      title: 'A good day',
      line: d.acts!.do!.text,
    })
  })

  it('an older month has the name of the mark, one sentence, and no picture', () => {
    for (const older of [makeMonth('2026-12', { acts: 'old' }), makeMonth('2026-12')]) {
      const out = todayAnswer(older, day('good', older).iso, 'en')!
      expect(out.title).toBe('A good day')
      expect(out.line.length).toBeGreaterThan(5)
      expect('about' in out).toBe(false)
      expect(todayAnswer(older, day('plain', older).iso, 'en')!.line).toMatch(/^Next good day: /)
    }
  })
})
