// @vitest-environment node
//
// What the link in our profiles opens (src/lib/social/bioTarget.ts), and every text that speaks of it:
// both must name the same page on every social day.

import { describe, expect, it } from 'vitest'
import { bioLocation, bioTarget } from '@/lib/social/bioTarget'
import { addDays } from '@/lib/social/series'

const ON = {}
const OFF = { YEAR_REPORT_2027: 'off' }

/** every social day from `first` to `last`, both included */
function days(first: string, last: string): string[] {
  const out: string[] = []
  for (let d = first; d <= last; d = addDays(d, 1)) out.push(d)
  return out
}

describe('bioTarget', () => {
  it('names the 2027 page from Dec 26 to Feb 6 and the calendar on every other day', () => {
    const open = days('2026-12-01', '2027-03-31').filter((d) => bioTarget(d, ON).path === '/2027')
    expect(open).toEqual(days('2026-12-26', '2027-02-06'))
    for (const d of ['2026-12-25', '2027-02-07', '2027-12-26', '2030-01-01']) {
      expect(bioTarget(d, ON).path).toBe('/calendar')
    }
  })

  it('never names the 2027 page while it is switched off', () => {
    for (const d of days('2026-12-01', '2027-03-31')) {
      expect(bioTarget(d, OFF)).toEqual(bioTarget('2026-12-01', ON))
    }
  })

  it('gives our own places the marks of GROWTH_MONTH.md', () => {
    for (const place of ['threads', 'instagram', 'tiktok', 'youtube']) {
      expect(bioLocation(place, '2026-12-25', ON)).toBe(
        `/calendar?utm_source=${place}&utm_medium=bio&utm_campaign=bio_cal`
      )
      expect(bioLocation(place, '2026-12-26', ON)).toBe(
        `/2027?utm_source=${place}&utm_medium=bio&utm_campaign=bio_y27`
      )
    }
    // typed with a capital letter, as phones do
    expect(bioLocation('Threads', '2026-12-25', ON)).toBe(
      '/calendar?utm_source=threads&utm_medium=bio&utm_campaign=bio_cal'
    )
  })
})
