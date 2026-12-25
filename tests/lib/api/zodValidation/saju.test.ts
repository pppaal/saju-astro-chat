/**
 * Saju, Astrology & Destiny Map Schema Tests
 * Comprehensive testing for saju.ts validation schemas
 */
import { describe, it, expect } from 'vitest'
import {
  sajuRequestSchema,
  sajuCalculationRequestSchema,
  sajuChatStreamSchema,
  astrologyOptionsSchema,
  astrologyRequestSchema,
  advancedAstrologyOptionsSchema,
  advancedAstrologyRequestSchema,
  astroBirthDataSchema,
  astroChartDataSchema,
  astrologyChatStreamSchema,
  astrologyDetailsSchema,
  precomputeChartRequestSchema,
  destinyMapRequestSchema,
  destinyMapContextSchema,
  destinyMapChatSchema,
  sajuFactorsSchema,
  astroFactorsSchema,
  calendarSaveRequestSchema,
  calendarQuerySchema,
  calendarMainQuerySchema,
  calendarPageQuerySchema,
  cacheChartSchema,
  cachedChartDataSchema,
  cacheChartSaveSchema,
  cacheChartDeleteSchema,
  cacheChartGetQuerySchema,
  personDataSchema,
  relationTypeSchema,
  compatibilityPersonInputSchema,
  compatibilityRequestSchema,
  compatibilitySaveRequestSchema,
  compatibilityChatRequestSchema,
  compatibilityAnalysisSchema,
  counselorPersonSchema,
  compatibilityCounselorRequestSchema,
  counselorRealtimeRequestSchema,
  counselorWarmRequestSchema,
  latlonToTimezoneSchema,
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
  describe('sajuRequestSchema', () => {
    const validRequest = {
      birthDate: '1990-05-15',
      birthTime: '10:30',
      gender: 'male',
      calendarType: 'solar',
      timezone: 'Asia/Seoul',
    }

    it('should accept valid saju request', () => {
      expect(sajuRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept lunar calendar type', () => {
      expect(sajuRequestSchema.safeParse({ ...validRequest, calendarType: 'lunar' }).success).toBe(
        true
      )
    })

    it('should accept optional userTimezone', () => {
      expect(
        sajuRequestSchema.safeParse({ ...validRequest, userTimezone: 'America/New_York' }).success
      ).toBe(true)
    })

    it('should accept optional locale', () => {
      expect(sajuRequestSchema.safeParse({ ...validRequest, locale: 'ko' }).success).toBe(true)
    })

    it('should reject missing required fields', () => {
      const { gender, ...rest } = validRequest
      expect(sajuRequestSchema.safeParse(rest).success).toBe(false)
    })

    it('should reject invalid calendar type', () => {
      expect(
        sajuRequestSchema.safeParse({ ...validRequest, calendarType: 'gregorian' }).success
      ).toBe(false)
    })
  })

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

  describe('sajuChatStreamSchema', () => {
    const validRequest = {
      messages: [{ role: 'user', content: 'Tell me about my fortune' }],
    }

    it('should accept valid chat stream request', () => {
      expect(sajuChatStreamSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept saju context', () => {
      expect(
        sajuChatStreamSchema.safeParse({
          ...validRequest,
          saju: { dayMaster: '갑' },
        }).success
      ).toBe(true)
    })

    it('should accept locale', () => {
      expect(sajuChatStreamSchema.safeParse({ ...validRequest, locale: 'ko' }).success).toBe(true)
      expect(sajuChatStreamSchema.safeParse({ ...validRequest, locale: 'en' }).success).toBe(true)
    })

    it('should reject empty messages', () => {
      expect(sajuChatStreamSchema.safeParse({ messages: [] }).success).toBe(false)
    })

    it('should reject too many messages', () => {
      const tooMany = { messages: Array(101).fill({ role: 'user', content: 'test' }) }
      expect(sajuChatStreamSchema.safeParse(tooMany).success).toBe(false)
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

  describe('advancedAstrologyRequestSchema', () => {
    const validRequest = {
      birthDate: '1990-05-15',
      birthTime: '10:30',
      latitude: 37.5665,
      longitude: 126.978,
      timezone: 'Asia/Seoul',
      calculationType: 'progressions',
    }

    it('should accept valid advanced request', () => {
      expect(advancedAstrologyRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept all calculation types', () => {
      // 'rectification' 은 죽은 코드라 제거됨(라우트·호출부 0) — enum 에서 빠짐.
      const types = [
        'asteroids',
        'draconic',
        'eclipses',
        'electional',
        'fixed-stars',
        'harmonics',
        'lunar-return',
        'midpoints',
        'progressions',
      ]
      types.forEach((type) => {
        expect(
          advancedAstrologyRequestSchema.safeParse({ ...validRequest, calculationType: type })
            .success
        ).toBe(true)
      })
    })

    it('should accept optional targetDate', () => {
      expect(
        advancedAstrologyRequestSchema.safeParse({
          ...validRequest,
          targetDate: '2025-01-01',
        }).success
      ).toBe(true)
    })

    it('should accept optional advanced options', () => {
      expect(
        advancedAstrologyRequestSchema.safeParse({
          ...validRequest,
          options: { harmonicNumber: 7, progressionType: 'secondary' },
        }).success
      ).toBe(true)
    })
  })

  describe('astrologyChatStreamSchema', () => {
    it('should accept valid chat stream', () => {
      expect(
        astrologyChatStreamSchema.safeParse({
          messages: [{ role: 'user', content: 'What does my chart say?' }],
        }).success
      ).toBe(true)
    })

    it('should accept birthData', () => {
      expect(
        astrologyChatStreamSchema.safeParse({
          messages: [{ role: 'user', content: 'test' }],
          birthData: { birthDate: '1990-05-15', birthTime: '10:30' },
        }).success
      ).toBe(true)
    })

    it('should accept chartData', () => {
      expect(
        astrologyChatStreamSchema.safeParse({
          messages: [{ role: 'user', content: 'test' }],
          chartData: { sunSign: 'Aries', moonSign: 'Taurus' },
        }).success
      ).toBe(true)
    })
  })

  describe('astrologyDetailsSchema', () => {
    it('should accept valid details request', () => {
      expect(
        astrologyDetailsSchema.safeParse({
          birthDate: '1990-05-15',
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })

    it('should accept optional birthTime', () => {
      expect(
        astrologyDetailsSchema.safeParse({
          birthDate: '1990-05-15',
          birthTime: '10:30',
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })
  })

  describe('precomputeChartRequestSchema', () => {
    it('should accept valid precompute request', () => {
      expect(
        precomputeChartRequestSchema.safeParse({
          birthDate: '1990-05-15',
          birthTime: '10:30',
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })

    it('should accept optional gender and timezone', () => {
      expect(
        precomputeChartRequestSchema.safeParse({
          birthDate: '1990-05-15',
          birthTime: '10:30',
          latitude: 37.5665,
          longitude: 126.978,
          gender: 'male',
          timezone: 'Asia/Seoul',
        }).success
      ).toBe(true)
    })
  })
})

describe('Destiny Map Schema Tests', () => {
  describe('destinyMapRequestSchema', () => {
    const validRequest = {
      birthDate: '1990-05-15',
      birthTime: '10:30',
      gender: 'male',
      timezone: 'Asia/Seoul',
    }

    it('should accept valid request', () => {
      expect(destinyMapRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should default calendarType to solar', () => {
      const result = destinyMapRequestSchema.safeParse(validRequest)
      if (result.success) {
        expect(result.data.calendarType).toBe('solar')
      }
    })

    it('should accept optional coordinates', () => {
      expect(
        destinyMapRequestSchema.safeParse({
          ...validRequest,
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })
  })

  describe('destinyMapContextSchema', () => {
    it('should accept valid context', () => {
      expect(
        destinyMapContextSchema.safeParse({
          theme: 'career',
          sessionId: 'session-123',
          previousTopics: ['love', 'health'],
        }).success
      ).toBe(true)
    })

    it('should accept userPreferences', () => {
      expect(
        destinyMapContextSchema.safeParse({
          userPreferences: {
            detailLevel: 'detailed',
            focusArea: 'career',
          },
        }).success
      ).toBe(true)
    })
  })

  describe('destinyMapChatSchema', () => {
    it('should accept valid chat request', () => {
      expect(
        destinyMapChatSchema.safeParse({
          messages: [{ role: 'user', content: 'Tell me about my destiny' }],
        }).success
      ).toBe(true)
    })

    it('should accept saju and astro context', () => {
      expect(
        destinyMapChatSchema.safeParse({
          messages: [{ role: 'user', content: 'test' }],
          saju: { dayMaster: '갑' },
          astro: { sunSign: 'Aries' },
        }).success
      ).toBe(true)
    })
  })
})

describe('Calendar Schema Tests', () => {
  describe('sajuFactorsSchema', () => {
    it('should accept valid saju factors', () => {
      expect(
        sajuFactorsSchema.safeParse({
          dayMaster: '갑',
          currentDaeun: '을미',
          favorableElements: ['수', '목'],
          unfavorableElements: ['화'],
        }).success
      ).toBe(true)
    })
  })

  describe('astroFactorsSchema', () => {
    it('should accept valid astro factors', () => {
      expect(
        astroFactorsSchema.safeParse({
          sunSign: 'Aries',
          moonPhase: 'Full Moon',
          mercuryRetrograde: true,
          voidOfCourseMoon: false,
        }).success
      ).toBe(true)
    })
  })

  describe('calendarSaveRequestSchema', () => {
    it('should accept valid save request', () => {
      expect(
        calendarSaveRequestSchema.safeParse({
          date: '2024-06-15',
          grade: 4,
          score: 85,
          title: 'Good Day for Career',
        }).success
      ).toBe(true)
    })

    it('should accept full data', () => {
      // grade max = 4 (schema)
      expect(
        calendarSaveRequestSchema.safeParse({
          date: '2024-06-15',
          grade: 4,
          score: 95,
          title: 'Excellent Day',
          description: 'Very auspicious day',
          summary: 'Great for new beginnings',
          categories: ['career', 'love'],
          bestTimes: ['09:00', '14:00'],
          sajuFactors: { dayMaster: '갑' },
          astroFactors: { sunSign: 'Leo' },
          recommendations: ['Start new projects'],
          warnings: ['Avoid conflicts'],
        }).success
      ).toBe(true)
    })
  })

  describe('calendarQuerySchema', () => {
    it('should accept valid query', () => {
      expect(
        calendarQuerySchema.safeParse({
          date: '2024-06-15',
        }).success
      ).toBe(true)
    })

    it('should transform year string to number', () => {
      const result = calendarQuerySchema.safeParse({ year: '2024' })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.year).toBe(2024)
      }
    })
  })

  describe('calendarMainQuerySchema', () => {
    it('should accept valid main query', () => {
      expect(
        calendarMainQuerySchema.safeParse({
          birthDate: '1990-05-15',
        }).success
      ).toBe(true)
    })

    it('should use defaults', () => {
      const result = calendarMainQuerySchema.safeParse({ birthDate: '1990-05-15' })
      if (result.success) {
        expect(result.data.birthTime).toBe('00:00')
        expect(result.data.birthPlace).toBe('Seoul')
        expect(result.data.gender).toBe('male')
        expect(result.data.locale).toBe('ko')
      }
    })
  })
})

describe('Cache Chart Schema Tests', () => {
  describe('cacheChartSchema', () => {
    it('should accept valid cache chart request', () => {
      expect(
        cacheChartSchema.safeParse({
          birthDate: '1990-05-15',
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })
  })

  describe('cacheChartSaveSchema', () => {
    it('should accept valid save request', () => {
      expect(
        cacheChartSaveSchema.safeParse({
          birthDate: '1990-05-15',
          birthTime: '10:30',
          latitude: 37.5665,
          longitude: 126.978,
          data: {
            calculatedAt: '2024-06-15T10:30:00Z',
          },
        }).success
      ).toBe(true)
    })
  })
})

describe('Compatibility Schema Tests', () => {
  describe('personDataSchema', () => {
    it('should accept valid person data', () => {
      expect(
        personDataSchema.safeParse({
          name: 'John',
          birthDate: '1990-05-15',
          birthTime: '10:30',
          latitude: 37.5665,
          longitude: 126.978,
          timezone: 'Asia/Seoul',
        }).success
      ).toBe(true)
    })
  })

  describe('relationTypeSchema', () => {
    it('should accept valid relation types', () => {
      expect(relationTypeSchema.safeParse('friend').success).toBe(true)
      expect(relationTypeSchema.safeParse('lover').success).toBe(true)
      expect(relationTypeSchema.safeParse('other').success).toBe(true)
    })

    it('should reject invalid relation type', () => {
      expect(relationTypeSchema.safeParse('enemy').success).toBe(false)
    })
  })

  describe('compatibilityPersonInputSchema', () => {
    const validPerson = {
      date: '1990-05-15',
      time: '10:30',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    }

    it('should accept valid person', () => {
      expect(compatibilityPersonInputSchema.safeParse(validPerson).success).toBe(true)
    })

    it('should require relationNoteToP1 when relationToP1 is other', () => {
      expect(
        compatibilityPersonInputSchema.safeParse({
          ...validPerson,
          relationToP1: 'other',
        }).success
      ).toBe(false)

      expect(
        compatibilityPersonInputSchema.safeParse({
          ...validPerson,
          relationToP1: 'other',
          relationNoteToP1: 'Business partner',
        }).success
      ).toBe(true)
    })
  })

  describe('compatibilityRequestSchema', () => {
    const person1 = {
      date: '1990-05-15',
      time: '10:30',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    }
    const person2 = {
      ...person1,
      date: '1992-08-20',
      relationToP1: 'lover',
    }

    it('should accept valid request', () => {
      expect(
        compatibilityRequestSchema.safeParse({
          persons: [person1, person2],
        }).success
      ).toBe(true)
    })

    it('should reject single person', () => {
      expect(
        compatibilityRequestSchema.safeParse({
          persons: [person1],
        }).success
      ).toBe(false)
    })

    it('should reject more than 4 persons', () => {
      const persons = Array(5)
        .fill(null)
        .map((_, i) => ({
          ...person1,
          date: `199${i}-01-01`,
          relationToP1: i > 0 ? 'friend' : undefined,
        }))
      expect(compatibilityRequestSchema.safeParse({ persons }).success).toBe(false)
    })
  })

  describe('compatibilitySaveRequestSchema', () => {
    it('should accept valid save request', () => {
      expect(
        compatibilitySaveRequestSchema.safeParse({
          people: [
            {
              name: 'John',
              birthDate: '1990-05-15',
              birthTime: '10:30',
              latitude: 37.5,
              longitude: 126.9,
              timezone: 'Asia/Seoul',
            },
            {
              name: 'Jane',
              birthDate: '1992-08-20',
              birthTime: '14:00',
              latitude: 37.5,
              longitude: 126.9,
              timezone: 'Asia/Seoul',
            },
          ],
          report: 'Compatibility analysis report content',
          compatibilityScore: 85,
        }).success
      ).toBe(true)
    })
  })

  describe('compatibilityChatRequestSchema', () => {
    it('should accept valid chat request', () => {
      expect(
        compatibilityChatRequestSchema.safeParse({
          persons: [
            { name: 'John', date: '1990-05-15' },
            { name: 'Jane', date: '1992-08-20' },
          ],
          messages: [{ role: 'user', content: 'How compatible are we?' }],
        }).success
      ).toBe(true)
    })
  })

  describe('compatibilityAnalysisSchema', () => {
    it('should accept valid analysis request', () => {
      expect(
        compatibilityAnalysisSchema.safeParse({
          person1: {
            birthDate: '1990-05-15',
            birthTime: '10:30',
            latitude: 37.5665,
            longitude: 126.978,
            timezone: 'Asia/Seoul',
          },
          person2: {
            birthDate: '1992-08-20',
            birthTime: '14:00',
            latitude: 37.5665,
            longitude: 126.978,
            timezone: 'Asia/Seoul',
          },
          analysisType: 'romantic',
        }).success
      ).toBe(true)
    })
  })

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

    // An unknown birth time may arrive as '' (old links, recent pairs kept in the browser).
    it.each(['time', 'birthTime'])('reads an empty %s as not given, keeps a real one', (key) => {
      for (const blank of ['', '  ']) {
        const r = counselorPersonSchema.safeParse({ name: 'John', [key]: blank, timeUnknown: true })
        expect(r.success && r.data).toEqual({ name: 'John', timeUnknown: true })
      }
      const midnight = counselorPersonSchema.safeParse({ [key]: '00:00', timeUnknown: false })
      expect(midnight.success && midnight.data).toEqual({ [key]: '00:00', timeUnknown: false })
      expect(counselorPersonSchema.safeParse({ [key]: '25:99' }).success).toBe(false)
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
  describe('latlonToTimezoneSchema', () => {
    it('should accept valid coordinates', () => {
      expect(
        latlonToTimezoneSchema.safeParse({
          latitude: 37.5665,
          longitude: 126.978,
        }).success
      ).toBe(true)
    })

    it('should reject invalid coordinates', () => {
      expect(
        latlonToTimezoneSchema.safeParse({
          latitude: 100,
          longitude: 200,
        }).success
      ).toBe(false)
    })
  })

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
