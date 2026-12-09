/**
 * A2: the day pillar (일진) is a property of the civil date, and the natal day pillar turns
 * at 23:00 mean solar time (子初換日).
 *
 * The counselor's DAILY lines put the saju day pillar and the astrology Moon of the same
 * civil date side by side (X7), so the day pillar of a date must be exact and continuous.
 *
 * Independent source: three published anchors (1949-10-01 甲子, 2000-01-01 戊午,
 * 2026-12-07 乙卯), checked against each other, then whole-day counting. The engine's
 * own formula is (JDN + 49) mod 60; this file never calls it except through the engine
 * entry points the counselor uses (getIljinCalendar, calculateSajuData).
 *
 * Natal day turn (docs/SOLAR_TIME_CONVENTION.md worked example): Seoul 1990-12-31,
 * longitude 126.978°E is 32 minutes behind the 135°E zone meridian, so the day turns at
 * 23:32 civil: 23:31 → 庚午, 23:32 → 辛未 (case D prints 辛未 with saju day 1991-01-01).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const { getIljinCalendar } = await import('@/lib/saju/unse')
const { calculateSajuData } = await import('@/lib/saju/saju')

const NOW = new Date('2026-12-07T03:00:00Z')
const pillarOf = (r: {
  dayPillar: { heavenlyStem: { name: string }; earthlyBranch: { name: string } }
}) => `${r.dayPillar.heavenlyStem.name}${r.dayPillar.earthlyBranch.name}`

describeRealEphemeris('A2: iljin continuity and the natal day turn', () => {
  it('the three published anchors agree with each other', () => {
    const [a, b, c] = sky.DAY_PILLAR_ANCHORS
    expect(sky.dayPillarByAnchor(b[0], a)).toBe(b[1])
    expect(sky.dayPillarByAnchor(c[0], a)).toBe(c[1])
    expect(sky.dayPillarByAnchor(a[0], c)).toBe(a[1])
  })

  it('getIljinCalendar matches the anchors on every day 1900-2100 and moves +1 a day', () => {
    let prev = -1
    let days = 0
    for (let y = 1900; y <= 2100; y++) {
      for (let m = 1; m <= 12; m++) {
        // dayMaster only labels ten gods; the pillar itself does not depend on it
        const cal = getIljinCalendar(y, m, { name: '甲', element: '목', yin_yang: '양' } as never)
        for (const d of cal) {
          const ymd = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
          const p = `${d.heavenlyStem}${d.earthlyBranch}`
          if (days % 97 === 0 || ymd.endsWith('-01') || (m === 12 && d.day >= 25)) {
            expect(p, ymd).toBe(sky.dayPillarByAnchor(ymd))
          }
          const idx = sky.sexagenaryIndex(p)
          if (prev >= 0) expect(idx, ymd).toBe((prev + 1) % 60)
          prev = idx
          days++
        }
      }
    }
    expect(days).toBe(73414) // 1900-01-01 .. 2100-12-31
  })

  it('the counselor horizon (viewer day 2026-12-07 .. +13) carries the anchored pillars', () => {
    const dec = getIljinCalendar(2026, 12, { name: '庚', element: '금', yin_yang: '양' } as never)
    const got = dec
      .filter((d) => d.day >= 7 && d.day <= 20)
      .map((d) => `${d.heavenlyStem}${d.earthlyBranch}`)
    const want = Array.from({ length: 14 }, (_, i) =>
      sky.dayPillarByAnchor(sky.addDaysYmd('2026-12-07', i))
    )
    expect(got).toEqual(want)
    expect(got[0]).toBe('乙卯')
    expect(got[10]).toBe('乙丑') // 12-17: the 丑-未 clash day of case C (grade X05)
  })

  it('case D: the natal day turns at 23:32 civil Seoul (23:00 mean solar), not at midnight', () => {
    const at = (t: string) =>
      calculateSajuData('1990-12-31', t, 'male', 'solar', 'Asia/Seoul', false, 126.978, NOW)
    expect(pillarOf(at('23:31'))).toBe(sky.dayPillarByAnchor('1990-12-31'))
    expect(pillarOf(at('23:31'))).toBe('庚午')
    expect(pillarOf(at('23:32'))).toBe(sky.dayPillarByAnchor('1991-01-01'))
    expect(pillarOf(at('23:32'))).toBe('辛未')
    expect(pillarOf(at('23:59'))).toBe('辛未')
    // and the civil-date pillar of the birth date itself stays 庚午 (the iljin is the date's)
    const dec = getIljinCalendar(1990, 12, { name: '辛', element: '금', yin_yang: '음' } as never)
    const d31 = dec.find((d) => d.day === 31)!
    expect(`${d31.heavenlyStem}${d31.earthlyBranch}`).toBe('庚午')
  })

  it('case C (1988-08-08 Seoul, summer time +10): the day turns at 00:32 civil', () => {
    // KDT is UTC+10, so 23:00 mean solar time at 126.978°E falls at 00:32 civil the next day.
    const at = (t: string) =>
      calculateSajuData('1988-08-08', t, 'female', 'solar', 'Asia/Seoul', false, 126.978, NOW)
    expect(pillarOf(at('00:31'))).toBe(sky.dayPillarByAnchor('1988-08-07'))
    expect(pillarOf(at('00:32'))).toBe(sky.dayPillarByAnchor('1988-08-08'))
    expect(pillarOf(at('12:00'))).toBe('乙未')
    expect(pillarOf(at('00:31'))).toBe('甲午')
  })
})
