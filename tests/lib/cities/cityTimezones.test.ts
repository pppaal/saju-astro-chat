/**
 * Every city in public/data/cities.min.json gets its own time zone (calc fix 3).
 *
 * `tz-lookup` answers from a coarse grid, so a city near a border could get the neighbour's zone:
 * 245 rows had another clock somewhere since 1900 (Yuma an hour off every summer, Williston an hour
 * all year, Gyodong on Pyongyang time), and five more rows had the point of another place, among them
 * Copenhagen (Denmark) with the point of Copenhagen, New York.
 *
 * Expected zones: tests/fixtures/city-timezones.json, from GeoNames and the timezone-boundary-builder
 * polygons (scripts/add-city-timezones.py), not from tz-lookup. The country check is a second source:
 * the zones ICU lists for the row's country.
 *
 * @vitest-environment node
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { timezoneFromCoordinates, resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { CITY_COORDINATES_BY_ZONE } from '@/lib/datetime/cityTimezones'
import { CitySearchIndex, type City } from '@/lib/cities/searchEngine'

const read = (p: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), p), 'utf8'))
const CITIES: City[] = read('public/data/cities.min.json')
const FIXTURE = read('tests/fixtures/city-timezones.json') as {
  rows: number
  zones: string[]
  runs: string
}
const EXPECTED = FIXTURE.runs.split(' ').flatMap((run) => {
  const [zone, count = '1'] = run.split('*')
  return Array.from({ length: Number(count) }, () => FIXTURE.zones[Number(zone)])
})

/** The zone the site uses for a row: the row's own, else the one of its coordinates. */
const zoneOf = (c: City) => c.timezone || timezoneFromCoordinates(c.lat, c.lon)
const canonical = (zone: string) =>
  new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
const label = (c: City) => `${c.country} ${c.region} ${c.name}`
const find = (name: string, country: string, region?: string) =>
  CITIES.find((c) => c.name === name && c.country === country && (!region || c.region === region))!

describe('city time zones', () => {
  it('every row has the expected zone, by the row and by its coordinates alone', () => {
    expect(EXPECTED).toHaveLength(CITIES.length)
    const bad: string[] = []
    CITIES.forEach((c, i) => {
      if (zoneOf(c) !== EXPECTED[i]) bad.push(`${label(c)}: ${zoneOf(c)} != ${EXPECTED[i]}`)
      const byPoint = timezoneFromCoordinates(c.lat, c.lon)
      if (byPoint !== EXPECTED[i]) bad.push(`${label(c)} (point): ${byPoint} != ${EXPECTED[i]}`)
    })
    expect(bad).toEqual([])
  })

  it('every zone is one that ICU lists for the country', () => {
    // Rows filed under another country code in the data, or zones ICU files under the other one.
    const ALSO: Record<string, string[]> = {
      BA: ['Europe/Zagreb'], // same clock as Sarajevo
      CN: ['Asia/Hong_Kong', 'Asia/Taipei'],
      FR: ['Pacific/Noumea'],
      MA: ['Africa/El_Aaiun'],
      PS: ['Asia/Jerusalem'], // East Jerusalem
      SM: ['Europe/Rome'],
      US: ['America/Puerto_Rico'],
      VN: ['Asia/Bangkok'], // the north, same clock since 1970
      XK: ['Europe/Belgrade'],
    }
    const zones = new Map<string, Set<string>>()
    const zonesOf = (country: string) => {
      let set = zones.get(country)
      if (!set) {
        const loc = new Intl.Locale(`und-${country}`) as Intl.Locale & {
          getTimeZones?: () => string[]
          timeZones?: string[]
        }
        const listed = loc.getTimeZones?.() ?? loc.timeZones ?? []
        set = new Set([...listed, ...(ALSO[country] ?? [])].map(canonical))
        zones.set(country, set)
      }
      return set
    }
    expect(zonesOf('KR').has('Asia/Seoul')).toBe(true) // this Node lists zones by country
    const bad = CITIES.filter((c) => !zonesOf(c.country).has(canonical(zoneOf(c)!)))
    expect(bad.map((c) => `${label(c)}: ${zoneOf(c)}`)).toEqual([])
  })

  it('the coordinate table and the rows that carry a zone are the same list', () => {
    const table = Object.entries(CITY_COORDINATES_BY_ZONE).flatMap(([zone, keys]) =>
      keys.split(' ').map((k) => `${k} ${zone}`)
    )
    const rows = CITIES.filter((c) => c.timezone).map(
      (c) => `${c.lat.toFixed(4)},${c.lon.toFixed(4)} ${c.timezone}`
    )
    expect([...new Set(rows)].sort()).toEqual([...table].sort())
    // Only wrong rows carry one; the server file must not grow by a zone on all 13,794 rows.
    expect(rows.length).toBeLessThan(300)
  })

  it('a stored profile without a zone gets the city zone from its coordinates; a given zone wins', () => {
    const yuma = find('Yuma', 'US', 'Arizona')
    const at = { latitude: yuma.lat, longitude: yuma.lon }
    expect(resolveBirthTimezone(at)).toBe('America/Phoenix')
    expect(resolveBirthTimezone({ ...at, timezone: 'America/Los_Angeles' })).toBe(
      'America/Los_Angeles'
    )
    // Not a city of the list: the grid lookup, as before.
    expect(timezoneFromCoordinates(yuma.lat + 0.01, yuma.lon)).toBe('America/Los_Angeles')
    expect(timezoneFromCoordinates(37.5665, 126.978)).toBe('Asia/Seoul')
  })

  it('names the places people would notice, and hands the zone to the picker', () => {
    const zone = (name: string, country: string, region?: string) =>
      zoneOf(find(name, country, region))
    expect(zone('Williston', 'US', 'North Dakota')).toBe('America/Chicago')
    expect(zone('Houlton', 'US', 'Maine')).toBe('America/New_York')
    expect(zone('Copenhagen', 'DK')).toBe('Europe/Copenhagen')
    expect(zone('Khulna', 'BD')).toBe('Asia/Dhaka')
    expect(zone('Dili', 'TL')).toBe('Asia/Dili')
    expect(zone('Jayapura', 'ID')).toBe('Asia/Jayapura')
    expect(zone('Nemuro', 'JP')).toBe('Asia/Tokyo')
    expect(zone('Nicosia', 'CY')).toBe('Asia/Nicosia')
    const hit = new CitySearchIndex(CITIES).search('yuma, arizona', 5)[0]
    expect(hit).toMatchObject({ name: 'Yuma', timezone: 'America/Phoenix' })
  })
})
