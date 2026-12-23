/** What the engine does without a birth hour or a gender (docs/doctrine/ziwei.md §9). */
import { describe, expect, it } from 'vitest'
import {
  calculateZiweiChart,
  listZiweiCandidates,
  ziweiDecadeAt,
  ziweiYear,
  type ZiweiBirthInput,
  type ZiweiNeedsBirthHour,
} from '@/lib/ziwei'
import { B, chartOf, EXAMPLE, starAt } from './support'

const UNKNOWN: ZiweiBirthInput = { ...EXAMPLE, birthTime: null }

function needsHour(input: ZiweiBirthInput): ZiweiNeedsBirthHour {
  const result = calculateZiweiChart(input)
  if (result.status !== 'needs-birth-hour') throw new Error('a chart was cast without a time')
  return result
}

describe('birth hour unknown', () => {
  it.each([
    ['null', { birthTime: null }],
    ['undefined', { birthTime: undefined }],
    ['blank', { birthTime: '  ' }],
    ['the flag, even with a clock value', { birthTime: '12:00', timeUnknown: true }],
  ])('%s: no chart, with the reason in three languages', (_name, part) => {
    const result = needsHour({ ...EXAMPLE, ...part })
    expect(result.chart).toBeNull()
    expect(result.reason).toMatchObject({ id: 'birth-time-unknown', hanja: '時辰未詳' })
    expect(result).toEqual(needsHour(UNKNOWN))
  })

  it('midnight is a real time', () => {
    expect(chartOf({ birthTime: '00:00' }).birth.hour.hanja).toBe('子')
  })

  it('lists all 13 possibilities for Seoul, the last one on the next lunar day', () => {
    const list = listZiweiCandidates(UNKNOWN)
    expect(list).toHaveLength(13)
    expect(list.map((c) => c.hour.hanja).join('')).toBe(`${B}子`)
    expect(list[0].clock).toEqual({ from: '00:00', to: '01:32' })
    expect(list[12]).toMatchObject({
      chartDate: '1990-06-16',
      clock: { from: '23:32', to: '24:00' },
      lunar: { month: 5, day: 24 },
    })
    expect(new Set(list.map((c) => c.id)).size).toBe(13)
    for (let i = 1; i < 13; i++) expect(list[i].clock.from).toBe(list[i - 1].clock.to)
  })

  it('each candidate is the chart that its clock range gives', () => {
    for (const candidate of listZiweiCandidates(UNKNOWN)) {
      const chart = chartOf({ birthTime: candidate.clock.from })
      expect(chart.lifeBranch.id).toBe(candidate.lifeBranch.id)
      expect(chart.bureau.id).toBe(candidate.bureau.id)
      expect(starAt(chart, 'ziwei')).toBe(candidate.ziweiBranch.hanja)
      expect(chart.birth.hour.id).toBe(candidate.hour.id)
    }
  })

  it('what holds for all hours really does, for every minute sampled', () => {
    for (const birthDate of ['1990-06-15', '2023-04-05', '2024-02-09', '1988-05-08']) {
      const { trueForAllHours: all } = needsHour({ ...UNKNOWN, birthDate })
      const charts = Array.from({ length: 72 }, (_, i) => {
        const pad = (n: number) => String(n).padStart(2, '0')
        return chartOf({ birthDate, birthTime: `${pad(Math.floor(i / 3))}:${pad((i % 3) * 20)}` })
      })
      const same = <T>(values: T[]) => new Set(values).size === 1
      expect(all.yearPillar !== null).toBe(same(charts.map((c) => c.birth.yearPillar.id)))
      for (const chart of charts) {
        if (all.yearPillar) expect(chart.birth.yearPillar.id).toBe(all.yearPillar.id)
        if (all.bodyMaster) expect(chart.bodyMaster.id).toBe(all.bodyMaster.id)
        for (const fixed of all.starBranches) {
          expect(starAt(chart, fixed.star.id)).toBe(fixed.branch.hanja)
        }
        const { possible } = all
        expect(possible.lifeBranches.map((b) => b.id)).toContain(chart.lifeBranch.id)
        expect(possible.bureaus.map((b) => b.id)).toContain(chart.bureau.id)
        expect(possible.ziweiBranches.map((b) => b.hanja)).toContain(starAt(chart, 'ziwei'))
        expect(possible.lunarDates.map((l) => l.id)).toContain(chart.birth.lunar.id)
      }
      expect(all.possible.lifeBranches).toHaveLength(12)
      expect(all.possible.hours).toHaveLength(12)
      expect(all.possible.bureaus.length).toBeGreaterThanOrEqual(4)
    }
  })

  it('the eve of lunar new year leaves even the birth year open', () => {
    const { trueForAllHours: all } = needsHour({ ...UNKNOWN, birthDate: '2024-02-09' })
    expect(all.yearPillar).toBeNull()
    expect(all.bodyMaster).toBeNull()
    expect(all.transformations).toBeNull()
    expect(all.possible.lunarDates.map((l) => l.id)).toEqual([
      'lunar_2023-12-30',
      'lunar_2024-01-01',
    ])
  })

  it('a partly known time narrows the list and never picks one', () => {
    const list = listZiweiCandidates(UNKNOWN, {}, { from: '05:00', to: '09:00' })
    expect(list.map((c) => c.hour.hanja).join('')).toBe('寅卯辰')
    expect(list[0].clock).toEqual({ from: '05:00', to: '05:32' })
    expect(list[2].clock.to).toBe('09:00')
    expect(() => listZiweiCandidates(UNKNOWN, {}, { from: '09:00', to: '05:00' })).toThrow(
      /invalid/
    )
  })

  it('days with a clock change keep every possibility once', () => {
    const gap = listZiweiCandidates({ ...UNKNOWN, birthDate: '1987-05-10' })
    expect(new Set(gap.map((c) => c.id)).size).toBe(gap.length)
    expect(gap.map((c) => c.hour.hanja).join('')).toBe(B)
    const overlap = listZiweiCandidates({
      ...UNKNOWN,
      birthDate: '2021-11-07',
      timezone: 'America/New_York',
      longitude: -74.006,
    })
    expect(new Set(overlap.map((c) => c.id)).size).toBe(overlap.length)
    expect(new Set(overlap.map((c) => c.hour.hanja)).size).toBe(12)
  })

  it('option midnight splits the 子 hour into two lunar days', () => {
    const list = listZiweiCandidates(UNKNOWN, { dayBoundary: 'midnight', timeBasis: 'clock' })
    expect(list.map((c) => c.hour.hanja).join('')).toBe(`${B}子`)
    expect(new Set(list.map((c) => c.lunar.id)).size).toBe(1)
    const mean = listZiweiCandidates(UNKNOWN, { dayBoundary: 'midnight' })
    expect(mean[0]).toMatchObject({ chartDate: '1990-06-14', clock: { to: '00:32' } })
    expect(mean.map((c) => c.ko)).toEqual(
      expect.arrayContaining(['1990-06-14 야자시', '1990-06-15 자시', '1990-06-15 야자시'])
    )
    expect(new Set(mean.map((c) => c.id)).size).toBe(14)
  })

  it('the last date of the lunar table is refused, because its last hour is not known', () => {
    expect(() => needsHour({ ...UNKNOWN, birthDate: '2050-12-31' })).toThrow(/lunar table/)
  })
})

