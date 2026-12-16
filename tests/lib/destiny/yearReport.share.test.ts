/**
 * 신년 리포트 공유 — 제목 + 엔진 사실 요약만(입춘에 시작 · 세운 · 일간 한 줄 · 눈여겨볼 달).
 * 입춘 시각은 싣지 않는다(산 사람 tz 의 시각이라 사는 지역이 드러난다).
 * 모델이 쓴 본문은 싣지 않으므로 생일·출생 시각·나이·솔라 리턴이 어떤 표기로도 새지 않는다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { buildYearReportShare } from '@/lib/destiny/yearReport/share'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { snapshotToFactsInput, type YearReportBirthSnapshot } from '@/lib/destiny/yearReport/input'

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

const NOW = new Date('2027-01-20T17:00:00Z')

async function factsFor(snap: YearReportBirthSnapshot) {
  return buildYearReportFacts(snapshotToFactsInput(snap), {
    now: NOW,
    targetYear: 2027,
    astro: false,
  })
}

/** 생일(±1일, 솔라 리턴 포함)·출생 연도·출생 시각·나이를 어떤 표기로든 찾는다. */
const LEAKS = [
  /1994/,
  /\b(?:Mar(?:ch)?\.?\s*1[123]|1[123](?:st|nd|rd|th)?\s+Mar(?:ch)?)\b/i,
  /3월\s*1[123]일/,
  /\b(?:14:20|2:20\s*PM)\b/i,
  /\b3[23]\b/,
  /\bage\b|\bturned\b|\bturns \d|birthday|solar return/i,
  /Chicago|America\//,
  // 산 사람 tz 의 시각(사는 지역이 드러난다)
  /\b\d{1,2}:\d{2}\s*(?:AM|PM)\b|local time|현지 시각|오[전후]\s*\d+시/i,
]

describe('buildYearReportShare (from engine facts only)', () => {
  it('en: title, Ipchun moment, year pillar, day-master line — no birth data', async () => {
    const p = buildYearReportShare(await factsFor(SNAP), 'en')
    expect(p.title).toBe('Your 2027 Fire Goat Year')
    expect(p.description).toContain('In Saju, 2027 starts in early February at Ipchun')
    expect(p.description).toContain('丁未')
    expect(p.description).toContain('Months to watch:')
    for (const re of LEAKS) expect(p.description).not.toMatch(re)
  })

  it('ko: same shape in Korean, no birth data', async () => {
    const p = buildYearReportShare(await factsFor(SNAP), 'ko')
    expect(p.title).toContain('2027')
    expect(p.description).toContain('2월 초')
    expect(p.description).toContain('입춘')
    for (const re of LEAKS) expect(p.description).not.toMatch(re)
  })

  it('time unknown with a luck-cycle change in 2027 still leaks nothing', async () => {
    const snap: YearReportBirthSnapshot = {
      ...SNAP,
      birthDate: '1966-04-05',
      birthTime: null,
      timeUnknown: true,
    }
    const p = buildYearReportShare(await factsFor(snap), 'en')
    expect(p.description).not.toMatch(/1966|Apr(?:il)?\.?\s*[456]\b|\b6[01]\b|luck cycle|daeun/i)
  })
})
