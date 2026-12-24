/**
 * '오늘 행성' 줄(V2) — 점성 모드엔 달 접촉이 오브 밖이어도 늘 오늘 줄이 있다: 달 사인·위상 + 출생 차트에
 * 가장 센 지금 접촉(느리고 큰 천체 > 빠른 천체, 해·달·앵글 > 나머지, 오브가 좁을수록). 사주엔 14일
 * 일진이 있으니, 점성만 모드의 "오늘 어때?"도 구체적인 포인트를 잡을 재료가 생긴다.
 */
import { describe, it, expect } from 'vitest'
import {
  formatTodaySkyLine,
  strongestTransitRow,
  type TransitRow,
} from '@/lib/destiny/counselorTiming'

const row = (r: Partial<TransitRow> & Pick<TransitRow, 'transit' | 'natal' | 'orb'>): TransitRow =>
  ({ type: 'square', applying: true, ...r }) as TransitRow

const MOON_ON_SUN = row({ transit: 'Moon', natal: 'Sun', type: 'conjunction', orb: 0.1 })
const VENUS_JUP = row({ transit: 'Venus', natal: 'Jupiter', type: 'trine', orb: 0.1 })
const SATURN_SUN = row({
  transit: 'Saturn',
  natal: 'Sun',
  type: 'square',
  orb: 1.2,
  events: [{ kind: 'exact', day: '2027-01-22' }],
})

describe('strongestTransitRow', () => {
  it('skips the Moon and prefers a slow planet on a personal point over a tight fast one', () => {
    expect(strongestTransitRow([MOON_ON_SUN, VENUS_JUP, SATURN_SUN])).toBe(SATURN_SUN)
  })

  it('is null when only the Moon (or nothing) is in orb', () => {
    expect(strongestTransitRow([MOON_ON_SUN])).toBeNull()
    expect(strongestTransitRow([])).toBeNull()
  })

  it('a tighter orb wins between otherwise equal contacts', () => {
    const wide = row({ transit: 'Pluto', natal: 'Moon', orb: 2.5 })
    const tight = row({ transit: 'Neptune', natal: 'Moon', orb: 0.4 })
    expect(strongestTransitRow([wide, tight])).toBe(tight)
  })
})

