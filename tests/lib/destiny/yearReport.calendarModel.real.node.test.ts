/**
 * 신년 리포트 v3 — 엔진 달력 골든 픽스처(tests/fixtures/yearReport/*.json)가 실제 엔진과 같은지.
 * 실제 천체력(swisseph)으로 합성 출생 A/B/C 의 사실 → 두 시계 한 줄 → 달력을 다시 계산해, 픽스처로
 * 만든 달력과 통째로 같아야 한다(엔진이 바뀌면 픽스처를 다시 뽑는다 — 골든은
 * yearReport.calendarModel.test.ts).
 * @vitest-environment node
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildYearReportFacts } = await import('@/lib/destiny/yearReport/facts')
const { buildCrossTimeline } = await import('@/lib/destiny/yearReport/crossTimeline')
const { buildYearCalendar } = await import('@/lib/destiny/yearReport/calendarModel')

type Input = Parameters<typeof buildYearReportFacts>[0]
const NOW = new Date('2027-01-20T17:00:00Z')

const INPUTS: Record<'A' | 'B' | 'C', Input> = {
  A: {
    birthDate: '1994-03-12',
    birthTime: '14:20',
    gender: 'female',
    latitude: 41.8781,
    longitude: -87.6298,
    timezone: 'America/Chicago',
    userTimezone: 'America/Chicago',
  },
  B: {
    birthDate: '1988-11-02',
    birthTimeUnknown: true,
    gender: 'male',
    latitude: 34.0522,
    longitude: -118.2437,
    timezone: 'America/Los_Angeles',
    userTimezone: 'America/Los_Angeles',
  },
  C: {
    birthDate: '2000-07-21',
    birthTime: '08:05',
    gender: 'other',
    latitude: 40.7128,
    longitude: -74.006,
    timezone: 'America/New_York',
    userTimezone: 'America/New_York',
  },
}

describeRealEphemeris('year calendar fixtures match the live engine', () => {
  for (const p of ['A', 'B', 'C'] as const)
    it(`${p}`, async () => {
      const facts = await buildYearReportFacts(INPUTS[p], { now: NOW, targetYear: 2027 })
      const cross = buildCrossTimeline(facts)
      const live = buildYearCalendar(cross, facts, cross.datesTz, NOW)
      const fx = JSON.parse(
        readFileSync(join(__dirname, '../../fixtures/yearReport', `${p}.json`), 'utf-8')
      )
      expect(live).toEqual(buildYearCalendar(fx.cross, fx.facts, fx.cross.datesTz, NOW))
    }, 60_000)
})

describe('fixture files', () => {
  it('carry synthetic birth data only', () => {
    for (const p of ['A', 'B', 'C']) {
      const fx = JSON.parse(
        readFileSync(join(__dirname, '../../fixtures/yearReport', `${p}.json`), 'utf-8')
      )
      expect(fx.cross.version).toBe(1)
      expect(fx.cross.targetYear).toBe(2027)
    }
  })
})
