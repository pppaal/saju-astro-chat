/**
 * exactFastContacts — 빠른 천체가 본명 점과 메이저 각을 *그 현지 날짜 안에서* 정확히 이루는 순간.
 * 천체력 대신 longitudeAt 을 주입해(선형 운동) 정답 순간을 해석적으로 안다.
 */
import { describe, it, expect } from 'vitest'
import {
  exactFastContacts,
  dayScaleNatalPoints,
  type FastBody,
} from '@/lib/calendar-engine/exactContacts'

const DAY = 86_400_000
const T0 = Date.parse('2026-12-01T00:00:00.000Z')
/** 달만 하루 13.2° 로 움직이고(2026-12-01 00:00 UTC 에 0°), 다른 천체는 멀리 고정. */
const moonOnly =
  (speed = 13.2, start = 0) =>
  (body: FastBody, ms: number) =>
    body === 'Moon' ? (((start + (speed * (ms - T0)) / DAY) % 360) + 360) % 360 : 300.5
/** 정답 — 달 황경이 lon 이 되는 UTC ms(첫 바퀴). */
const whenMoonAt = (lon: number, speed = 13.2, start = 0) =>
  T0 + (((lon - start + 360) % 360) / speed) * DAY

describe('exactFastContacts', () => {
  it('finds a conjunction to the minute and reports the local date and time', () => {
    const out = exactFastContacts({
      points: [{ name: 'Venus', longitude: 66 }],
      ascLongitude: null,
      timeZone: 'America/New_York',
      firstDate: '2026-12-01',
      lastDate: '2026-12-10',
      longitudeAt: moonOnly(),
    })
    const conj = out.filter((c) => c.aspect === 'conjunction')
    expect(conj).toHaveLength(1)
    const exact = whenMoonAt(66) // 5일 = 2026-12-06 00:00 UTC = 12-05 19:00 New York
    expect(Math.abs(Date.parse(conj[0].at.replace('Z', ':00Z')) - exact)).toBeLessThanOrEqual(
      60_000
    )
    expect(conj[0].date).toBe('2026-12-05')
    expect(conj[0].time).toBe('19:00')
    expect(conj[0].body).toBe('Moon')
    expect(conj[0].target).toBe('Venus')
    expect(conj[0].house).toBeNull()
  })

  it('finds both sides of a square and one side of an opposition', () => {
    const out = exactFastContacts({
      points: [{ name: 'Saturn', longitude: 180 }],
      ascLongitude: null,
      timeZone: 'UTC',
      firstDate: '2026-12-01',
      lastDate: '2026-12-28',
      longitudeAt: moonOnly(),
    })
    const squares = out.filter((c) => c.aspect === 'square')
    const opps = out.filter((c) => c.aspect === 'opposition')
    // 90°(7일 남짓)·270°(20일 남짓) 두 번, 맞은편 0° 는 시작 순간(0°)이라 범위 시작과 같다.
    expect(squares.map((c) => c.date)).toEqual(['2026-12-07', '2026-12-21'])
    expect(opps.length).toBeLessThanOrEqual(1)
  })

  it('is range invariant: a one-day range finds the same contact at the same minute', () => {
    const args = {
      points: [{ name: 'Mars', longitude: 123.4 }],
      ascLongitude: 15,
      timeZone: 'Asia/Seoul',
      longitudeAt: moonOnly(),
    }
    const month = exactFastContacts({ ...args, firstDate: '2026-12-01', lastDate: '2026-12-31' })
    for (const c of month) {
      const day = exactFastContacts({ ...args, firstDate: c.date, lastDate: c.date })
      expect(day).toContainEqual(c)
    }
  })

  it('keeps only instants inside the local date range', () => {
    const out = exactFastContacts({
      points: [{ name: 'Sun', longitude: 66 }],
      ascLongitude: null,
      timeZone: 'America/New_York',
      firstDate: '2026-12-06',
      lastDate: '2026-12-06',
      longitudeAt: moonOnly(),
    })
    // 정확한 순간은 New York 12-05 19:00 — 12-06 하루 범위에는 없다.
    expect(out.filter((c) => c.aspect === 'conjunction')).toEqual([])
  })

  it('gives the whole-sign house of the moving body from the ascendant sign', () => {
    const out = exactFastContacts({
      points: [{ name: 'Venus', longitude: 66 }],
      ascLongitude: 15, // 양자리 ASC → 쌍둥이자리(66°)는 3하우스
      timeZone: 'UTC',
      firstDate: '2026-12-01',
      lastDate: '2026-12-10',
      longitudeAt: moonOnly(),
    })
    const conj = out.find((c) => c.aspect === 'conjunction')!
    expect(conj.house).toBe(3)
  })

  it('sorts by instant and is deterministic', () => {
    const args = {
      points: [
        { name: 'Sun', longitude: 10 },
        { name: 'Moon', longitude: 200 },
        { name: 'MC', longitude: 95 },
      ],
      ascLongitude: 5,
      timeZone: 'Europe/London',
      firstDate: '2026-12-01',
      lastDate: '2026-12-31',
      longitudeAt: moonOnly(),
    }
    const a = exactFastContacts(args)
    const b = exactFastContacts(args)
    expect(a).toEqual(b)
    for (let i = 1; i < a.length; i++) expect(a[i - 1].at <= a[i].at).toBe(true)
  })
})

describe('dayScaleNatalPoints', () => {
  const planets = [
    { name: 'Sun', longitude: 1 },
    { name: 'Moon', longitude: 2 },
    { name: 'Pluto', longitude: 3 },
    { name: 'True Node', longitude: 4 },
  ]
  it('keeps the ten planets and the angles when birth time and place are known', () => {
    const pts = dayScaleNatalPoints({
      planets,
      ascendant: { longitude: 5 },
      mc: { longitude: 6 },
      anglesKnown: true,
      moonKnown: true,
    })
    expect(pts.map((p) => p.name)).toEqual(['Sun', 'Moon', 'Pluto', 'Ascendant', 'MC'])
  })
  it('drops the angles and the natal Moon when the birth time is unknown', () => {
    const pts = dayScaleNatalPoints({
      planets,
      ascendant: { longitude: 5 },
      mc: { longitude: 6 },
      anglesKnown: false,
      moonKnown: false,
    })
    expect(pts.map((p) => p.name)).toEqual(['Sun', 'Pluto'])
  })
})
