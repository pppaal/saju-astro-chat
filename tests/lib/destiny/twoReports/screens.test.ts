/** The small pieces between the stored report and its screens. */
import { describe, expect, it } from 'vitest'
import { calendarEvents } from '@/lib/destiny/twoReports/calendarFile'
import { inLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { rememberVersion, versionToOpen } from '@/lib/destiny/twoReports/openVersion'
import { balancedLines } from '@/lib/destiny/twoReports/sharePicture'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'
import { parseYearReportContent } from '@/lib/destiny/yearReport/reportSchema'
import adult from '../../../fixtures/twoReports/year-single-and-with.json'
import teen from '../../../fixtures/twoReports/year-under-19.json'

const ADULT = adult as unknown as YearlyReport
const TEEN = teen as unknown as YearlyReport
const HANGUL = /[가-힣]/

describe('the stored report (envelope v4)', () => {
  it('comes back as it was written', () => {
    expect(parseYearReportContent(serializeYearly({ answer: 'with', report: ADULT }))).toEqual({
      kind: 'v4',
      answer: 'with',
      report: ADULT,
    })
  })

  it.each([
    ['another version of the page data', { v: 4, answer: 'single', report: { ...ADULT, v: 2 } }],
    ['no version inside', { v: 4, answer: 'single', report: { ...ADULT, versions: {} } }],
    ['a hole', { v: 4, answer: 'single', report: { ...ADULT, versions: { single: { top: {} } } } }],
    ['no report', { v: 4, answer: 'single' }],
  ])('%s is not taken for a report', (_, envelope) => {
    expect(parseYearReportContent(JSON.stringify(envelope)).kind).not.toBe('v4')
  })

  it('an unknown answer counts as none', () => {
    const text = JSON.stringify({ v: 4, answer: 'married', report: ADULT })
    expect(parseYearReportContent(text)).toMatchObject({ kind: 'v4', answer: 'unsaid' })
  })
})

describe('one language for the browser', () => {
  it('leaves no pair and no word of the other language', () => {
    const en = JSON.stringify(inLanguage(ADULT, 'en'))
    expect(en).not.toMatch(HANGUL)
    expect(en).not.toContain('"ko"')
    expect(inLanguage(ADULT, 'ko').versions.single?.top.label).toMatch(HANGUL)
  })

  it('keeps a month and its day on one line', () => {
    expect(inLanguage({ en: 'See you on August 3 at 7.', ko: '' }, 'en')).toBe(
      'See you on August\u00a03 at 7.'
    )
    expect(inLanguage({ en: '', ko: '7월 7일~26일에 만나요.' }, 'ko')).toBe(
      '7월\u00a07일\u2060~\u206026일에 만나요.'
    )
  })

  it('keeps a Korean ending with the quotation in front of it', () => {
    expect(inLanguage({ en: '', ko: '“아무거나 괜찮아”를 그만두는 해' }, 'ko')).toBe(
      '“아무거나 괜찮아”\u2060를 그만두는 해'
    )
  })
})

describe('which version opens', () => {
  it('the one that was asked for, else the one of the answer', () => {
    expect(versionToOpen(ADULT, 'single')).toBe('single')
    expect(versionToOpen(ADULT, 'with')).toBe('with')
    expect(versionToOpen(ADULT, 'single', 'with')).toBe('with')
    expect(versionToOpen(ADULT, 'with', 'nonsense')).toBe('with')
    expect(versionToOpen(TEEN, 'with', 'single')).toBe('young')
  })

  it('is remembered for this one report only', () => {
    expect(rememberVersion('ckreport0001', 'with')).toMatch(
      /^report-version=with; path=\/year-report\/ckreport0001; max-age=\d+; samesite=lax$/
    )
  })
})

describe('the calendar file', () => {
  const version = ADULT.versions.single!
  const events = calendarEvents('ckreport0001', version, 'en')

  it('has every marked day once, as a whole day, under the same name every time', () => {
    expect(events).toHaveLength(version.calendar.days.length)
    expect(new Set(events.map(({ uid }) => uid)).size).toBe(events.length)
    expect(events.every(({ allDay }) => allDay)).toBe(true)
    expect(events[0]).toMatchObject({
      uid: 'ckreport0001-20270130-slow@destinypal.com',
      start: '20270130',
      end: '20270131',
    })
    expect(events.find(({ start }) => start === '20270203')?.end).toBe('20270305')
  })

  it('says in each entry that it is a reading', () => {
    for (const { desc } of events) expect(desc).toMatch(/\n\nA reading, not a promise\.$/)
  })
})

describe('the line on the picture', () => {
  const letters = (part: string) => part.length * 20
  it('breaks evenly and never inside a word', () => {
    expect(balancedLines('Who is this person?', 800, letters)).toEqual(['Who is this person?'])
    const lines = balancedLines('My chart drew this person. Who do I know?', 760, letters)
    expect(lines.join(' ')).toBe('My chart drew this person. Who do I know?')
    expect(lines).toHaveLength(2)
    expect(lines[1].split(' ').length).toBeGreaterThan(1)
  })
})
