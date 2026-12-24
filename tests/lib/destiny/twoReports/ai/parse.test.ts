import { describe, expect, it } from 'vitest'
import { parseAnswer } from '@/lib/destiny/twoReports/ai/parse'
import type { AiLang } from '@/lib/destiny/twoReports/ai/types'
import { PEOPLE, sheetOf, textOf } from './texts'

const MONTHS =
  'January February March April May June July August September October November December'.split(' ')

/** The smallest text that has every part. */
const small = ({
  title = '# A headline',
  opening = 'One. Two.',
  list = '**July 13:** your best day for love.\nFrom November 3 on, ask for more.',
  parts = ['## The day\nIt is evening.', '## Work\nYou ask.', '## Money\nYou wait.'],
  months = MONTHS.map((month) => `**${month}** Something in ${month}.`).join('\n'),
  after = '## What is sure\nThe dates are.',
} = {}): string =>
  [title, opening, `## The dates\n${list}`, ...parts, `## The months\n${months}`, after].join(
    '\n\n'
  )

const detailsOf = (text: string, lang: AiLang = 'en') =>
  parseAnswer(text, lang).faults.map(({ detail }) => detail)

describe('a text in the form that was asked for', () => {
  it.each(PEOPLE)('text %i has every part', (person) => {
    const { report, faults } = parseAnswer(textOf(person), sheetOf(person).lang)
    expect(faults).toEqual([])
    expect(report?.overview.lines.length).toBeGreaterThan(2)
    expect(report?.overview.lines.length).toBeLessThanOrEqual(6)
    expect(report?.overview.lines.every(({ text }) => text)).toBe(true)
    expect(report?.parts.length).toBeGreaterThan(2)
    expect(report?.months.rows.map(({ month }) => month)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ])
    // Nothing of the marks is left on the page.
    expect(JSON.stringify(report)).not.toMatch(/\*|##|`/)
  })

  it('loses no words between the title and the end', () => {
    const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '')
    for (const person of PEOPLE) {
      const { lang } = sheetOf(person)
      const { report } = parseAnswer(textOf(person), lang)
      if (!report) throw new Error('no report')
      const { title, opening, overview, parts, months, after } = report
      const name = (month: number) => (lang === 'ko' ? `${month}월` : MONTHS[month - 1])
      const all = [
        title,
        ...opening,
        overview.heading,
        ...overview.lines.flatMap(({ when, text }) => [when ?? '', text]),
        ...parts.flatMap(({ heading, paragraphs }) => [heading, ...paragraphs]),
        months.heading,
        ...months.lead,
        ...months.rows.flatMap(({ month, text }) => [name(month), text]),
        ...after.flatMap(({ heading, paragraphs }) => [heading, ...paragraphs]),
      ]
      expect(letters(all.join(''))).toBe(letters(textOf(person)))
    }
  })

  it('takes the date of a line apart from its words', () => {
    const lines = parseAnswer(
      small({
        list: [
          '**July 13:** your best day for love.',
          '- **April 25 to May 9** — go slowly.',
          'Friday, November 5: ask at work.',
          'From November 3 on, ask for more.',
          '**Go slowly:** April 25 to May 9.',
        ].join('\n'),
      }),
      'en'
    ).report?.overview.lines
    expect(lines).toEqual([
      { when: 'July 13', text: 'your best day for love.' },
      { when: 'April 25 to May 9', text: 'go slowly.' },
      { when: 'Friday, November 5', text: 'ask at work.' },
      { when: null, text: 'From November 3 on, ask for more.' },
      { when: null, text: 'Go slowly: April 25 to May 9.' },
    ])
  })
})

