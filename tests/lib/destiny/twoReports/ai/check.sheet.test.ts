/**
 * The AI copies from its fact sheet: a line taken from there word for word may never be a fault. This is
 * where the sheet and the check would drift apart first.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkAnswer } from '@/lib/destiny/twoReports/ai/check'
import type { FactSheet } from '@/lib/destiny/twoReports/ai/types'
import { PEOPLE, textOf } from './texts'

const read = (name: string): string =>
  readFileSync(join(process.cwd(), 'tests/fixtures/twoReports/sheet', name), 'utf8')
const sheets = PEOPLE.map(
  (person): FactSheet => ({
    ...(JSON.parse(read(`${person}.json`)) as Omit<FactSheet, 'text'>),
    text: read(`${person}.txt`),
  })
)

describe('the check and the real fact sheets', () => {
  it.each(sheets.map((sheet, i) => [i + 1, sheet] as const))(
    'person %i: no line of the sheet is a fault',
    (_, sheet) => {
      const lines = sheet.text.replace(/^#+ */gm, '').split('\n').filter(Boolean)
      expect(lines.length).toBeGreaterThan(100)
      const { faults, named } = checkAnswer(`# a\n\nb\n\n## c\n${lines.join('\n')}`, sheet)
      const ofTheWhole = ['form', 'length', 'repeat']
      expect(faults.filter(({ code }) => !ofTheWhole.includes(code))).toEqual([])
      // Every day of the list stands in the text, so the reader of dates has to find it there.
      expect(sheet.days.filter((day) => !named.includes(day))).toEqual([])
    }
  )

  it('finds the days of an older calculation', () => {
    // The texts were written from older facts of the same people.
    for (const [i, sheet] of sheets.entries()) {
      const codes = checkAnswer(textOf(PEOPLE[i]), sheet).faults.map(({ code }) => code)
      expect(codes).toContain('date')
      expect(codes).toContain('hardWeek')
      expect(codes).not.toContain('weekday')
      expect(codes).not.toContain('word')
    }
  })
})
