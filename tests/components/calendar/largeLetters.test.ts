/**
 * Letters set larger (160 %) ran out of fixed boxes: day numbers, the "Today" leaf, the months of 2027.
 * A box around letters is measured in rem, so it grows with them, and the small months take fewer columns.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8')
const SHEETS = {
  calendar: read('src/components/calendar/fortune/FortuneCalendar.module.css'),
  year: read('src/components/yearReport/yearCalendar.module.css'),
}

/** Every value a property gets in the blocks of exactly this selector. */
function values(sheet: keyof typeof SHEETS, selector: string, property: string): string[] {
  const name = selector.replace(/[.]/g, '\\.')
  return [...SHEETS[sheet].matchAll(new RegExp(`(?:^|\\n)\\s*${name} \\{([^}]*)\\}`, 'g'))].flatMap(
    (block) =>
      [...block[1].matchAll(new RegExp(`(?:^|\\n)\\s*${property}: ([^;]+);`, 'g'))].map((m) => m[1])
  )
}

describe('boxes around letters grow with the letters', () => {
  it.each<[keyof typeof SHEETS, string, string]>([
    ['calendar', '.chip', 'width'],
    ['calendar', '.chip', 'height'],
    ['calendar', '.sheet .chip', 'width'],
    ['calendar', '.cb', 'line-height'],
    ['calendar', '.wd', 'line-height'],
    ['calendar', '.cell', 'height'],
    ['calendar', '.num', 'width'],
    ['calendar', '.num', 'height'],
    ['calendar', '.mhead', 'min-height'],
    ['year', '.mc', 'height'],
    ['year', '.c .n', 'width'],
  ])('%s %s: %s', (sheet, selector, property) => {
    const found = values(sheet, selector, property)
    expect(found.length).toBeGreaterThan(0)
    for (const value of found) expect(value).toMatch(/rem/)
  })

  it('no fixed height for the line with the name of the month', () => {
    expect(values('calendar', '.mhead', 'height')).toEqual([])
  })

  it('the small months of 2027 give up a column before their numbers touch', () => {
    const [columns] = values('year', '.wallGrid', 'grid-template-columns')
    expect(columns).toMatch(/auto-fill, minmax\(max\(\d+rem/)
  })
})