describe('formatTodaySkyLine', () => {
  const base = {
    day: '2026-12-17',
    moonLongitude: 335,
    moon: { phase: 'waxing_crescent' as const, exact: null },
  }

  it('EN: Moon sign and phase, then the strongest contact with its state and exact date', () => {
    expect(
      formatTodaySkyLine({ ...base, rows: [MOON_ON_SUN, VENUS_JUP, SATURN_SUN], locale: 'en' })
    ).toBe(
      "today's planets (2026-12-17): Moon in Pisces, waxing crescent · strongest contact to the birth chart: Saturn(t) [square] Sun 1.2° applying, exact 2027-01-22"
    )
  })

  it('KO: the same line in Korean', () => {
    expect(formatTodaySkyLine({ ...base, rows: [SATURN_SUN], locale: 'ko' })).toBe(
      '오늘 행성 (2026-12-17): 달 물고기자리, 초승달 · 출생 차트에 가장 센 접촉: 토성(t) [긴장] 태양 1.2° 접근, 정확 2027-01-22'
    )
  })

  it('always gives a line, even with nothing in orb — and says so instead of inventing one', () => {
    const far = {
      day: '2026-12-17',
      moonLongitude: 85,
      moon: {
        phase: 'full_moon' as const,
        exact: { atMs: 0, time: '20:28', moonLongitude: 86 },
      },
    }
    expect(formatTodaySkyLine({ ...far, rows: [], locale: 'en' })).toBe(
      "today's planets (2026-12-17): Moon in Gemini, full moon at 20:28 · no transit within 3° of the birth chart"
    )
    expect(formatTodaySkyLine({ ...far, rows: [], locale: 'ko' })).toBe(
      '오늘 행성 (2026-12-17): 달 쌍둥이자리, 20:28 보름달 · 출생 차트에 3° 안 접촉 없음'
    )
    expect(formatTodaySkyLine({ ...far, rows: [MOON_ON_SUN], locale: 'en' })).toMatch(
      / · only the Moon is within 3° of the birth chart$/
    )
    expect(formatTodaySkyLine({ ...far, rows: [MOON_ON_SUN], locale: 'ko' })).toMatch(
      / · 출생 차트에 3° 안 접촉은 달뿐$/
    )
  })

  it('names the clock zone when it is not the row zone, and the sign at the moment when it moved on', () => {
    const full = {
      day: '2026-12-23',
      moonLongitude: 85,
      moon: {
        phase: 'full_moon' as const,
        exact: { atMs: 0, time: '20:28', moonLongitude: 92 },
      },
      moonZoneTag: 'America/New_York',
      rows: [],
    }
    expect(formatTodaySkyLine({ ...full, locale: 'en' })).toMatch(
      /: Moon in Gemini, full moon at 20:28 \(America\/New_York\) in Cancer · /
    )
    expect(formatTodaySkyLine({ ...full, locale: 'ko' })).toMatch(
      /: 달 쌍둥이자리, 20:28 \(America\/New_York\) 게자리에서 보름달 · /
    )
  })

  it('a birth-day-varying natal point keeps its ~ mark; no exact date means no date', () => {
    const varying = { ...SATURN_SUN, natalVaries: true, events: undefined, applying: false }
    expect(formatTodaySkyLine({ ...base, rows: [varying], locale: 'en' })).toMatch(
      /strongest contact to the birth chart: Saturn\(t\) \[square\] ~Sun 1\.2° separating$/
    )
  })

  // 3차 블라인드(chat10 r3): 첫 정확만 적으니 '명왕성은 2월 초까지'라고 했다 — 정확 날짜 전부와 오브 이탈.
  it('lists every exact date of the contact and the day it leaves orb', () => {
    const pluto = row({
      transit: 'Pluto',
      natal: 'ASC',
      type: 'opposition',
      orb: 1.5,
      events: [
        { kind: 'exact', day: '2027-02-05' },
        { kind: 'station', day: '2027-05-08' },
        { kind: 'exact', day: '2027-08-19' },
        { kind: 'exact', day: '2027-12-13' },
      ],
      inOrbTo: '2028-03-31',
    })
    // 4차(r5, KO): 상승점과 마주 선 행성은 짝의 자리 '위' — 쉬운 이름을 같은 줄에.
    expect(formatTodaySkyLine({ ...base, rows: [pluto], locale: 'en' })).toMatch(
      /: Pluto\(t\) \[opposition\] ASC 1\.5° applying, exact 2027-02-05, 2027-08-19, 2027-12-13, leaves orb 2028-03-31, on the partnership point$/
    )
    expect(formatTodaySkyLine({ ...base, rows: [pluto], locale: 'ko' })).toMatch(
      /접근, 정확 2027-02-05, 2027-08-19, 2027-12-13, 2028-03-31 오브 이탈, 짝의 자리 위$/
    )
  })

  // 4차 블라인드(chat10 r5): 해왕성-수성 오브 이탈(2/15)을 '안개가 걷히는 날'로 — 해왕성의 느린 구간은
  // 목성으로 이어져 창 끝까지 간다. 구간이 이 접촉보다 3주 넘게 길 때만 그 끝을 붙인다.
  it('adds the body’s slow run when it outlasts the contact', () => {
    const nep = row({
      transit: 'Neptune',
      natal: 'Mercury',
      type: 'conjunction',
      orb: 1.9,
      applying: false,
      inOrbTo: '2027-02-15',
    })
    // targets come in the run's own locale (heavyRunsOf labels them)
    const run = (endMs: number, open: boolean, targets = ['Mercury', 'Jupiter']) => ({
      body: 'Neptune',
      startMs: Date.parse('2026-12-17T00:00:00Z'),
      endMs,
      startsIn: true,
      open,
      targets,
    })
    const at = { timeZone: 'Asia/Seoul', lastDay: '2027-12-16' }
    const open = [run(Date.parse('2027-12-17T00:00:00Z'), true)]
    expect(formatTodaySkyLine({ ...base, rows: [nep], locale: 'en', runs: open, ...at })).toMatch(
      /leaves orb 2027-02-15 · Neptune's slow run \(Mercury, Jupiter\) lasts past 2027-12-16$/
    )
    const openKo = [run(Date.parse('2027-12-17T00:00:00Z'), true, ['수성', '목성'])]
    expect(formatTodaySkyLine({ ...base, rows: [nep], locale: 'ko', runs: openKo, ...at })).toMatch(
      /2027-02-15 오브 이탈 · 해왕성의 느린 구간\(수성, 목성\)은 2027-12-16 이후까지 이어짐$/
    )
    const closed = [run(Date.parse('2027-04-05T00:00:00Z'), false)]
    expect(formatTodaySkyLine({ ...base, rows: [nep], locale: 'en', runs: closed, ...at })).toMatch(
      /lasts through 2027-04-05$/
    )
    // within three weeks of the contact's own end: nothing to add
    const short = [run(Date.parse('2027-02-20T00:00:00Z'), false)]
    expect(formatTodaySkyLine({ ...base, rows: [nep], locale: 'en', runs: short, ...at })).toMatch(
      /leaves orb 2027-02-15$/
    )
  })
})