describe('other ways to write the same form', () => {
  const rows = (write: (month: string, i: number) => string) =>
    parseAnswer(small({ months: MONTHS.map(write).join('\n') }), 'en').report?.months.rows

  it.each<[string, (month: string, i: number) => string]>([
    ['a colon', (month) => `**${month}:** Something.`],
    ['a list', (month) => `- **${month}** Something.`],
    ['numbers', (month, i) => `${i + 1}. **${month}** Something.`],
    ['a dash', (month) => `**${month}** — Something.`],
    ['small headings', (month) => `### ${month}\nSomething.`],
    ['no bold', (month) => `${month}: Something.`],
    ['empty lines', (month) => `**${month}**\n\nSomething.\n`],
  ])('the months with %s', (_, write) => {
    expect(rows(write)).toEqual(MONTHS.map((_, i) => ({ month: i + 1, text: 'Something.' })))
  })

  it('takes a bold date inside the months as a line of the month before it', () => {
    const read = rows((month) => `**${month}** Something.\n**${month} 14:** ask.`)
    expect(read?.[0]).toEqual({ month: 1, text: 'Something. January 14: ask.' })
  })

  it('throws away what stands before the title, code fences and rules', () => {
    const text = `Here is your report.\n\n\`\`\`markdown\n${small()}\n---\n\`\`\``
    const { report, faults } = parseAnswer(text, 'en')
    expect(faults).toEqual([])
    expect(JSON.stringify(report)).not.toContain('Here is your report')
    expect(report).toEqual(parseAnswer(small(), 'en').report)
  })

  it('reads the ends of lines of another system', () => {
    expect(parseAnswer(small().replace(/\n/g, '\r\n'), 'en')).toEqual(parseAnswer(small(), 'en'))
  })

  it('lets a month name in a story be a month name in a story', () => {
    const parts = ['## A\nMay is quiet.\nMarch 5 is good.', '## B\nb', '## C\nc']
    const { report, faults } = parseAnswer(small({ parts }), 'en')
    expect(faults).toEqual([])
    expect(report?.parts[0].paragraphs).toEqual(['May is quiet.', 'March 5 is good.'])
  })
})

describe('what is missing', () => {
  it('no title, or two', () => {
    for (const title of ['No title', '# One\n\n# Two']) {
      expect(parseAnswer(small({ title }), 'en').report).toBeNull()
      expect(detailsOf(small({ title }))[0]).toContain('# <headline>')
    }
  })

  it('no opening', () => {
    expect(parseAnswer(small({ opening: '' }), 'en').report).toBeNull()
    expect(detailsOf(small({ opening: '' }))).toEqual([expect.stringContaining('sentences')])
  })

  it('a list without a date, and one that is too long', () => {
    expect(detailsOf(small({ list: 'Be patient.\nAsk for more.' }))).toHaveLength(1)
    const list = Array.from({ length: 7 }, (_, i) => `**July ${i + 1}:** good.`).join('\n')
    expect(detailsOf(small({ list }))).toEqual([expect.stringContaining('7 lines')])
  })

  it('too few parts', () => {
    expect(detailsOf(small({ parts: ['## The day\nIt is evening.'] }))).toEqual([
      expect.stringContaining('4 parts'),
    ])
  })

  it('a heading without a text', () => {
    const parts = ['## The day', '## Work\nYou ask.', '## Money\nYou wait.']
    expect(parseAnswer(small({ parts }), 'en').report).toBeNull()
  })

  it('one month: an empty row and its fault, and the report stays', () => {
    const months = MONTHS.filter((month) => month !== 'May').map((month) => `**${month}** a.`)
    const { report, faults } = parseAnswer(small({ months: months.join('\n') }), 'en')
    expect(faults).toEqual([
      { code: 'form', month: 5, detail: 'the line of this month is missing.' },
    ])
    expect(report?.months.rows[4]).toEqual({ month: 5, text: '' })
  })

  it('months out of order or twice: no report', () => {
    for (const order of [
      [1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    ]) {
      const months = order.map((i) => `**${MONTHS[i]}** a.`).join('\n')
      const { report, faults } = parseAnswer(small({ months }), 'en')
      expect(report).toBeNull()
      expect(faults.map(({ month }) => month)).toEqual([null])
    }
  })

  it('no last part, because the text was cut off', () => {
    expect(parseAnswer(small({ after: '' }), 'en').report).toBeNull()
    expect(detailsOf(small({ after: '' }))).toEqual([expect.stringContaining('last part')])
  })

  it('says it in Korean for a Korean text', () => {
    expect(detailsOf('안녕하세요', 'ko').every((detail) => /[가-힣]/.test(detail))).toBe(true)
  })
})
