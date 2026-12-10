/**
 * 신년 리포트 공유 — 제목 + "한눈에" 부분만, 출생 정보가 보이는 문장은 통째로 빠진다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  buildYearReportShare,
  extractGlanceSection,
  markdownToPlain,
  scrubBirthMentions,
} from '@/lib/destiny/yearReport/share'
import type { YearReportBirthSnapshot } from '@/lib/destiny/yearReport/input'

const SNAP: YearReportBirthSnapshot = {
  v: 1,
  birthDate: '1994-03-12',
  birthTime: '14:20',
  timeUnknown: false,
  gender: 'female',
  latitude: 41.8781,
  longitude: -87.6298,
  birthTz: 'America/Chicago',
  cityUnknown: false,
  datesTz: 'America/New_York',
}

const REPORT = `# Your 2027 Fire Goat Year

## Your 2027 at a glance

Your 2027 starts **Feb 3** at 8:46 PM. Born on March 12, 1994, you meet a year of *steady fire*.
- You turn 33 this year, and the Goat asks for patience.
- Spring is for building; autumn is for rest.
Your 2:20 PM birth hour adds a reflective streak. The year favors [steady work](https://evil.example).

## The Fire Goat year and you

Your day master is yin Fire, born 1994-03-12 at 14:20 in Chicago.

### Feb 3 – Mar 4 · Beginnings
More text.
`

describe('extractGlanceSection', () => {
  it('takes only the glance section (stops at the next ## heading)', () => {
    const g = extractGlanceSection(REPORT)!
    expect(g.startsWith('Your 2027 starts')).toBe(true)
    expect(g).not.toContain('The Fire Goat year and you')
    expect(g).not.toContain('Chicago')
  })
  it('null when the report has no glance section', () => {
    expect(extractGlanceSection('# Title\n\n## Something else\n\ntext')).toBeNull()
  })
})

describe('markdownToPlain', () => {
  it('strips markdown marks and keeps link text only', () => {
    expect(markdownToPlain('**Bold** and *soft* [x](https://a.b)\n- item')).toBe(
      'Bold and soft x\n• item'
    )
  })
})

describe('scrubBirthMentions', () => {
  it('drops every sentence that shows the birth date, year, time or age', () => {
    const out = scrubBirthMentions(markdownToPlain(extractGlanceSection(REPORT)!), SNAP, 2027)
    expect(out).toContain('Your 2027 starts Feb 3 at 8:46 PM.')
    expect(out).toContain('Spring is for building; autumn is for rest.')
    expect(out).toContain('The year favors steady work.')
    for (const leak of ['1994', 'March 12', '2:20', '33', 'evil.example']) {
      expect(out).not.toContain(leak)
    }
  })
  it('catches ISO dates, 24h clock and Korean date forms', () => {
    const t = '첫 문장. 1994-03-12 생. 3월 12일에 태어난 당신. 14:20 출생. 33세의 한 해. 끝.'
    expect(scrubBirthMentions(t, SNAP, 2027)).toBe('첫 문장. 끝.')
  })
})

describe('buildYearReportShare', () => {
  it('title + scrubbed glance only', () => {
    const p = buildYearReportShare(REPORT, SNAP, 'en')!
    expect(p.title).toBe('Your 2027 Fire Goat Year')
    expect(p.description).not.toMatch(/1994|March 12|2:20|14:20|Chicago|America\//)
    expect(p.description).not.toContain('Beginnings')
  })
  it('nothing to share when the glance section is missing', () => {
    expect(buildYearReportShare('# T\n\nno sections', SNAP, 'en')).toBeNull()
  })
})
