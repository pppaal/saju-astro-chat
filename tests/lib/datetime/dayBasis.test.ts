/**
 * 하루 기준(date basis, 오너 옵션 D) — 보는 사람이 바꿀 수 있는 값(쿠키 · 헤더 · 쿼리)의 검사와 해석.
 *
 *  - strictIanaZone: tzdata 존 이름(또는 링크 → 정식 이름)이거나 런타임 Intl 목록에 정확히 있는
 *    이름만. 대소문자 · 오프셋 · 경로 · 긴 값 · 공백은 버린다(캐시 키 · 엔진에 닿지 않게).
 *  - resolveDayZone: dp_basis=birth → 태어난 곳 / 아니면 dp_tz 쿠키 → IP 존 헤더 → 태어난 곳.
 *  - cellLocationFor: 태어난 곳과 같으면(링크 포함) undefined — 엔진 · 캐시 키가 예전 그대로.
 */
import { describe, it, expect } from 'vitest'
import {
  parseDayBasis,
  resolveDayZone,
  requestedDayZone,
  sameZone,
  strictIanaZone,
  zoneAliases,
} from '@/lib/datetime/dayBasis'
import {
  cellLocationFor,
  cellLocationKey,
  zoneCellLocation,
} from '@/lib/calendar-engine/cellLocation'
import { makeOptionsKey } from '@/lib/calendar-engine'

describe('strictIanaZone', () => {
  it('accepts exact IANA names and canonicalizes links', () => {
    expect(strictIanaZone('America/Los_Angeles')).toBe('America/Los_Angeles')
    expect(strictIanaZone('Asia/Seoul')).toBe('Asia/Seoul')
    expect(strictIanaZone('America/Argentina/Buenos_Aires')).toBe('America/Argentina/Buenos_Aires')
    // 옛 이름(브라우저 · Node ICU 가 아직 내는 것) → 정식 이름. 같은 곳이 두 캐시 행으로 갈리지 않게.
    expect(strictIanaZone('US/Pacific')).toBe('America/Los_Angeles')
    expect(strictIanaZone('Asia/Calcutta')).toBe('Asia/Kolkata')
    expect(strictIanaZone('Europe/Kiev')).toBe('Europe/Kyiv')
  })

  it('rejects anything else', () => {
    for (const bad of [
      undefined,
      null,
      42,
      {},
      '',
      ' ',
      'america/los_angeles',
      'AMERICA/LOS_ANGELES',
      'America/Los Angeles',
      ' America/Los_Angeles',
      'America/Los_Angeles ',
      '+05:00',
      'UTC+9',
      'GMT+9:00',
      '../etc/passwd',
      'America/../Asia/Seoul',
      'America//Chicago',
      '/America/Chicago',
      'America/Chicago/',
      'A/B/C/D',
      'Mars/Olympus_Mons',
      'Not/AZone',
      'America/Los_Angeles;drop',
      'America/Los_Angeles\nx',
      `America/${'x'.repeat(80)}`,
    ]) {
      expect(strictIanaZone(bad), String(bad)).toBeNull()
    }
    expect(requestedDayZone('Not/AZone')).toBeNull()
  })

  it('treats UTC and Etc/* as "no place" (no city to count hours from; privacy browsers report UTC)', () => {
    for (const z of ['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT+5']) expect(strictIanaZone(z), z).toBeNull()
    // 그래서 IP 존 · 태어난 곳으로 간다.
    expect(
      resolveDayZone({ birthZone: 'Asia/Seoul', cookieZone: 'UTC', headerZone: 'Europe/Paris' })
        .timeZone
    ).toBe('Europe/Paris')
  })

  it('sameZone compares canonical names', () => {
    expect(sameZone('US/Pacific', 'America/Los_Angeles')).toBe(true)
    expect(sameZone('Asia/Calcutta', 'Asia/Kolkata')).toBe(true)
    expect(sameZone('Asia/Seoul', 'Asia/Tokyo')).toBe(false)
  })
})

describe('zoneAliases — old names a browser may still report', () => {
  it('lists the area/city links to a canonical zone (Chrome reports Asia/Calcutta)', () => {
    expect(zoneAliases('Asia/Kolkata')).toEqual(['Asia/Calcutta'])
    expect(zoneAliases('Europe/Kyiv')).toContain('Europe/Kiev')
    expect(zoneAliases('America/Indiana/Indianapolis')).toContain('America/Indianapolis')
    for (const a of zoneAliases('Europe/Kyiv')) expect(strictIanaZone(a)).toBe('Europe/Kyiv')
  })

  it('leaves out short legacy names no browser reports, and is empty for most zones', () => {
    expect(zoneAliases('Asia/Seoul')).toEqual([]) // 'ROK' is a link but not a browser name
    expect(zoneAliases('America/Los_Angeles')).toEqual([]) // nor 'US/Pacific'
    expect(zoneAliases('Not/AZone')).toEqual([])
  })
})

