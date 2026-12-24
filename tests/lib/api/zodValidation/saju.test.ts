/**
 * Saju, Astrology & Destiny Map Schema Tests
 * Comprehensive testing for saju.ts validation schemas
 */
import { describe, it, expect } from 'vitest'
import {
  sajuCalculationRequestSchema,
  astrologyOptionsSchema,
  astrologyRequestSchema,
  counselorPersonSchema,
  compatibilityCounselorRequestSchema,
  counselorRealtimeRequestSchema,
  counselorWarmRequestSchema,
  citiesSearchQuerySchema,
} from '@/lib/api/zodValidation/saju'

describe('Counselor 지오 필드 경계 (passthrough 라도 검증)', () => {
  const base = { messages: [{ role: 'user', content: 'hi' }], birthDate: '1990-05-15' }
  it('정상 좌표/tz/gender 통과 + 미지정 컨텍스트는 passthrough', () => {
    const r = counselorRealtimeRequestSchema.safeParse({
      ...base,
      latitude: 37.5,
      longitude: 127,
      timezone: 'Asia/Seoul',
      gender: 'male',
      birthTime: '08:30',
      someUnknownField: 'kept',
    })
    expect(r.success).toBe(true)
  })
  it('범위 밖 latitude / 잘못된 birthTime 은 거부', () => {
    expect(counselorRealtimeRequestSchema.safeParse({ ...base, latitude: 9999 }).success).toBe(
      false
    )
    expect(counselorRealtimeRequestSchema.safeParse({ ...base, birthTime: '99:99' }).success).toBe(
      false
    )
  })
  // H3: 클라가 프로필 출생 tz 를 싣는다 — 깨진 이름은 턴을 막지 않고 무시된다(서버 resolver 가
  // 좌표 → 기준 존으로 넘어간다). 예전엔 422 였다.
  it('깨진 출생 timezone 은 거절하지 않고 버린다 (H3)', () => {
    const r = counselorRealtimeRequestSchema.safeParse({ ...base, timezone: 'garbage/zone!!' })
    expect(r.success).toBe(true)
    expect(r.success && r.data.timezone).toBeUndefined()
    const w = counselorWarmRequestSchema.safeParse({
      birthDate: '1990-05-15',
      timezone: 'Etc/Unknown',
    })
    expect(w.success).toBe(true)
  })
  // H7: 브라우저가 모르는 기기 tz 를 'Etc/Unknown' 으로 보고하면 예전엔 매 destiny 턴이 422 였다
  // (궁합은 .catch 로 버렸다). 이제 같은 방식으로 버리고, 유효한 기기 tz 는 그대로 둔다.
  it("모르는 기기 userTimezone('Etc/Unknown')은 거절하지 않고 버린다 (H7)", () => {
    const r = counselorRealtimeRequestSchema.safeParse({ ...base, userTimezone: 'Etc/Unknown' })
    expect(r.success).toBe(true)
    expect(r.success && r.data.userTimezone).toBeUndefined()
    const w = counselorWarmRequestSchema.safeParse({
      birthDate: '1990-05-15',
      userTimezone: 'Etc/Unknown',
    })
    expect(w.success).toBe(true)
    const ok = counselorRealtimeRequestSchema.safeParse({
      ...base,
      userTimezone: 'America/Los_Angeles',
    })
    expect(ok.success && ok.data.userTimezone).toBe('America/Los_Angeles')
  })
  it('warm 라우트 스키마도 동일 경계', () => {
    expect(
      counselorWarmRequestSchema.safeParse({ birthDate: '1990-05-15', longitude: 99999 }).success
    ).toBe(false)
  })

  it('malformed birthDate 를 거부한다 (YYYY-MM-DD 강제 — 엔진 garbage-throw 차단)', () => {
    // 예전엔 min(1).max(64) 라 'hello'/'2026-13-99' 가 통과→엔진 throw→차트 없는
    // 컨텍스트가 30일 캐시되고 턴은 과금됐다. 이제 다른 스키마와 동일 dateSchema.
    for (const bad of ['hello', '2026-13-99', '1990/05/15', '90-5-1', '']) {
      expect(
        counselorRealtimeRequestSchema.safeParse({ ...base, birthDate: bad }).success,
        `realtime should reject birthDate="${bad}"`
      ).toBe(false)
      expect(
        counselorWarmRequestSchema.safeParse({ birthDate: bad }).success,
        `warm should reject birthDate="${bad}"`
      ).toBe(false)
    }
    // 정상 포맷은 통과.
    expect(counselorRealtimeRequestSchema.safeParse(base).success).toBe(true)
    expect(counselorWarmRequestSchema.safeParse({ birthDate: '1990-05-15' }).success).toBe(true)
  })

  it('messages 배열/턴 길이 상한을 강제한다 (메모리·토큰 abuse 차단)', () => {
    // 400턴 초과 거부.
    const tooMany = {
      ...base,
      messages: Array.from({ length: 401 }, () => ({ role: 'user', content: 'x' })),
    }
    expect(counselorRealtimeRequestSchema.safeParse(tooMany).success).toBe(false)
    // 400턴 정확히는 통과.
    const atLimit = {
      ...base,
      messages: Array.from({ length: 400 }, () => ({ role: 'user', content: 'x' })),
    }
    expect(counselorRealtimeRequestSchema.safeParse(atLimit).success).toBe(true)
    // 턴 content 20,000자 초과 거부(마지막 user 메시지가 무캡으로 프롬프트에
    // 들어가던 벡터 차단).
    const hugeContent = {
      ...base,
      messages: [{ role: 'user', content: 'a'.repeat(20_001) }],
    }
    expect(counselorRealtimeRequestSchema.safeParse(hugeContent).success).toBe(false)
  })
})

