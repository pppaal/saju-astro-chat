/**
 * 신년 리포트 생성 뒤 검사 — 본문 날짜·시각은 사실표에 있는 것만, 한자는 세운 한 번,
 * EN 에 한글 없음, ## 섹션 제목 모두. 원어·will·분량은 경고만. 로그 요약엔 날짜 문자열이 없다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  summarizeYearReportCheck,
  validateYearReport,
  yearReportRetryInstruction,
} from '@/lib/destiny/yearReport/validate'
import { yearReportSections, yearReportTitle } from '@/lib/prompts/yearReportPrompt'

const FACTS = [
  '# 2027 YEAR REPORT FACTS · saju year 丁未 · every date is YYYY-MM-DD in America/New_York',
  'starts at Ipchun (立春, Start of Spring): 2027-02-03 20:46 (UTC 2027-02-04T01:46:24Z)',
  'not the saju new year: calendar 2027-01-01; Seollal (Korean Lunar New Year) 2027-02-07',
  'M1 壬寅 2027-02-03 → last day 2027-03-05',
  '  Pluto(t) [sextile] Venus: exact ≈2027-12-04',
  'next saju year starts 2028-02-04 02:31',
  'solar return 2027: 2027-03-12 15:17',
].join('\n')

const INPUT = {
  factsText: FACTS,
  lang: 'en' as const,
  yearPillar: '丁未',
  targetYear: 2027,
}

function report(body: string): string {
  const heads = yearReportSections().map((s) => `## ${s.en}\n\nText.`)
  return `# ${yearReportTitle('en')}\n\n${body}\n\n${heads.join('\n\n')}\n`
}

describe('validateYearReport (en)', () => {
  it('passes a report whose dates and clock times all come from the facts', () => {
    const c = validateYearReport(
      report(
        'Your year turns on Feb 3 at 8:46 PM, at Ipchun — 丁未. Seollal falls on Feb 7. The next year opens Feb 4, 2028 at 2:31 AM. Around Dec 4 Pluto meets Venus. Your solar return is Mar 12 at 3:17 PM.'
      ),
      INPUT
    )
    expect(c.problems).toEqual([])
    expect(c.ok).toBe(true)
  })

  it('flags a date or clock time that is not in the facts', () => {
    const c = validateYearReport(
      report('Your birthday week starts Mar 13, and Ipchun lands at 9:15 PM on Feb 4, 2027.'),
      INPUT
    )
    expect(c.ok).toBe(false)
    expect(c.problems.filter((p) => p.kind === 'date').map((p) => p.detail)).toEqual([
      'Mar 13',
      'Feb 4, 2027',
    ])
    expect(c.problems.find((p) => p.kind === 'clock')?.detail).toBe('9:15 PM')
  })

  it('a full date must match its year exactly; a bare month-day may match any year', () => {
    expect(validateYearReport(report('See Feb 4.'), INPUT).ok).toBe(true) // 2028-02-04
    expect(validateYearReport(report('See Feb 4, 2027.'), INPUT).ok).toBe(false)
  })

  it('only the year pillar, once, may be written in Chinese characters; no Hangul in EN', () => {
    expect(validateYearReport(report('丁未 and 丁未 again.'), INPUT).problems[0].kind).toBe('cjk')
    expect(validateYearReport(report('Your day 丁酉.'), INPUT).problems[0]).toMatchObject({
      kind: 'cjk',
      detail: '丁酉',
    })
    expect(validateYearReport(report('입춘 is Feb 3.'), INPUT).problems[0].kind).toBe('hangul')
  })

  it('a missing ## section heading is a problem', () => {
    const text = report('Feb 3.').replace('## Key dates', '## Dates')
    const c = validateYearReport(text, INPUT)
    expect(c.problems).toEqual([{ kind: 'heading', detail: 'Key dates' }])
  })

  it('jargon, "will", ISO dates and length are warnings only', () => {
    const c = validateYearReport(
      report('A punishment pattern will show on 2027-02-03 with Seven Killings energy.'),
      INPUT
    )
    expect(c.ok).toBe(true)
    expect(c.warnings.map((w) => w.kind).sort()).toEqual(['iso_date', 'jargon', 'length', 'will'])
  })

  it('log summary carries counts only — never the offending date strings', () => {
    const c = validateYearReport(report('Mar 13 and Mar 11 at 9:15 PM.'), INPUT)
    const sum = summarizeYearReportCheck(c)
    expect(sum).toMatchObject({ date: 2, clock: 1 })
    expect(JSON.stringify(sum)).not.toMatch(/Mar|9:15/)
  })

  it('retry instruction names the problems and asks for the whole report again', () => {
    const c = validateYearReport(report('Mar 13.'), INPUT)
    const en = yearReportRetryInstruction(c, 'en')
    expect(en).toContain('dates not in the facts: Mar 13')
    expect(en).toContain('Rewrite the whole report')
    expect(yearReportRetryInstruction(c, 'ko')).toContain('사실표에 없는 날짜: Mar 13')
  })
})

describe('validateYearReport (ko)', () => {
  const ko = { ...INPUT, lang: 'ko' as const }
  const koReport = (body: string) =>
    `# ${yearReportTitle('ko')}\n\n${body}\n\n${yearReportSections()
      .map((s) => `## ${s.ko}\n\n글.`)
      .join('\n\n')}\n`

  it('Korean dates and 오전/오후 clocks are checked the same way', () => {
    expect(validateYearReport(koReport('2월 3일 오후 8시 46분에 바뀌어요.'), ko).ok).toBe(true)
    const c = validateYearReport(koReport('3월 13일 오후 9시에.'), ko)
    expect(c.problems.map((p) => p.kind)).toEqual(['date', 'clock'])
  })
})
