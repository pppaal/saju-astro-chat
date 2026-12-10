/**
 * 신년 리포트 프롬프트 계약(v2) — ko/en 이 나란히 있고, JSON 출력 모양 · 두 체계 엮기 ·
 * 수렴 뼈대 · 안전 규칙이 두 언어 모두에 있다.
 */
import { describe, it, expect } from 'vitest'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { formatYearReportFacts } from '@/lib/destiny/yearReport/format'
import { REPORT_LIMITS, STOCK_PHRASES } from '@/lib/destiny/yearReport/reportSchema'
import {
  buildYearReportSystemPrompt,
  buildYearReportUserPrompt,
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
    expect(EN).not.toMatch(/[가-힣]/)
  })

  it('asks for one JSON object with every schema field and the schema limits', () => {
    for (const p of [EN, KO]) {
      for (const key of [
        '"title"',
        '"oneLine"',
        '"signature"',
        '"threshold"',
        '"yearFrame"',
        '"chapters"',
        '"meetRef"',
        '"try"',
        '"keyDates"',
        '"ref"',
        '"areas"',
        '"closing"',
        '"shareLine"',
      ])
        expect(p, key).toContain(key)
      expect(p).toContain(`≤${REPORT_LIMITS.chapter.saju}`)
      expect(p).toContain(`≤${REPORT_LIMITS.shareLine}`)
    }
    expect(EN).toMatch(/One JSON object only/)
    expect(EN).toMatch(/exactly four items, in the order spring → summer → autumn → winter/)
    expect(EN).toMatch(/"keyDates" has 6–9 items/)
    expect(EN).toMatch(/If the season has a convergence \(cv\), "none" is not allowed/)
    expect(KO).toContain('JSON 객체 하나만')
  })

  it('weaves both systems in every chapter, with the convergences as the spine', () => {
    expect(EN).toMatch(/Every chapter weaves both systems/)
    expect(EN).toMatch(/The convergences are the spine/)
    expect(EN).toMatch(/If sameTexture is yes you may say they point the same way/)
    expect(EN).toMatch(/never call it the same direction/)
    expect(EN).toMatch(/frame it as a choice/)
    expect(EN).toMatch(/each saju month opens when the Sun reaches 15° of a sign/)
    expect(KO).toContain('모든 장은 두 체계를 함께 쓴다')
    expect(KO).toContain('수렴이 뼈대다')
  })

  it('names chapters vividly but honestly, and bans catalog writing and stock lines', () => {
    expect(EN).toMatch(/Titles — vivid, but honest/)
    expect(EN).toMatch(/name the area and the feel of that season's meeting, not the planet/)
    expect(EN).toMatch(/no "Fire Goat", no "Your … Year" template/)
    expect(EN).toMatch(/Never list events\. Never walk month by month/)
    expect(EN).toMatch(/At most three sky events per season/)
    for (const s of STOCK_PHRASES.filter((x) => !/[가-힣]/.test(x))) expect(EN).toContain(s)
    for (const s of STOCK_PHRASES) expect(KO).toContain(s)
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
      /1,300–1,600 words/,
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

  it('keeps ids and engine markers out of the prose', () => {
    expect(EN).toMatch(/Ids go only in meetRef and keyDates\.ref/)
    expect(EN).toMatch(/never print ids \(cv1, dv2, kd04/)
    expect(KO).toContain('id 는 meetRef 와 keyDates.ref 에만')
  })

  it('follows the vars it is given', () => {
    const v = { year: 2028, pillar: '戊申', nameEn: 'Earth Monkey', nameKo: '흙의 원숭이' }
    const p = buildYearReportSystemPrompt('en', v)
    expect(p).toContain('2028 Earth Monkey year report')
    expect(p).toContain('"戊申"')
    expect(p).toContain('no "Fire Goat"') // 이름 금지 줄은 기본 해의 이름을 든다
    expect(yearReportTitle('ko', v)).toBe('2028 흙의 원숭이의 해, 나의 한 해')
    expect(yearReportTitle('en')).toBe('Your 2027 Fire Goat Year')
    expect(DEFAULT_YEAR_REPORT_VARS.pillar).toBe('丁未')
  })
})

describe('buildYearReportUserPrompt', () => {
  it('wraps the facts in <year_facts> and asks for the JSON report', () => {
    const u = buildYearReportUserPrompt('  ## SAJU NATAL\nday_master: 丁  ', 'en')
    expect(u).toBe(
      '<year_facts>\n## SAJU NATAL\nday_master: 丁\n</year_facts>\n\nWrite the report now as one JSON object, from these facts only.'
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

  it('gender other: the luck-cycle pillar itself depends on the convention, so it is not used', () => {
    expect(EN).toContain('changes the luck-cycle pillars themselves, not only their dates')
    expect(EN).toMatch(/do not use the luck cycle at all/)
    expect(EN).toMatch(/The luck cycle is background only/)
    expect(KO).toContain('대운 기둥 자체가 달라진다')
  })

  it('no derived period-to-period relations, no partial "the X months are" lists, role words only', () => {
    expect(EN).toMatch(/Never state a relation between two period pillars/)
    expect(EN).toMatch(/Never write "the X months are …" unless you include every month row/)
    expect(EN).toMatch(/"elements vs the yongsin line"/)
  })

  it('a saju-calm divergence is never a rest window; the lean-in / go-slow picks are gone', () => {
    expect(EN).toMatch(/saju is calm here while the sky is busy/)
    expect(EN).not.toMatch(/Lean in/)
    expect(EN).not.toMatch(/partner-star/)
  })

  it('plain-language guards: banned relation names, calm eclipse note', () => {
    expect(EN).toMatch(/Never print the relation names punishment, harm, break, resentment, void/)
    expect(EN).toMatch(/When an eclipse touches Venus or the Moon, add one calm sentence/)
  })

  it('less repetition: each dated event with its date once outside key dates, past events in motion', () => {
    expect(EN).toMatch(/no stock greetings or sign-offs/)
    expect(EN).toMatch(/Give a dated event with its date only in keyDates and in one chapter/)
    expect(EN).toMatch(/marked \(past\) is described only as already in motion/)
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
