/**
 * What Western astrology can say about a date beyond the exact angles: the Moon's houses, the rulers, and
 * which angles hold for every hour of birth. The real ephemeris, made-up births.
 *
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest'
import { houseRulers, monthSky } from '@/lib/calendar-engine/daySky'
import { exactFastContacts, sweLongitudeAt } from '@/lib/calendar-engine/exactContacts'
import { resolveBirthInstantFromDate } from '@/lib/datetime/resolveBirthInstant'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const SIGNS =
  'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(
    ' '
  )
const MAY = Array.from({ length: 31 }, (_, i) => `2027-05-${String(i + 1).padStart(2, '0')}`)
const born = {
  birthDate: '1991-08-14',
  birthTime: '09:20',
  birthZone: 'America/Chicago',
  asc: 'Virgo',
}
const PLANETS = ['Venus', 'Jupiter', 'Mercury', 'Saturn', 'Mars'] as const

/** The angles of May for one hour of birth, worked out here once more. */
function contactsAt(hour: number, minute: number, timeZone: string) {
  const at = resolveBirthInstantFromDate(born.birthDate, hour, minute, born.birthZone).utc.getTime()
  return exactFastContacts({
    points: PLANETS.map((name) => ({ name, longitude: sweLongitudeAt(name, at) })),
    ascLongitude: null,
    timeZone,
    firstDate: MAY[0],
    lastDate: MAY[30],
  })
}

describe('the houses', () => {
  it('counts whole signs from the rising sign and takes the old rulers', () => {
    const r = houseRulers('Virgo')!
    expect(r[1]).toBe('Mercury')
    expect(r[3]).toBe('Mars') // Scorpio
    expect(r[6]).toBe('Saturn') // Aquarius
    expect(r[7]).toBe('Jupiter') // Pisces
    expect(houseRulers('')).toBeNull()
  })

  it('tells how long the Moon stands in each house between 6 am and midnight', () => {
    for (const timeZone of ['America/Chicago', 'Asia/Seoul', 'Pacific/Auckland']) {
      const sky = monthSky({ dates: MAY, timeZone, contactsOf: () => [], natal: born })
      let changes = 0
      for (const [iso, d] of sky) {
        const moon = Object.entries(d.moon!)
        expect(
          moon.reduce((n, [, min]) => n + min!, 0),
          iso
        ).toBe(18 * 60)
        expect(moon.length).toBeLessThanOrEqual(2)
        if (moon.length === 2) changes++
      }
      // The Moon goes through twelve signs in 27.3 days; three quarters of the changes fall into these hours.
      expect(changes).toBeGreaterThan(6)
      expect(changes).toBeLessThan(15)
    }
  })

  it('agrees with the Moon looked up every ten minutes', () => {
    const timeZone = 'America/Chicago'
    const sky = monthSky({ dates: MAY, timeZone, contactsOf: () => [], natal: born })
    for (const iso of MAY) {
      const count: Record<number, number> = {}
      for (let m = 6 * 60 + 5; m < 24 * 60; m += 10) {
        const t = Date.parse(`${iso}T00:00:00Z`) + (m + 5 * 60) * 60_000 // Chicago in May: UTC − 5
        const sign = Math.floor(sweLongitudeAt('Moon', t) / 30)
        const house = ((sign - SIGNS.indexOf('Virgo') + 12) % 12) + 1
        count[house] = (count[house] ?? 0) + 10
      }
      const moon = sky.get(iso)!.moon!
      for (const h of new Set([...Object.keys(count), ...Object.keys(moon)].map(Number)))
        expect(Math.abs((count[h] ?? 0) - (moon[h] ?? 0)), `${iso} house ${h}`).toBeLessThanOrEqual(
          10
        )
    }
  })

  it('without the birth place: the angles stay, the houses do not', () => {
    const contact = {
      body: 'Moon',
      target: 'Venus',
      aspect: 'trine',
      at: '',
      date: MAY[0],
      time: '14:10',
      house: null,
      polarity: 1,
    } as const
    const sky = monthSky({
      dates: [MAY[0]],
      timeZone: 'America/Chicago',
      contactsOf: () => [contact],
      natal: { ...born, asc: null },
    }).get(MAY[0])!
    expect(sky).toMatchObject({ moon: null, rulers: null, missing: 'place' })
    expect(sky.angles).toEqual([
      { body: 'Moon', target: 'Venus', aspect: 'trine', polarity: 1, time: '14:10', house: null },
    ])
  })
})

describe('without a birth time', () => {
  const timeZone = 'America/Chicago'
  const sky = monthSky({
    dates: MAY,
    timeZone,
    // The engine's own angles stand on noon: they must not be used.
    contactsOf: () => {
      throw new Error('asked')
    },
    natal: { ...born, birthTime: null, asc: null },
  })
  const samples = [
    [0, 1],
    [3, 17],
    [9, 20],
    [14, 45],
    [19, 5],
    [23, 59],
  ].map(([h, m]) => contactsAt(h, m, timeZone))

  it('an angle counts when it is on the date for every hour of birth, between the two minutes', () => {
    let sure = 0
    for (const [iso, d] of sky) {
      expect(d).toMatchObject({ moon: null, rulers: null, missing: 'time' })
      for (const a of d.angles) {
        sure++
        for (const s of samples) {
          const same = s.find(
            (c) =>
              c.date === iso && c.body === a.body && c.target === a.target && c.aspect === a.aspect
          )
          expect(same, `${iso} ${a.body} ${a.aspect} ${a.target}`).toBeDefined()
          expect(same!.time >= a.time && same!.time <= a.latest!).toBe(true)
        }
      }
    }
    expect(sure).toBeGreaterThan(20)
  })

  it('everything that is possible for one hour only stands in `maybe`', () => {
    for (const s of samples)
      for (const c of s) {
        const d = sky.get(c.date)!
        const safe = d.angles.some(
          (a) => a.body === c.body && a.target === c.target && a.aspect === c.aspect
        )
        const label = `${c.date} ${c.body} ${c.aspect} ${c.target}`
        expect(safe || d.maybe.has(c.target), label).toBe(true)
        // With its direction, so that a reason can be held back when the opposite is possible.
        const loose = d.loose!.some(
          (a) => a.body === c.body && a.target === c.target && a.aspect === c.aspect
        )
        expect(safe || loose, label).toBe(true)
      }
  })

  it('never calls an angle between two of Sun, Mercury, Venus and Mars sure', () => {
    const quick = new Set(['Sun', 'Mercury', 'Venus', 'Mars'])
    for (const [, d] of sky)
      for (const a of d.angles) expect(quick.has(a.body) && quick.has(a.target)).toBe(false)
  })

  it('gives the same answer for one day as for the month', () => {
    for (const iso of ['2027-05-01', '2027-05-17', '2027-05-31']) {
      const one = monthSky({
        dates: [iso],
        timeZone,
        contactsOf: () => [],
        natal: { ...born, birthTime: null, asc: null },
      })
      expect(one.get(iso)).toEqual(sky.get(iso))
    }
  })
})