describe('Saju Schema Tests', () => {
  describe('sajuCalculationRequestSchema', () => {
    const validRequest = {
      birthDate: '1990-05-15',
      birthTime: '10:30',
      gender: 'female',
      calendarType: 'solar',
      timezone: 'Asia/Seoul',
    }

    it('should accept valid calculation request', () => {
      expect(sajuCalculationRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept optional latitude/longitude', () => {
      expect(
        sajuCalculationRequestSchema.safeParse({
          ...validRequest,
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })
  })
})

describe('Astrology Schema Tests', () => {
  describe('astrologyOptionsSchema', () => {
    it('should accept valid options', () => {
      expect(
        astrologyOptionsSchema.safeParse({
          houseSystem: 'Placidus',
          includeAsteroids: true,
          includeFixedStars: false,
          aspectOrb: 8,
        }).success
      ).toBe(true)
    })

    it('should accept all house systems', () => {
      const systems = ['Placidus', 'WholeSign', 'Koch', 'Equal', 'Campanus']
      systems.forEach((system) => {
        expect(astrologyOptionsSchema.safeParse({ houseSystem: system }).success).toBe(true)
      })
    })

    it('should reject invalid aspectOrb', () => {
      expect(astrologyOptionsSchema.safeParse({ aspectOrb: -1 }).success).toBe(false)
      expect(astrologyOptionsSchema.safeParse({ aspectOrb: 16 }).success).toBe(false)
    })
  })

  describe('astrologyRequestSchema', () => {
    const validRequest = {
      date: '2024-06-15',
      time: '10:30',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    }

    it('should accept valid request', () => {
      expect(astrologyRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should transform string coordinates to numbers', () => {
      const result = astrologyRequestSchema.safeParse({
        ...validRequest,
        latitude: '37.5665',
        longitude: '126.978',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(typeof result.data.latitude).toBe('number')
        expect(typeof result.data.longitude).toBe('number')
      }
    })

    it('rejects out-of-range / NaN string coordinates (pipe back through bounds)', () => {
      // "99999" → parseFloat 99999 (위도 범위 밖) → 거부. 직전엔 통과해 엔진에 갔다.
      expect(astrologyRequestSchema.safeParse({ ...validRequest, latitude: '99999' }).success).toBe(
        false
      )
      // "abc" → NaN → 거부.
      expect(astrologyRequestSchema.safeParse({ ...validRequest, longitude: 'abc' }).success).toBe(
        false
      )
      // 숫자 분기도 범위 밖이면 거부(기존 동작 확인).
      expect(astrologyRequestSchema.safeParse({ ...validRequest, latitude: 9999 }).success).toBe(
        false
      )
    })

    it('should accept optional options', () => {
      expect(
        astrologyRequestSchema.safeParse({
          ...validRequest,
          options: { houseSystem: 'WholeSign' },
        }).success
      ).toBe(true)
    })
  })
})

describe('Compatibility Schema Tests', () => {
  describe('counselorPersonSchema', () => {
    it('should accept valid counselor person', () => {
      expect(
        counselorPersonSchema.safeParse({
          name: 'John',
          birthDate: '1990-05-15',
          gender: 'male',
          relation: 'self',
        }).success
      ).toBe(true)
    })
  })

  describe('compatibilityCounselorRequestSchema', () => {
    it('should accept valid counselor request', () => {
      expect(
        compatibilityCounselorRequestSchema.safeParse({
          persons: [
            { name: 'John', birthDate: '1990-05-15' },
            { name: 'Jane', birthDate: '1992-08-20' },
          ],
          lang: 'ko',
        }).success
      ).toBe(true)
    })

    it('should accept saju/astro context', () => {
      expect(
        compatibilityCounselorRequestSchema.safeParse({
          persons: [{ name: 'John' }, { name: 'Jane' }],
          person1Saju: { dayMaster: '갑' },
          person1Astro: { sunSign: 'Aries' },
        }).success
      ).toBe(true)
    })

    // 리뷰 sec-2 — 기기가 Node 가 모르는 존을 보고해도 유료 턴 전체가 400 이 되지 않는다:
    // 무효 userTimezone 은 없음으로(서버가 A 의 출생 tz 로 폴백), 유효 존은 그대로.
    it('drops an invalid device userTimezone instead of rejecting the turn', () => {
      const persons = [{ name: 'John' }, { name: 'Jane' }]
      const bad = compatibilityCounselorRequestSchema.safeParse({
        persons,
        userTimezone: 'Etc/Unknown',
      })
      expect(bad.success).toBe(true)
      expect(bad.success && bad.data.userTimezone).toBeUndefined()
      const ok = compatibilityCounselorRequestSchema.safeParse({
        persons,
        userTimezone: 'America/Los_Angeles',
      })
      expect(ok.success && ok.data.userTimezone).toBe('America/Los_Angeles')
    })
  })
})

describe('Utility Schema Tests', () => {
  describe('citiesSearchQuerySchema', () => {
    it('should accept valid query', () => {
      expect(
        citiesSearchQuerySchema.safeParse({
          q: 'Seoul',
        }).success
      ).toBe(true)
    })

    it('should use default limit', () => {
      const result = citiesSearchQuerySchema.safeParse({ q: 'Tokyo' })
      if (result.success) {
        expect(result.data.limit).toBe(10)
      }
    })

    it('should reject empty query', () => {
      expect(citiesSearchQuerySchema.safeParse({ q: '' }).success).toBe(false)
    })

    it('should reject too long query', () => {
      expect(citiesSearchQuerySchema.safeParse({ q: 'a'.repeat(101) }).success).toBe(false)
    })
  })
})
