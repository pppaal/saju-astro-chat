/** Envelope 5: the table report with the text of an AI beside it. A damaged text opens the table report. */
import { describe, expect, it } from 'vitest'
import type { StoredAi } from '@/lib/destiny/twoReports/ai/types'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'
import { parseYearReportContent } from '@/lib/destiny/yearReport/reportSchema'
import adult from '../../../../fixtures/twoReports/year-single-and-with.json'
import teen from '../../../../fixtures/twoReports/year-under-19.json'

const ADULT = adult as unknown as YearlyReport
const TEEN = teen as unknown as YearlyReport

const AI: StoredAi = {
  lang: 'en',
  version: 'with',
  text: {
    title: 'A year with two names on the list',
    opening: ['The year starts with a talk.'],
    overview: {
      heading: 'Dates to keep',
      lines: [
        { when: 'January 28', text: 'the first talk.' },
        { when: null, text: 'Summer is light.' },
      ],
    },
    parts: [{ heading: 'The talk', paragraphs: ['One.', 'Two.'] }],
    months: {
      heading: 'The twelve months',
      lead: [],
      rows: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, text: `Month ${i + 1}.` })),
    },
    after: [{ heading: 'What is sure', paragraphs: ['The dates.'] }],
  },
  days: [
    {
      kind: 'talk',
      date: '2027-01-28',
      to: null,
      month: 1,
      tone: 'ask',
      title: { en: 'A talk', ko: '이야기하기' },
      note: { en: 'Say it.', ko: '말해요.' },
    },
  ],
  tableMonths: [3],
}
const stored = { answer: 'with' as const, report: ADULT }
const read = (ai: unknown) =>
  parseYearReportContent(JSON.stringify({ v: 5, answer: 'with', report: ADULT, ai }))

describe('the stored report with the text of an AI (envelope 5)', () => {
  it('comes back as it was written', () => {
    const content = serializeYearly({ ...stored, ai: AI })
    expect(content.startsWith('{"v":5,')).toBe(true)
    expect(parseYearReportContent(content)).toEqual({ kind: 'v4', ...stored, ai: AI })
  })

  it('is envelope 4, letter for letter, without such a text', () => {
    const plain = JSON.stringify({ v: 4, ...stored })
    expect(serializeYearly(stored)).toBe(plain)
    expect(serializeYearly({ ...stored, ai: undefined })).toBe(plain)
    expect(parseYearReportContent(plain)).not.toHaveProperty('ai')
  })

  const rows = AI.text.months.rows
  const text = (change: object) => ({ ...AI, text: { ...AI.text, ...change } })
  it.each<[string, unknown]>([
    ['no text at all', undefined],
    ['a string in place of the parts', 'half a tex'],
    ['another language', { ...AI, lang: 'fr' }],
    ['a version nobody writes for', { ...AI, version: 'young' }],
    ['no title', text({ title: ' ' })],
    ['no opening', text({ opening: [] })],
    ['no dates on top', text({ overview: { heading: 'Dates', lines: [] } })],
    ['a part without a paragraph', text({ parts: [{ heading: 'Work', paragraphs: [] }] })],
    ['eleven months', text({ months: { ...AI.text.months, rows: rows.slice(1) } })],
    [
      'the months in another order',
      text({ months: { ...AI.text.months, rows: rows.toReversed() } }),
    ],
    [
      'an empty month',
      text({ months: { ...AI.text.months, rows: [{ month: 1, text: '' }, ...rows.slice(1)] } }),
    ],
    ['nothing after the months', text({ after: [] })],
    ['a day without a date', { ...AI, days: [{ ...AI.days[0], date: 'soon' }] }],
    ['a month 13 from the table', { ...AI, tableMonths: [13] }],
  ])('%s: the table report opens', (_, ai) => {
    const parsed = read(ai)
    expect(parsed).toEqual({ kind: 'v4', ...stored })
    expect(parsed).not.toHaveProperty('ai')
  })

  it('has no text for a version that the table report does not have', () => {
    const parsed = parseYearReportContent(
      JSON.stringify({ v: 5, answer: 'unsaid', report: TEEN, ai: AI })
    )
    expect(parsed).toEqual({ kind: 'v4', answer: 'unsaid', report: TEEN })
  })

  it('is no report when the table report inside is damaged', () => {
    const broken = { v: 5, answer: 'with', report: { ...ADULT, versions: {} }, ai: AI }
    expect(parseYearReportContent(JSON.stringify(broken)).kind).toBe('raw')
  })

  it('a number from the future is not taken for this one', () => {
    expect(parseYearReportContent(JSON.stringify({ v: 6, ...stored, ai: AI })).kind).toBe('raw')
  })
})
