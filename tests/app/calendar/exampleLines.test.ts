/**
 * The line of the example month (preview/exampleLines): every newcomer reads it before the form, so the same
 * words must never come back as the reader's own advice, and the shared example month must stay untouched.
 */
import { describe, it, expect } from 'vitest'
import { EXAMPLE_LINES, peekDay, withExampleLine } from '@/app/calendar/preview/exampleLines'
import { LINES } from '@/lib/calendar-engine/plain/dayActLines'
import { KIND_IDS } from '@/lib/calendar-engine/plain/dayKindRules'
import { honestyViolations } from '@/lib/calendar-engine/plain/plainCalendar'
import { makeMonth } from '../../components/calendar/fortune/fixture'

const TODAY = '2026-12-11'
const own = Object.values(LINES).flatMap((sets) =>
  Object.values(sets).flatMap((set) =>
    Object.values(set)
      .flat()
      .flatMap((row) => [row[0], row[1]])
  )
)

describe('the example has words of its own', () => {
  it('shares no line with the reader’s tables, in either language', () => {
    const taken = new Set<string>(own)
    expect(Object.keys(EXAMPLE_LINES).sort()).toEqual([...KIND_IDS, 'any'].sort())
    for (const [en, ko] of Object.values(EXAMPLE_LINES)) {
      expect(taken.has(en), en).toBe(false)
      expect(taken.has(ko), ko).toBe(false)
      expect(honestyViolations(en), en).toEqual([])
      expect(ko, en).toMatch(/[가-힣]/)
    }
  })

  it('puts it on the day of the card only, on the page and in the calendar file, and changes no other month', () => {
    const month = makeMonth('2026-12', { acts: true })
    const day = peekDay(month, TODAY)!
    day.note.lines = [day.acts!.do!.text, 'Another line.']
    const before = JSON.stringify(month)
    for (const [L, i] of [
      ['en', 0],
      ['ko', 1],
    ] as const) {
      const line = EXAMPLE_LINES[day.acts!.do!.kind!][i]
      const out = withExampleLine(month, TODAY, L)
      const shown = out.days.find((d) => d.iso === day.iso)!
      expect(shown.acts!.do!.text).toBe(line)
      expect(shown.note.lines).toEqual([line, 'Another line.'])
      // The mark and every reason stay the ones of the engine.
      expect({ ...shown, acts: null, note: null }).toEqual({ ...day, acts: null, note: null })
      expect(shown.acts!.do!.why).toBe(day.acts!.do!.why)
      expect(out.days.filter((d) => d.iso !== day.iso)).toEqual(
        month.days.filter((d) => d.iso !== day.iso)
      )
    }
    expect(JSON.stringify(month)).toBe(before)
  })

  it('leaves a month saved before the lines as it is', () => {
    const month = makeMonth('2026-12')
    expect(withExampleLine(month, TODAY, 'en')).toBe(month)
  })
})
