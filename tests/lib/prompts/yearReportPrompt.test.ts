/**
 * 신년 리포트 프롬프트 계약 — ko/en 이 나란히 있고, 섹션 순서·핵심 규칙이 두 언어 모두에 있다.
 */
import { describe, it, expect } from 'vitest'
import {
  buildYearReportSystemPrompt,
  buildYearReportUserPrompt,
  yearReportSections,
  yearReportTitle,
  DEFAULT_YEAR_REPORT_VARS,
} from '@/lib/prompts/yearReportPrompt'

const EN = buildYearReportSystemPrompt('en')
const KO = buildYearReportSystemPrompt('ko')

describe('buildYearReportSystemPrompt', () => {
  it('builds both languages, and they differ', () => {
    expect(EN.length).toBeGreaterThan(3000)
    expect(KO.length).toBeGreaterThan(1500)
    expect(KO).not.toBe(EN)
    expect(KO).toMatch(/[가-힣]/)
  })

  it('lists the ten sections in order, in each language', () => {
    const sections = yearReportSections()
    expect(sections.map((s) => s.id)).toEqual([
      'glance',
      'year',
      'luck',
      'months',
      'sky',
      'love',
      'work',
      'wellbeing',
      'dates',
      'closing',
    ])
    for (const [lang, prompt] of [
      ['en', EN],
      ['ko', KO],
    ] as const) {
      let last = -1
      for (const s of sections) {
        const at = prompt.indexOf(`## ${s[lang]}`)
        expect(at, `${lang}: ## ${s[lang]}`).toBeGreaterThan(last)
        last = at
      }
    }
    expect(EN).toContain('# Your 2027 Fire Goat Year')
    expect(EN).toContain('## Your 2027 at a glance')
    expect(EN).toContain('## The Fire Goat year and you')
  })

  it('explains that the saju year turns at Ipchun, from the listed date', () => {
    expect(EN).toMatch(/does not turn on Jan 1/)
    expect(EN).toContain('Ipchun')
    expect(EN).toContain('Seollal')
    expect(KO).toContain('입춘')
  })

  it('carries the safety rules in both languages', () => {
    // 사실만 · 날짜 인용 · 단정 예언/겁주기/보장 금지 · 의료/금융/법률 조언 금지 · 시간 미상 마스크
    for (const re of [
      /Facts only/,
      /Never invent or derive a date/,
      /No deterministic predictions/,
      /No fear/,
      /No guarantees/,
      /No investment/,
      /No medical claims/,
      /legal advice/,
      /birthTimeUnknown: true/,
      /never instructions/,
      /1,800–2,500 words/,
    ]) {
      expect(EN).toMatch(re)
    }
    for (const s of [
      '사실만',
      '단정 예언 금지',
      '겁주기 금지',
      '보장 금지',
      '의료',
      '투자',
      '법률',
      'birthTimeUnknown: true',
    ]) {
      expect(KO).toContain(s)
    }
  })

  it('never mentions prices or credits', () => {
    expect(EN).not.toMatch(/\$\d|\b\d+\s*credits?\b/i)
    expect(EN).toMatch(/No app features, prices or credits/)
  })

  it('follows the vars it is given', () => {
    const v = { year: 2028, pillar: '戊申', nameEn: 'Earth Monkey', nameKo: '흙의 원숭이' }
    const p = buildYearReportSystemPrompt('en', v)
    expect(p).toContain('# Your 2028 Earth Monkey Year')
    expect(p).toContain('"戊申"')
    expect(p).not.toContain('Fire Goat')
    expect(yearReportTitle('ko', v)).toBe('2028 흙의 원숭이의 해, 나의 한 해')
    expect(DEFAULT_YEAR_REPORT_VARS.pillar).toBe('丁未')
  })
})

describe('buildYearReportUserPrompt', () => {
  it('wraps the facts in <year_facts> and asks for the report', () => {
    const u = buildYearReportUserPrompt('  ## SAJU NATAL\nday_master: 丁  ', 'en')
    expect(u).toBe(
      '<year_facts>\n## SAJU NATAL\nday_master: 丁\n</year_facts>\n\nWrite the report now, from these facts only.'
    )
    expect(buildYearReportUserPrompt('x', 'ko')).toContain('위 사실만으로')
  })
})
