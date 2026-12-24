/**
 * User Schema Tests
 * Comprehensive testing for user.ts validation schemas
 * (Auth, Profile, Notification, Feedback, Personality, ICP, Consultation, etc.)
 */
import { describe, it, expect } from 'vitest'
import {
  userProfileUpdateSchema,
  counselorSessionSaveRequestSchema,
  counselorSessionLoadQuerySchema,
  cspReportSchema,
} from '@/lib/api/zodValidation/user'

describe('Profile Schema Tests', () => {
  describe('userProfileUpdateSchema', () => {
    it('should accept valid profile update', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          name: 'John Doe',
          preferredLanguage: 'ko',
        }).success
      ).toBe(true)
    })

    it('should accept tone and reading preferences', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          tonePreference: 'mystical',
          readingLength: 'detailed',
        }).success
      ).toBe(true)
    })

    it('should accept birth info', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          birthDate: '1990-05-15',
          birthTime: '10:30',
          gender: 'male',
          birthCity: 'Seoul',
          tzId: 'Asia/Seoul',
        }).success
      ).toBe(true)
    })

    it('should accept nullable image', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          image: null,
        }).success
      ).toBe(true)
    })

    it('should accept allowlisted image URL', () => {
      // example.com is no longer accepted — must be on the photo-host
      // allowlist (see photoHostAllowlist.ts). Vercel Blob URL is a typical
      // value produced by /api/me/upload-photo.
      expect(
        userProfileUpdateSchema.safeParse({
          image: 'https://abc.public.blob.vercel-storage.com/profile-photos/u1/x.jpg',
        }).success
      ).toBe(true)
    })

    it('should accept Google avatar URL (NextAuth provider)', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          image: 'https://lh3.googleusercontent.com/a/AHcGUjC=s96-c',
        }).success
      ).toBe(true)
    })

    it('should reject arbitrary attacker URL as image', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          image: 'https://example.com/avatar.jpg',
        }).success
      ).toBe(false)
    })

    it('should reject javascript: URL as image', () => {
      expect(
        userProfileUpdateSchema.safeParse({
          image: 'javascript:alert(1)',
        }).success
      ).toBe(false)
    })
  })
})

// Persona Memory Schema Tests — birthChartMemorySchema / sajuProfileMemorySchema /
// personaMemory* 스키마는 이 브랜치에 존재하지 않음 (feature 브랜치에서 추가 예정).

describe('Chat History & Counselor Schema Tests', () => {
  describe('counselorSessionSaveRequestSchema', () => {
    it('should accept valid counselor session', () => {
      expect(
        counselorSessionSaveRequestSchema.safeParse({
          sessionId: 'counselor-session-123',
          messages: [{ role: 'user', content: 'I need guidance' }],
        }).success
      ).toBe(true)
    })

    // 턴별 데이터 소스 태그가 저장본에 남아야 재개한 대화를 사주만/점성만으로 이어 갈 때
    // 과거 질문을 잃지 않는다(예전엔 공용 chatMessageSchema 가 모르는 키라 떼어 냈다).
    it('keeps the per-turn sources tag', () => {
      const r = counselorSessionSaveRequestSchema.safeParse({
        sessionId: 's-1',
        messages: [
          { role: 'user', content: 'Love?', sources: { saju: false, astro: true } },
          { role: 'assistant', content: 'Venus...', sources: { saju: false, astro: true } },
          { role: 'user', content: 'Old turn' },
        ],
      })
      expect(r.success).toBe(true)
      if (!r.success) return
      expect(r.data.messages[0].sources).toEqual({ saju: false, astro: true })
      expect(r.data.messages[1].sources).toEqual({ saju: false, astro: true })
      expect(r.data.messages[2]).not.toHaveProperty('sources')
    })

    it('drops a malformed sources tag without failing the save', () => {
      const r = counselorSessionSaveRequestSchema.safeParse({
        sessionId: 's-1',
        messages: [
          { role: 'user', content: 'Hi', sources: { saju: 'yes', astro: true } },
          { role: 'assistant', content: 'Hello', sources: 'astro' },
        ],
      })
      expect(r.success).toBe(true)
      if (!r.success) return
      expect(r.data.messages[0].sources).toBeUndefined()
      expect(r.data.messages[1].sources).toBeUndefined()
    })
  })

  describe('counselorSessionLoadQuerySchema', () => {
    it('parses empty input successfully (no required fields)', () => {
      // `theme` field removed from schema.
      const result = counselorSessionLoadQuerySchema.safeParse({})
      expect(result.success).toBe(true)
    })
  })
})

describe('System Schema Tests', () => {
  describe('cspReportSchema', () => {
    it('should accept valid CSP report', () => {
      expect(
        cspReportSchema.safeParse({
          'csp-report': {
            'document-uri': 'https://example.com/page',
            'violated-directive': 'script-src',
            'blocked-uri': 'https://evil.com/script.js',
          },
        }).success
      ).toBe(true)
    })

    it('should accept empty csp-report', () => {
      expect(cspReportSchema.safeParse({}).success).toBe(true)
    })
  })
})
