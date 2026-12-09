/**
 * <birth_data> 머리 줄 — buildCounselorMetaLines / dayTurnMetaNote (순수, 캐시·시계 없음).
 *
 * R3: 사주 일자(평균태양시 23:00 子初換日)와 점성 민용 날짜가 다르면 두 날짜를 나란히 적는다
 *     (판정 없음). 평균태양시 23시대(자시)만이 아니라 DST·존 자오선 서쪽처럼 민용일은 이미
 *     다음 날인데 평균태양시는 아직 전날인 경우도 같은 줄로 잡는다. 두 날짜가 같으면 줄이 없다.
 * B4: 시간 미상이면 시주·시주 관계·ASC·MC·하우스만 가린다. 일진과 년/월/일주 관계는 유효.
 */
import { describe, it, expect } from 'vitest'
import {
  buildCounselorMetaLines,
  dayTurnMetaNote,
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

describe('dayTurnMetaNote (R3)', () => {
  it('1990-12-31 23:59 Seoul → mean solar 23:27 (zi hour), saju day 1991-01-01 (辛未), astro civil date', () => {
    expect(dayTurnMetaNote(base())).toBe(
      'day turn: mean solar 1990-12-31 23:27 (zi hour) → saju day 1991-01-01 (day pillar 辛未); astro uses civil 1990-12-31'
    )
    // KO 는 '평균태양시' — 진태양시(균시차 보정)는 적용하지 않는다(SOLAR_TIME_CONVENTION).
    const ko = dayTurnMetaNote(base({ lang: 'ko' }))
    expect(ko).toBe(
      '일 경계: 평균태양시 1990-12-31 23:27(자시) → 사주 일자 1991-01-01(일주 辛未); 점성은 민용일 1990-12-31'
    )
    expect(ko).not.toContain('진태양')
  })

  it('DST / west of the meridian: civil date already next day, mean solar still the day before', () => {
    // 1987-07-20 00:15 서울 KDT(UTC+10) → UTC 07-19 14:15 → 서울 경도 LMT(UTC+8:28) 07-19 22:43.
    // 자시 전이라 사주 일자는 07-19(己巳), 점성은 민용 07-20 — 예전 자시 전용 줄은 이걸 놓쳤다.
    const note = dayTurnMetaNote(base({ birthDate: '1987-07-20', birthTime: '00:15' }))
    expect(note).toBe(
      'day turn: mean solar 1987-07-19 22:43 → saju day 1987-07-19 (day pillar 己巳); astro uses civil 1987-07-20'
    )
    expect(dayTurnMetaNote(base({ birthDate: '1987-07-20', birthTime: '00:15', lang: 'ko' }))).toBe(
      '일 경계: 평균태양시 1987-07-19 22:43 → 사주 일자 1987-07-19(일주 己巳); 점성은 민용일 1987-07-20'
    )
    expect(note).not.toContain('zi hour')
  })

  it('no note when the saju day equals the civil date (even inside the zi hour)', () => {
    // 2000-01-01 00:10 서울 → 평균태양시 1999-12-31 23:38 → 사주 일자 2000-01-01 = 민용일.
    expect(dayTurnMetaNote(base({ birthDate: '2000-01-01', birthTime: '00:10' }))).toBe('')
    expect(dayTurnMetaNote(base({ birthTime: '23:20' }))).toBe('')
    expect(dayTurnMetaNote(base({ birthDate: '1990-05-15', birthTime: '14:30' }))).toBe('')
  })

  it('saju-only drops the astro tail; astro-only or time unknown gives no note', () => {
    expect(dayTurnMetaNote(base({ sources: { saju: true, astro: false } }))).toBe(
      'day turn: mean solar 1990-12-31 23:27 (zi hour) → saju day 1991-01-01 (day pillar 辛未)'
    )
    expect(dayTurnMetaNote(base({ sources: { saju: false, astro: true } }))).toBe('')
    expect(dayTurnMetaNote(base({ birthTimeUnknown: true, birthTime: '12:00' }))).toBe('')
  })

  it('uses the pillar longitude (zone meridian when the city is unknown)', () => {
    // 존 기준 경도 135° 면 23:59 민용 = 평균태양시 23:59 그대로.
    expect(
      dayTurnMetaNote(
        base({
          birthCityUnknown: true,
          latitude: undefined,
          longitude: undefined,
          pillarLongitude: 135,
        })
      )
    ).toBe(
      'day turn: mean solar 1990-12-31 23:59 (zi hour) → saju day 1991-01-01 (day pillar 辛未); astro uses civil 1990-12-31'
    )
  })
})

describe('buildCounselorMetaLines (B4 · R3)', () => {
  it('appends the day-turn note to the [Meta] line', () => {
    const [meta, ...rest] = buildCounselorMetaLines(base())
    expect(meta).toBe(
      '[Meta] birthDate: 1990-12-31 | birthTime: 23:59 | gender: M | location: 37.5665,126.9780 | timezone: Asia/Seoul | birthTimeUnknown: false | birthCityUnknown: false | day turn: mean solar 1990-12-31 23:27 (zi hour) → saju day 1991-01-01 (day pillar 辛未); astro uses civil 1990-12-31'
    )
    expect(rest).toEqual([])
  })

  it('time unknown: masks only hour-dependent facts; day-based facts stay usable (ko/en pair)', () => {
    // 출생일 안에서 기둥이 안 바뀌는 경우만 예전 문구 그대로 — 사주를 안 고르면 안정성 계산도 없다.
    const astroOnly = { saju: false, astro: true }
    const en = buildCounselorMetaLines(
      base({ birthTimeUnknown: true, birthTime: '12:00', sources: astroOnly })
    )
    expect(en[0]).toContain('birthTime: unknown')
    expect(en[0]).not.toContain('day turn')
    expect(en[1]).toBe(
      '# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked; iljin and its relations to year/month/day are fine.'
    )
    const ko = buildCounselorMetaLines(
      base({ birthTimeUnknown: true, birthTime: '12:00', lang: 'ko', sources: astroOnly })
    )
    expect(ko[0]).toContain('birthTime: 미상')
    expect(ko[1]).toBe(
      '# 시간 미상 — 시주·시주 관련 관계·ASC·MC·하우스는 가려짐; 일진과 연/월/일주 관계는 사용 가능.'
    )
  })

  it('time unknown + day pillar unstable within the birth day: says so, names the noon value rows use (critic gap 1)', () => {
    // 서울 1988-08-08 KDT(UTC+10): 민용 00:32 = 평균태양시 23:00 — 그 전 출생이면 일주 甲午.
    const c = {
      birthDate: '1988-08-08',
      birthTime: '12:00',
      birthTimeUnknown: true,
      gender: 'female' as const,
    }
    expect(buildCounselorMetaLines(base(c))[1]).toBe(
      '# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked; iljin and its relations to year/month are fine; day pillar 乙未 (甲午 if born before 00:32); rows use 乙未.'
    )
    expect(buildCounselorMetaLines(base({ ...c, lang: 'ko' }))[1]).toBe(
      '# 시간 미상 — 시주·시주 관련 관계·ASC·MC·하우스는 가려짐; 일진과 연/월주 관계는 사용 가능; 일주 乙未(00:32 이전 출생이면 甲午) — 모든 행은 乙未 기준.'
    )
    // 대운 시작 나이도 출생일 안에서 바뀌면 함께 적는다(1990-12-31 남: 05:29 전이면 2세).
    expect(buildCounselorMetaLines(base({ birthTimeUnknown: true, birthTime: '12:00' }))[1]).toBe(
      '# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked; iljin and its relations to year/month are fine; day pillar 庚午 (辛未 if born 23:32 or later); rows use 庚午; daeun start age 1 (starts age 2 if born before 05:29).'
    )
  })

  it('city unknown adds its own flag and an unknown location; EN has no Hangul', () => {
    const en = buildCounselorMetaLines(base({ birthCityUnknown: true, lang: 'en' }))
    expect(en[0]).toContain('location: unknown')
    expect(en).toContain('# Birth city unknown — avoid location-dependent conclusions.')
    expect(/[가-힣]/.test(en.join('\n'))).toBe(false)
  })

  it("format version is v19 (v18 is claude/counselor-quality-3's)", () => {
    expect(COUNSELOR_CTX_FORMAT_VERSION).toBe('v19')
  })
})
