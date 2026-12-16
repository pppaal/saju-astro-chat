/**
 * 신년 리포트 달 신호 — 사주 마찰/협력 세기, 하늘 사건, 기댈/천천히 갈 창, 두 체계 모두 조용한
 * 달, [top] 접촉 고르기. 엔진 판정이라 결정론이어야 한다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { buildYearReportFacts, type YearReportFacts } from '@/lib/destiny/yearReport/facts'
import { topTransits, transitKey, yearSignals } from '@/lib/destiny/yearReport/signals'
import type { LuckRelation } from '@/lib/saju/currentUnse'

const NOW = new Date('2027-01-20T17:00:00Z')

async function sajuOnly(): Promise<YearReportFacts> {
  return buildYearReportFacts(
    {
      birthDate: '1994-03-12',
      birthTime: '14:20',
      gender: 'female',
      latitude: 41.8781,
      longitude: -87.6298,
      timezone: 'America/Chicago',
      userTimezone: 'America/Chicago',
    },
    { now: NOW, astro: false }
  )
}

const rel = (kind: LuckRelation['kind']): LuckRelation => ({
  kind,
  luckChar: '卯',
  natalPillar: 'day',
  natalChar: '酉',
})

function withSky(f: YearReportFacts): YearReportFacts {
  return {
    ...f,
    months: f.months.map((m, i) => ({
      ...m,
      // M1: 마찰 2 · M2: 협력 2 · M3: 아무것도 없음 · 나머지: 마찰 1
      relations:
        i === 0
          ? [rel('지지충'), rel('지지형')]
          : i === 1
            ? [rel('천간합'), rel('지지육합')]
            : i === 2
              ? [rel('공망')]
              : [rel('지지해')],
    })),
    astro: {
      placeUnreliable: false,
      natal: { points: [], moonRange: null },
      window: { from: '2027-01-01', toExclusive: '2028-02-05' },
      transits: [
        {
          body: 'Saturn',
          aspect: 'square',
          target: 'Sun',
          varies: false,
          inOrbAtStart: false,
          events: [{ kind: 'exact', date: '2027-02-10' }],
        },
        {
          body: 'Jupiter',
          aspect: 'trine',
          target: 'MC',
          varies: false,
          inOrbAtStart: false,
          events: [
            { kind: 'enter', date: '2027-03-01' },
            { kind: 'exact', date: '2027-03-15' },
          ],
        },
        {
          body: 'Pluto',
          aspect: 'sextile',
          target: 'Saturn',
          varies: false,
          inOrbAtStart: true,
          events: [{ kind: 'leave', date: '2027-05-01' }],
        },
        {
          body: 'Neptune',
          aspect: 'conjunction',
          target: 'Moon',
          varies: false,
          inOrbAtStart: true,
          events: [{ kind: 'exact', date: '2027-01-08' }],
        },
      ],
      moonArc: [],
      stations: [
        { body: 'Mercury', kind: 'R', date: '2027-02-09' },
        { body: 'Pluto', kind: 'D', date: '2027-02-12' },
      ],
      ingresses: [{ body: 'Jupiter', sign: 'Virgo', date: '2027-02-20', retro: false }],
      eclipses: [
        {
          type: 'solar',
          kind: 'annular',
          date: '2027-02-06',
          sign: 'Aquarius',
          degree: 17,
          house: null,
          contacts: [{ point: 'MC', aspect: 'square', orb: 1.6, varies: false }],
        },
      ],
      solarReturn: null,
    },
  }
}

describe('yearSignals', () => {
  it('counts saju friction and cooperation per month (void and repeats count as neither)', async () => {
    const sig = yearSignals(withSky(await sajuOnly()))
    expect(sig.months.slice(0, 3).map((m) => [m.friction, m.cooperative])).toEqual([
      [2, 0],
      [0, 2],
      [0, 0],
    ])
  })

  it('sky events: exact aspects, personal/social stations and eclipses inside the month — not ingresses or outer-planet stations', async () => {
    const sig = yearSignals(withSky(await sajuOnly()))
    const m1 = sig.months[0]
    expect(m1.sky.map((e) => `${e.date} ${e.kind} ${e.tone}`)).toEqual([
      '2027-02-06 eclipse hard',
      '2027-02-09 station neutral',
      '2027-02-10 exact hard',
    ])
    expect(sig.months[1].sky.map((e) => `${e.date} ${e.tone}`)).toEqual(['2027-03-15 soft'])
  })

  it('lean-in / go-slow picks and the quiet lists follow the score, ties to fewer friction then earlier', async () => {
    const sig = yearSignals(withSky(await sajuOnly()))
    // M2: 협력 2 + 부드러움 1 = 3 (최고). M3: 0. 나머지 M4~M12: -1. M1: -2 - 2 = -4 (최저).
    expect(sig.leanIn).toEqual([2, 3, 4])
    expect(sig.goSlow).toEqual([1, 5])
    expect(sig.quietBoth).toEqual([2, 3])
    expect(sig.sajuCalmSkyBusy).toEqual([])
  })

  it('top contacts need an exact in the window; all-past exacts count half', async () => {
    const f = withSky(await sajuOnly())
    const top = topTransits(f, 2)
    expect([...top]).toEqual([
      transitKey({ body: 'Saturn', aspect: 'square', target: 'Sun' }),
      transitKey({ body: 'Jupiter', aspect: 'trine', target: 'MC' }),
    ])
    // 정확이 없는 Pluto 는 후보가 아니다.
    expect([...topTransits(f)]).not.toContain(
      transitKey({ body: 'Pluto', aspect: 'sextile', target: 'Saturn' })
    )
  })

  it('saju-only facts: no sky, nothing on the top list, picks still deterministic', async () => {
    const f = await sajuOnly()
    const a = yearSignals(f)
    const b = yearSignals(f)
    expect(a.top.size).toBe(0)
    expect(a.months.every((m) => m.sky.length === 0)).toBe(true)
    expect(a.leanIn).toEqual(b.leanIn)
    expect(a.goSlow).toEqual(b.goSlow)
    expect(a.leanIn).toHaveLength(3)
    expect(a.goSlow).toHaveLength(2)
  })
})
