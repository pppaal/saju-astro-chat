/**
 * "나의 네 기둥" 카드 — 엔진 사실에서 그대로. 시간 미상이면 시주 칸은 비운다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { buildPillarCard } from '@/lib/destiny/yearReport/pillarCard'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'

const NOW = new Date('2027-01-20T17:00:00Z')

describe('buildPillarCard', () => {
  it('four cells with animal and element words, day marked as "you"', async () => {
    const f = await buildYearReportFacts(
      {
        birthDate: '1994-03-12',
        birthTime: '14:20',
        gender: 'female',
        latitude: 41.8781,
        longitude: -87.6298,
        timezone: 'America/Chicago',
        userTimezone: 'America/New_York',
      },
      { now: NOW, targetYear: 2027, astro: false }
    )
    const en = buildPillarCard(f, 'en')
    expect(en.map((c) => c.label)).toEqual(['Year', 'Month', 'Day (you)', 'Hour'])
    expect(en.find((c) => c.key === 'day')).toMatchObject({
      hanja: '丁酉',
      words: 'yin Fire · Rooster',
    })
    expect(en.find((c) => c.key === 'year')?.words).toBe('yang Wood · Dog')
    const ko = buildPillarCard(f, 'ko')
    expect(ko.find((c) => c.key === 'day')).toMatchObject({
      label: '일주 (나)',
      words: '음의 불 · 닭',
    })
  })

  it('time unknown → the hour cell is empty', async () => {
    const f = await buildYearReportFacts(
      {
        birthDate: '1988-11-02',
        birthTimeUnknown: true,
        gender: 'male',
        latitude: 34.0522,
        longitude: -118.2437,
        timezone: 'America/Los_Angeles',
      },
      { now: NOW, targetYear: 2027, astro: false }
    )
    const hour = buildPillarCard(f, 'en').find((c) => c.key === 'time')
    expect(hour).toEqual({ key: 'time', label: 'Hour', words: null, hanja: null })
  })
})
