/**
 * /2027 무료 미리보기 — 엔진 사실만(LLM·과금 없음), 보는 사람 tz 의 입춘 날짜, 일간 한 문장,
 * 날짜 붙은 달 세 개.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi } from 'vitest'

// 미리보기 경로가 모델·차감을 부르면 바로 실패하게 — 이 모듈들이 불리면 던진다.
vi.mock('@/lib/llm/claude', () => ({
  callClaudeStream: vi.fn(() => {
    throw new Error('teaser must not call the model')
  }),
  callClaude: vi.fn(() => {
    throw new Error('teaser must not call the model')
  }),
  isClaudeAvailable: () => true,
}))
vi.mock('@/lib/credits/creditService', () => ({
  consumeCredits: vi.fn(() => {
    throw new Error('teaser must not charge')
  }),
  canUseCredits: vi.fn(),
}))

const { buildYearReportFacts } = await import('@/lib/destiny/yearReport/facts')
const { buildYearTeaser, teaserClock, teaserDate } = await import('@/lib/destiny/yearReport/teaser')
const { normalizeYearReportInput } = await import('@/lib/destiny/yearReport/input')

const NOW = new Date('2027-01-20T17:00:00Z')
const A = {
  birthDate: '1994-03-12',
  birthTime: '14:20',
  gender: 'female' as const,
  latitude: 41.8781,
  longitude: -87.6298,
  timezone: 'America/Chicago',
}

describe('year report teaser (engine only)', () => {
  it('formats dates and clock times for US readers', () => {
    expect(teaserDate('2027-02-03', 'en', 2027)).toBe('Feb 3')
    expect(teaserDate('2028-01-05', 'en', 2027)).toBe('Jan 5, 2028')
    expect(teaserDate('2027-02-03', 'ko', 2027)).toBe('2월 3일')
    expect(teaserClock('20:46', 'en')).toBe('8:46 PM')
    expect(teaserClock('00:05', 'en')).toBe('12:05 AM')
    expect(teaserClock('12:00', 'ko')).toBe('오후 12시')
  })

  it('A in New York: the year turns Feb 3, 8:46 PM; one day-master sentence; three dated months', async () => {
    const n = normalizeYearReportInput(A, 'America/New_York', 2027)
    const facts = await buildYearReportFacts(n.factsInput, { now: NOW, astro: false })
    const t = buildYearTeaser(facts, 'en')
    expect(t.start).toMatchObject({ date: '2027-02-03', time: '20:46', dateLabel: 'Feb 3' })
    expect(t.start.clockLabel).toBe('8:46 PM')
    expect(t.datesTz).toBe('America/New_York')
    expect(t.pillar).toEqual({ stem: '丁', branch: '未', name: 'Fire Goat' })
    // 丁 일간 × 丁 세운 = 비견 → 동료·자립. 한 문장, 단정 없음, 십성 이름 없음.
    expect(t.dayMasterLine).toBe(
      "In 2027 the year's yin Fire meets your yin Fire day master — in Saju that pairing points to peers and self-reliance."
    )
    expect(t.dayMasterLine).not.toMatch(/Companion|will|guarantee/i)
    expect(t.months).toHaveLength(3)
    // 시간 순, 각 달은 사실표의 날짜 범위.
    const ns = t.months.map((m) => m.n)
    expect([...ns].sort((a, b) => a - b)).toEqual(ns)
    for (const m of t.months) {
      const row = facts.months.find((x) => x.n === m.n)!
      expect(m.startDate).toBe(row.startDate)
      expect(m.lastDay).toBe(row.lastDay)
      expect(m.range).toMatch(/^[A-Z][a-z]{2} \d{1,2}(, 2028)? – [A-Z][a-z]{2} \d{1,2}(, 2028)?$/)
      expect(m.line.length).toBeGreaterThan(10)
      expect(m.line).not.toMatch(/[一-鿿]/) // 한자 없음
    }
  })

  it('ko strings come as a pair (EN-only ship still writes ko)', async () => {
    const n = normalizeYearReportInput(A, 'America/New_York', 2027)
    const facts = await buildYearReportFacts(n.factsInput, { now: NOW, astro: false })
    const t = buildYearTeaser(facts, 'ko')
    expect(t.start.dateLabel).toBe('2월 3일')
    expect(t.dayMasterLine).toContain('동료·자립')
    expect(t.pillar.name).toBe('불의 양')
  })
})

describe('normalizeYearReportInput', () => {
  it('same person in different notations → same hash; viewer tz is not part of it', () => {
    const a = normalizeYearReportInput(A, 'America/New_York', 2027)
    const b = normalizeYearReportInput(
      { ...A, birthTime: '2:20 PM', latitude: 41.87812 },
      'America/Los_Angeles',
      2027
    )
    expect(a.inputHash).toBe(b.inputHash)
    expect(a.snapshot.datesTz).toBe('America/New_York')
    expect(b.snapshot.datesTz).toBe('America/Los_Angeles')
  })

  it('time unknown, city unknown and gender other are part of the input', () => {
    const base = normalizeYearReportInput(A, undefined, 2027)
    const tu = normalizeYearReportInput({ ...A, birthTimeUnknown: true }, undefined, 2027)
    expect(tu.snapshot).toMatchObject({ birthTime: null, timeUnknown: true })
    expect(tu.inputHash).not.toBe(base.inputHash)
    const cu = normalizeYearReportInput({ ...A, birthCityUnknown: true }, undefined, 2027)
    expect(cu.snapshot).toMatchObject({ latitude: null, longitude: null, cityUnknown: true })
    expect(cu.inputHash).not.toBe(base.inputHash)
    const go = normalizeYearReportInput({ ...A, gender: 'prefer_not' }, undefined, 2027)
    expect(go.snapshot.gender).toBe('other')
    expect(go.inputHash).not.toBe(base.inputHash)
    // 다른 해는 다른 리포트.
    expect(normalizeYearReportInput(A, undefined, 2028).inputHash).not.toBe(base.inputHash)
  })

  it('a real midnight birth (00:00 + explicit flag false) stays a known time', () => {
    const n = normalizeYearReportInput(
      { ...A, birthTime: '00:00', birthTimeUnknown: false },
      undefined,
      2027
    )
    expect(n.snapshot).toMatchObject({ birthTime: '00:00', timeUnknown: false })
  })
})
