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
    // 둘 다 — 예전 문구 그대로(시주·시주 관계·앵글·하우스만 가림, 일진과 년/월주 관계는 유효).
    // 서울 출생일은 평균태양시 23:00(민용 23:32)에 일주가 바뀌므로 '일' 은 대안 줄로 따로 붙는다.
    const c = { birthDate: '1990-05-15', birthTimeUnknown: true, birthTime: '12:00' }
    const en = buildCounselorMetaLines(base({ ...c, gender: 'female' }))
    expect(en[0]).toContain('birthTime: unknown')
    expect(en[0]).not.toContain('day turn')
    expect(en[1]).toMatch(
      /^# Birth time unknown — hour pillar, hour-based relations, ASC, MC and houses are masked; iljin and its relations to year\/month are fine; day pillar /
    )
    const ko = buildCounselorMetaLines(base({ ...c, gender: 'female', lang: 'ko' }))
    expect(ko[0]).toContain('birthTime: 미상')
    expect(ko[1]).toMatch(
      /^# 시간 미상 — 시주·시주 관련 관계·ASC·MC·하우스는 가려짐; 일진과 연\/월주 관계는 사용 가능; 일주 /
    )
  })

  // 점성만 — 사주 낱말(시주·일진·일주·대운) 없이 가려지는 점성 항목만(v21). 예전엔 점성만 컨텍스트에도
  // 'hour pillar … iljin … fine' 이 실려, "사주는 없다"는 범위 지시와 데이터가 어긋났다.
  it('time unknown + astrology only: names only the masked astrology facts (ko/en pair)', () => {
    const astroOnly = { saju: false, astro: true }
    const c = { birthDate: '1988-08-08', birthTime: '12:00', birthTimeUnknown: true }
    const en = buildCounselorMetaLines(base({ ...c, sources: astroOnly }))
    expect(en[1]).toBe(
      '# Birth time unknown — ASC, MC and houses are masked; points marked ~ move over the birth day.'
    )
    expect(en.join('\n')).not.toMatch(/pillar|iljin|daeun|saju/i)
    const ko = buildCounselorMetaLines(base({ ...c, lang: 'ko', sources: astroOnly }))
    expect(ko[1]).toBe('# 시간 미상 — ASC·MC·하우스는 가려짐; ~ 표시 점은 출생일 하루 동안 움직임.')
    expect(ko.join('\n')).not.toMatch(/시주|일진|일주|대운|사주/)
  })

  // 사주만 — 점성 낱말(ASC·MC·하우스) 없이 사주 항목만. 기둥 안정성 줄은 그대로 붙는다.
  it('time unknown + saju only: names only the masked saju facts, keeps the pillar-stability note', () => {
    const sajuOnly = { saju: true, astro: false }
    const c = {
      birthDate: '1988-08-08',
      birthTime: '12:00',
      birthTimeUnknown: true,
      gender: 'female' as const,
      sources: sajuOnly,
    }
    const en = buildCounselorMetaLines(base(c))[1]
    expect(en).toBe(
      '# Birth time unknown — hour pillar and hour-based relations are masked; iljin and its relations to year/month are fine; day pillar 乙未 (甲午 if born before 00:32); rows use 乙未.'
    )
    expect(en).not.toMatch(/\bASC\b|\bMC\b|house/)
    expect(buildCounselorMetaLines(base({ ...c, lang: 'ko' }))[1]).toBe(
      '# 시간 미상 — 시주·시주 관련 관계는 가려짐; 일진과 연/월주 관계는 사용 가능; 일주 乙未(00:32 이전 출생이면 甲午) — 모든 행은 乙未 기준.'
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

  // 4차 블라인드(chat10 r5): 답이 'day pillar'를 그대로 옮기고 그 말을 첫 사주 시기 뒤에 두었다 — 금지어 대신
  // 모델이 베낄 쉬운 말 한 줄(12시간제 시각, 다음 날/전날, 나를 나타내는 오행이 어떻게 바뀌는지).
  it('time unknown + day pillar unstable: one plain line the reply can copy (ko/en; saju only)', () => {
    const c = {
      birthDate: '1988-08-08',
      birthTime: '12:00',
      birthTimeUnknown: true,
      gender: 'female' as const,
    }
    expect(buildCounselorMetaLines(base(c))[2]).toBe(
      '# In plain words: if born before 12:32 a.m., saju counts the birth as the day before, so the element that stands for you stays Wood but turns from its softer kind to its stronger kind, and the whole reading, timing included, could shift.'
    )
    expect(buildCounselorMetaLines(base({ ...c, lang: 'ko' }))[2]).toBe(
      '# 쉬운 말: 오전 0시 32분 전에 태어났다면 사주는 전날 태어난 것으로 봐서, 나를 나타내는 오행은 그대로 나무지만 부드러운 쪽에서 강한 쪽으로 바뀌고 시기까지 풀이 전체가 달라질 수 있음.'
    )
    const late = buildCounselorMetaLines(base({ birthTimeUnknown: true, birthTime: '12:00' }))
    expect(late[2]).toBe(
      '# In plain words: if born at 11:32 p.m. or later, saju counts the birth as the next day, so the element that stands for you stays Metal but turns from its stronger kind to its softer kind, and the whole reading, timing included, could shift.'
    )
    // no saju, no plain line (astrology-only reads the civil date)
    expect(
      buildCounselorMetaLines(base({ ...c, sources: { saju: false, astro: true } }))
    ).toHaveLength(2)
  })

  it('city unknown adds its own flag and an unknown location; EN has no Hangul', () => {
    const en = buildCounselorMetaLines(base({ birthCityUnknown: true, lang: 'en' }))
    expect(en[0]).toContain('location: unknown')
    expect(en).toContain('# Birth city unknown — avoid location-dependent conclusions.')
    expect(/[가-힣]/.test(en.join('\n'))).toBe(false)
  })

  it("format version is v27 (v18 is claude/counselor-quality-3's; v20 is its merge-resolution value)", () => {
    expect(COUNSELOR_CTX_FORMAT_VERSION).toBe('v29')
  })
})