describe('parseDayBasis', () => {
  it("is 'birth' only for exactly 'birth'", () => {
    expect(parseDayBasis('birth')).toBe('birth')
    for (const v of [undefined, null, '', 'here', 'BIRTH', ' birth', 'born', 1]) {
      expect(parseDayBasis(v)).toBe('here')
    }
  })
})

describe('resolveDayZone', () => {
  const SEOUL = 'Asia/Seoul'

  it('no viewer input: the birthplace, nothing to switch', () => {
    const z = resolveDayZone({ birthZone: SEOUL })
    expect(z).toMatchObject({
      timeZone: SEOUL,
      basis: 'here',
      hereZone: SEOUL,
      hereInput: null,
      hereSource: 'birth',
      differs: false,
      canSwitch: false,
    })
  })

  it('the dp_tz cookie wins over the IP header', () => {
    const z = resolveDayZone({
      birthZone: SEOUL,
      cookieZone: 'America/Los_Angeles',
      headerZone: 'Europe/Paris',
    })
    expect(z).toMatchObject({
      timeZone: 'America/Los_Angeles',
      hereZone: 'America/Los_Angeles',
      hereInput: 'America/Los_Angeles',
      hereSource: 'cookie',
      differs: true,
      canSwitch: true,
    })
  })

  it('a bad cookie falls to the header, a bad header to the birthplace', () => {
    expect(
      resolveDayZone({ birthZone: SEOUL, cookieZone: 'nope', headerZone: 'Europe/Paris' })
    ).toMatchObject({ timeZone: 'Europe/Paris', hereSource: 'header', hereInput: 'Europe/Paris' })
    expect(
      resolveDayZone({ birthZone: SEOUL, cookieZone: '../x', headerZone: '+09:00' })
    ).toMatchObject({ timeZone: SEOUL, hereSource: 'birth', hereInput: null, canSwitch: false })
  })

  it('keeps the raw input next to the canonical zone (the browser compares its own Intl name)', () => {
    const z = resolveDayZone({ birthZone: SEOUL, cookieZone: 'Asia/Calcutta' })
    expect(z.timeZone).toBe('Asia/Kolkata')
    expect(z.hereInput).toBe('Asia/Calcutta')
  })

  it('dp_basis=birth keeps the birthplace clock and still offers the switch back', () => {
    const z = resolveDayZone({
      birthZone: SEOUL,
      cookieZone: 'America/Los_Angeles',
      basisCookie: 'birth',
    })
    expect(z).toMatchObject({
      timeZone: SEOUL,
      basis: 'birth',
      hereZone: 'America/Los_Angeles',
      differs: false,
      canSwitch: true,
    })
  })

  it('a viewer where they were born (or under a link name for it) has nothing to switch', () => {
    for (const cookieZone of ['Asia/Seoul', 'ROK']) {
      const z = resolveDayZone({ birthZone: SEOUL, cookieZone })
      expect(z.timeZone, cookieZone).toBe(SEOUL)
      expect(z.canSwitch).toBe(false)
      expect(z.differs).toBe(false)
    }
  })
})

describe('cellLocationFor — engine input only when the zone differs', () => {
  it('is undefined for no zone, the birth zone, a link to it, or a bad zone', () => {
    expect(cellLocationFor('America/Los_Angeles', null)).toBeUndefined()
    expect(cellLocationFor('America/Los_Angeles', undefined)).toBeUndefined()
    expect(cellLocationFor('America/Los_Angeles', 'America/Los_Angeles')).toBeUndefined()
    expect(cellLocationFor('America/Los_Angeles', 'US/Pacific')).toBeUndefined()
    expect(cellLocationFor('America/Los_Angeles', 'nope')).toBeUndefined()
  })

  it('a different zone gets its tzdata reference point', () => {
    const c = cellLocationFor('Asia/Seoul', 'US/Pacific')!
    expect(c.timeZone).toBe('America/Los_Angeles')
    expect(c.latitude).toBeCloseTo(34.05, 1)
    expect(c.longitude).toBeCloseTo(-118.24, 1)
    expect(c).toEqual(zoneCellLocation('America/Los_Angeles'))
  })

  it('folds into the build options key only when passed (birth-zone keys stay byte-identical)', () => {
    // 예전 키 그대로 — 이 값이 바뀌면 출생지에서 보는 모든 사람의 월 셀 캐시가 무효가 된다.
    expect(makeOptionsKey({ includeEvidence: false })).toBe('1d5e748ff443e07b')
    expect(makeOptionsKey({ includeEvidence: true })).toBe('2c1818760ba19649')
    const la = zoneCellLocation('America/Los_Angeles')
    const withCell = makeOptionsKey({ includeEvidence: false, cellLocation: la })
    expect(withCell).not.toBe('1d5e748ff443e07b')
    expect(makeOptionsKey({ includeEvidence: false, cellLocation: { ...la } })).toBe(withCell)
    expect(
      makeOptionsKey({
        includeEvidence: false,
        cellLocation: zoneCellLocation('America/New_York'),
      })
    ).not.toBe(withCell)
    expect(cellLocationKey(la)).toMatch(/^America\/Los_Angeles\|34\.\d{4}\|-118\.\d{4}$/)
  })
})
