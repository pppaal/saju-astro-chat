/**
 * <birth_data> 머리 줄 — buildCounselorMetaLines / ziHourMetaNote (순수, 캐시·시계 없음).
 *
 * R3: 평균태양시 23:00 이후 출생이면 사주 일주는 다음 날(子初換日)이고 점성은 민용 날짜다 —
 *     두 날짜를 나란히 적는다(판정 없음).
 * B4: 시간 미상이면 시주·시주 관계·ASC·MC·하우스만 가린다. 일진과 년/월/일주 관계는 유효.
 */
import { describe, it, expect } from 'vitest'
import {
  buildCounselorMetaLines,
  ziHourMetaNote,
  COUNSELOR_CTX_FORMAT_VERSION,
  type CounselorMetaInput,
} from '@/lib/destiny/counselorContextCache'

const base = (over: Partial<CounselorMetaInput> = {}): CounselorMetaInput => ({
  birthDate: '1990-12-31',
  birthTime: '23:59',
  birthTimeUnknown: false,
  birthCityUnknown: false,
  gender: 'male',
  latitude: 37.5665,
  longitude: 126.978,
  pillarLongitude: 126.978,
  timezone: 'Asia/Seoul',
  lang: 'en',
  sources: { saju: true, astro: true },
  ...over,
})

describe('ziHourMetaNote (R3)', () => {
  it('1990-12-31 23:59 Seoul → solar 23:27, saju day 1991-01-01 (辛未), astro on civil date', () => {
    expect(ziHourMetaNote(base())).toBe(
      'zi-hour: solar 23:27 → saju day 1991-01-01 (day pillar 辛未); astro uses civil 1990-12-31'
    )
    expect(ziHourMetaNote(base({ lang: 'ko' }))).toBe(
      '자시: 진태양 23:27 → 사주 일자 1991-01-01(일주 辛未); 점성은 민간일 1990-12-31'
    )
  })

  it('saju-only drops the astro tail; astro-only or time unknown gives no note', () => {
    expect(ziHourMetaNote(base({ sources: { saju: true, astro: false } }))).toBe(
      'zi-hour: solar 23:27 → saju day 1991-01-01 (day pillar 辛未)'
    )
    expect(ziHourMetaNote(base({ sources: { saju: false, astro: true } }))).toBe('')
    expect(ziHourMetaNote(base({ birthTimeUnknown: true, birthTime: '12:00' }))).toBe('')
  })

  it('civil 23:20 in Seoul is still solar 22:48 → no note; 14:30 → no note', () => {
    expect(ziHourMetaNote(base({ birthTime: '23:20' }))).toBe('')
    expect(ziHourMetaNote(base({ birthDate: '1990-05-15', birthTime: '14:30' }))).toBe('')
  })

  it('uses the pillar longitude (zone meridian when the city is unknown)', () => {
    // 존 기준 경도 135° 면 23:59 민용 = 진태양 23:59 그대로.
    expect(
      ziHourMetaNote(
        base({
          birthCityUnknown: true,
          latitude: undefined,
          longitude: undefined,
          pillarLongitude: 135,
        })
      )
    ).toBe(
      'zi-hour: solar 23:59 → saju day 1991-01-01 (day pillar 辛未); astro uses civil 1990-12-31'
    )
  })
})

describe('buildCounselorMetaLines (B4 · R3)', () => {
  it('appends the zi-hour note to the [Meta] line', () => {
    const [meta, ...rest] = buildCounselorMetaLines(base())
    expect(meta).toBe(
      '[Meta] birthDate: 1990-12-31 | birthTime: 23:59 | gender: M | location: 37.5665,126.9780 | timezone: Asia/Seoul | birthTimeUnknown: false | birthCityUnknown: false | zi-hour: solar 23:27 → saju day 1991-01-01 (day pillar 辛未); astro uses civil 1990-12-31'
    )
    expect(rest).toEqual([])
  })

  it('time unknown: masks only hour-dependent facts, iljin stays usable (ko/en pair)', () => {
    const en = buildCounselorMetaLines(base({ birthTimeUnknown: true, birthTime: '12:00' }))
    expect(en[0]).toContain('birthTime: unknown')
    expect(en[0]).not.toContain('zi-hour')
    expect(en[1]).toBe(
      '# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked; iljin and its relations to year/month/day are fine.'
    )
    const ko = buildCounselorMetaLines(
      base({ birthTimeUnknown: true, birthTime: '12:00', lang: 'ko' })
    )
    expect(ko[0]).toContain('birthTime: 미상')
    expect(ko[1]).toBe(
      '# 시간 미상 — 시주·시주 관련 관계·ASC·MC·하우스는 가려짐; 일진과 연/월/일주 관계는 사용 가능.'
    )
  })

  it('city unknown adds its own flag and an unknown location; EN has no Hangul', () => {
    const en = buildCounselorMetaLines(base({ birthCityUnknown: true, lang: 'en' }))
    expect(en[0]).toContain('location: unknown')
    expect(en).toContain('# Birth city unknown — avoid location-dependent conclusions.')
    expect(/[가-힣]/.test(en.join('\n'))).toBe(false)
  })

  it('format version is v15', () => {
    expect(COUNSELOR_CTX_FORMAT_VERSION).toBe('v15')
  })
})