describe('gender not given', () => {
  const genders = ['other', 'prefer_not', null, undefined] as const

  it.each(genders)('%s: direction-dependent parts are withheld with a reason', (gender) => {
    const chart = chartOf({ gender })
    expect(chart.gender).toBeNull()
    const parts = [
      chart.decades,
      chart.rings.changsheng,
      chart.rings.boshi,
      ziweiDecadeAt(chart, '2026-12-23'),
      ziweiYear(chart, 2026).minorYear,
    ]
    for (const part of parts) {
      expect(part).toMatchObject({
        status: 'withheld',
        value: null,
        reason: { id: 'gender-unspecified' },
      })
    }
  })

  it('reads the letters a stored profile holds: M and F, not U', () => {
    const male = chartOf({ gender: 'male' })
    for (const gender of ['M', 'm', 'Male', ' male ']) expect(chartOf({ gender })).toEqual(male)
    expect(chartOf({ gender: 'F' })).toEqual(chartOf({ gender: 'female' }))
    for (const gender of ['U', '', 'x']) expect(chartOf({ gender }).gender).toBeNull()
  })

  it('palaces, stars, transformations and period charts do not change', () => {
    const none = chartOf({ gender: null })
    for (const gender of ['male', 'female'] as const) {
      const { decades: _d, rings, gender: _g, ...rest } = chartOf({ gender })
      expect(none).toMatchObject(rest)
      expect(none.rings.suiqian).toEqual(rings.suiqian)
      const { minorYear: _m, ...year } = ziweiYear(chartOf({ gender }), 2027)
      expect(ziweiYear(none, 2027)).toMatchObject(year)
    }
  })

  it('option both returns the two directions, each naming its gender', () => {
    for (const birthDate of ['1990-06-15', '1991-06-15']) {
      const both = chartOf({ birthDate, gender: 'other' }, { unspecifiedGender: 'both' })
      if (both.decades.status !== 'both') throw new Error('expected both directions')
      const { forward, backward, reason } = both.decades
      expect(reason.id).toBe('gender-unspecified')
      expect([forward.direction.id, backward.direction.id]).toEqual(['forward', 'backward'])
      expect(new Set([forward.gender.id, backward.gender.id])).toEqual(new Set(['male', 'female']))
      for (const side of [forward, backward]) {
        const same = chartOf({ birthDate, gender: side.gender.id })
        expect(same.decades).toMatchObject({ status: 'known', value: side.value })
      }
      // Only the first period is the same in both.
      expect(forward.value[0]).toEqual(backward.value[0])
      expect(forward.value[1].branch.id).not.toBe(backward.value[1].branch.id)
      const at = ziweiDecadeAt(both, '2026-12-23')
      expect(at.status).toBe('both')
      expect(ziweiYear(both, 2027).minorYear.status).toBe('both')
    }
  })

  it('a school that needs the gender for two stars leaves them out and says so', () => {
    const chart = chartOf({ gender: null }, { tianshangTianshi: 'zhongzhou' })
    expect(starAt(chart, 'tianshang')).toBeNull()
    expect(starAt(chart, 'tianshi')).toBeNull()
    expect(chart.notices.map((n) => n.id)).toContain('injury-envoy-withheld')
  })
})
