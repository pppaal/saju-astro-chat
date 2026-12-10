/**
 * 신년 리포트 프롬프트 계약 — ko/en 이 나란히 있고, 섹션 순서·핵심 규칙이 두 언어 모두에 있다.
 */
import { describe, it, expect } from 'vitest'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { formatYearReportFacts } from '@/lib/destiny/yearReport/format'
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
      /1,600–2,000 words/,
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

describe('content rules from the sample review', () => {
  it('Lunar New Year: both dates are required when the facts list two', () => {
    expect(EN).toMatch(/you must give both/)
    expect(EN).toContain('Feb 6 on most US calendars; Seollal in Korea falls on Feb 7 this year')
    expect(KO).toContain('반드시 둘 다')
  })

  it('gender other: the luck-cycle pillar itself depends on the convention, and stays in its section', () => {
    expect(EN).toContain('changes the luck-cycle pillars themselves, not only their dates')
    expect(EN).toMatch(/never call a month the loudest/)
    expect(EN).not.toMatch(/their start dates are one reading/)
    expect(KO).toContain('대운 기둥 자체가 달라진다')
  })

  it('no derived period-to-period relations, no partial "the X months are" lists, role words only', () => {
    expect(EN).toMatch(/Never state a relation between two period pillars/)
    expect(EN).toMatch(/Never write "the X months are …" unless you include every month row/)
    expect(EN).toMatch(/"elements vs the yongsin line" row/)
  })

  it('quiet windows only when both systems are quiet; engine picks for lean-in / go-slow', () => {
    expect(EN).toMatch(/saju is calm here while the sky is busy/)
    expect(EN).toMatch(/- \*\*Lean in:\*\*/)
    expect(EN).toMatch(/- \*\*Go slow:\*\*/)
  })

  it('plain-language guards: banned relation names, neutral partner framing, calm eclipse note', () => {
    expect(EN).toMatch(/Never print the relation names punishment, harm, break, resentment, void/)
    expect(EN).toMatch(/Never describe a partner as pressure/)
    expect(EN).toMatch(/When an eclipse touches Venus or the Moon, add one calm sentence/)
  })

  it('less sameness and repetition: own titles, no stock lines, each dated event once, past events', () => {
    expect(EN).toMatch(/not from the ten-god meaning alone/)
    expect(EN).toMatch(/no stock greetings or sign-offs/)
    expect(EN).toMatch(/Describe each dated event in full, with its date, once/)
    expect(EN).toMatch(/marked \(past\) is described only as already in motion/)
    expect(EN).toMatch(/at most two of that month's sky events/)
  })
})

describe('mask markers match the facts text of the same language', () => {
  const NOW = new Date('2027-01-20T17:00:00Z')
  const people = [
    // 시간 미상 · 일주가 22:53 에 바뀜 · 성별 기타
    {
      birthDate: '1988-11-02',
      birthTimeUnknown: true,
      gender: 'other',
      latitude: 34.0522,
      longitude: -118.2437,
      timezone: 'America/Los_Angeles',
    },
    // 시간 미상 · 대운 시작 나이가 출생 시각에 달림
    {
      birthDate: '1966-04-05',
      birthTimeUnknown: true,
      gender: 'female',
      latitude: 40.7128,
      longitude: -74.006,
      timezone: 'America/New_York',
    },
  ]
  const MARKERS = {
    en: [
      { facts: /if born \d\d:\d\d or later/, prompt: 'if born … or later' },
      { facts: /# Gender other\/not given/, prompt: '# Gender other/not given' },
      {
        facts: /# luck-cycle timing depends on the birth time/,
        prompt: '# luck-cycle timing depends on the birth time',
      },
      { facts: /birthTimeUnknown: true/, prompt: 'birthTimeUnknown: true' },
    ],
    ko: [
      { facts: /\d\d:\d\d 이후 출생이면/, prompt: '… 이후 출생이면 …' },
      { facts: /# 성별 기타\/미입력/, prompt: '# 성별 기타/미입력' },
      { facts: /# 대운의 때가 출생 시각에 달림/, prompt: '# 대운의 때가 출생 시각에 달림' },
      { facts: /birthTimeUnknown: true/, prompt: 'birthTimeUnknown: true' },
    ],
  } as const

  for (const lang of ['en', 'ko'] as const) {
    it(`${lang}: every mask trigger the prompt quotes appears in ${lang} facts`, async () => {
      const texts = await Promise.all(
        people.map(async (p) =>
          formatYearReportFacts(await buildYearReportFacts(p, { now: NOW, astro: false }), lang)
        )
      )
      const all = texts.join('\n')
      const prompt = buildYearReportSystemPrompt(lang)
      for (const m of MARKERS[lang]) {
        expect(all, String(m.facts)).toMatch(m.facts)
        expect(prompt, m.prompt).toContain(m.prompt)
      }
    })
  }
})
