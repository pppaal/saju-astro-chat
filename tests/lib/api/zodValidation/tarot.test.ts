/**
 * Tarot Schema Tests
 * Comprehensive testing for tarot.ts validation schemas
 */
import { describe, it, expect } from 'vitest'
import {
  tarotCardSaveSchema,
  tarotCardInsightSchema,
  tarotSaveRequestSchema,
  tarotQuerySchema,
  tarotDrawSchema,
  tarotInterpretStreamSchema,
} from '@/lib/api/zodValidation/tarot'

describe('Tarot Card Schemas', () => {
  describe('tarotCardSaveSchema', () => {
    const validCard = {
      cardId: 'the-fool',
      name: 'The Fool',
      image: '/cards/fool.jpg',
      isReversed: false,
      position: 'Past',
    }

    it('should accept valid card', () => {
      expect(tarotCardSaveSchema.safeParse(validCard).success).toBe(true)
    })

    it('should accept reversed card', () => {
      expect(tarotCardSaveSchema.safeParse({ ...validCard, isReversed: true }).success).toBe(true)
    })

    it('should reject missing cardId', () => {
      const { cardId, ...rest } = validCard
      expect(tarotCardSaveSchema.safeParse(rest).success).toBe(false)
    })

    it('should reject empty name', () => {
      expect(tarotCardSaveSchema.safeParse({ ...validCard, name: '' }).success).toBe(false)
    })

    it('should reject too long image URL', () => {
      expect(tarotCardSaveSchema.safeParse({ ...validCard, image: 'a'.repeat(501) }).success).toBe(
        false
      )
    })
  })

  describe('tarotCardInsightSchema', () => {
    const validInsight = {
      position: 'Past',
      card_name: 'The Fool',
      is_reversed: false,
      interpretation: 'A new beginning awaits you',
    }

    it('should accept valid insight', () => {
      expect(tarotCardInsightSchema.safeParse(validInsight).success).toBe(true)
    })

    it('should reject too long interpretation', () => {
      // interpretation max 가 12000 으로 넓혀짐(LLM 긴 해석 허용) — 초과분으로 검사.
      expect(
        tarotCardInsightSchema.safeParse({
          ...validInsight,
          interpretation: 'a'.repeat(12001),
        }).success
      ).toBe(false)
    })
  })
})

describe('Tarot Request Schemas', () => {
  describe('tarotSaveRequestSchema', () => {
    const validRequest = {
      question: 'What does my future hold?',
      spreadId: 'three-card',
      spreadTitle: 'Past-Present-Future',
      cards: [
        {
          cardId: 'the-fool',
          name: 'The Fool',
          image: '/fool.jpg',
          isReversed: false,
          position: 'Past',
        },
      ],
    }

    it('should accept valid save request', () => {
      expect(tarotSaveRequestSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept optional fields', () => {
      expect(
        tarotSaveRequestSchema.safeParse({
          ...validRequest,
          theme: 'love',
          overallMessage: 'A journey of growth awaits',
          guidance: 'Follow your heart',
          affirmation: 'I am open to new beginnings',
          source: 'standalone',
          locale: 'ko',
        }).success
      ).toBe(true)
    })

    it('should accept counselor source', () => {
      expect(
        tarotSaveRequestSchema.safeParse({
          ...validRequest,
          source: 'counselor',
          counselorSessionId: 'session-123',
        }).success
      ).toBe(true)
    })

    it('should accept question context metadata', () => {
      expect(
        tarotSaveRequestSchema.safeParse({
          ...validRequest,
          questionContext: {
            question_summary: 'Relationship response outlook',
            direct_answer: 'A short reply is more likely than a long conversation.',
            question_profile: {
              type: { code: 'other_response', label: '상대 반응' },
              subject: { code: 'other_person', label: '상대방' },
              focus: { code: 'reply', label: '답변' },
              timeframe: { code: 'short_term', label: '단기' },
              tone: { code: 'prediction', label: '예측' },
            },
          },
        }).success
      ).toBe(true)
    })

    it('should reject empty cards', () => {
      expect(
        tarotSaveRequestSchema.safeParse({
          ...validRequest,
          cards: [],
        }).success
      ).toBe(false)
    })

    it('should reject too many cards', () => {
      expect(
        tarotSaveRequestSchema.safeParse({
          ...validRequest,
          cards: Array(21).fill(validRequest.cards[0]),
        }).success
      ).toBe(false)
    })

    it('should trim question', () => {
      const result = tarotSaveRequestSchema.safeParse({
        ...validRequest,
        question: '  What is my fortune?  ',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.question).toBe('What is my fortune?')
      }
    })
  })

  describe('tarotQuerySchema', () => {
    it('should accept empty query', () => {
      expect(tarotQuerySchema.safeParse({}).success).toBe(true)
    })

    it('should use defaults', () => {
      const result = tarotQuerySchema.safeParse({})
      if (result.success) {
        expect(result.data.limit).toBe(10)
        expect(result.data.offset).toBe(0)
      }
    })

    it('should accept custom values', () => {
      // `theme` field 는 schema 에서 제거됨 — limit/offset 만 남음.
      const result = tarotQuerySchema.safeParse({
        limit: 50,
        offset: 20,
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.limit).toBe(50)
        expect(result.data.offset).toBe(20)
      }
    })

    it('should reject invalid limit', () => {
      expect(tarotQuerySchema.safeParse({ limit: 0 }).success).toBe(false)
      expect(tarotQuerySchema.safeParse({ limit: 101 }).success).toBe(false)
    })
  })

  describe('tarotDrawSchema', () => {
    it('should accept valid draw request', () => {
      expect(
        tarotDrawSchema.safeParse({
          categoryId: 'love',
          spreadId: 'three-card',
        }).success
      ).toBe(true)
    })

    it('should accept optional question context', () => {
      expect(
        tarotDrawSchema.safeParse({
          categoryId: 'general-insight',
          spreadId: 'quick-reading',
          questionContext: {
            question_summary: 'Current flow reading',
            intent: 'flow',
          },
        }).success
      ).toBe(true)
    })

    it('should reject empty categoryId', () => {
      expect(
        tarotDrawSchema.safeParse({
          categoryId: '',
          spreadId: 'three-card',
        }).success
      ).toBe(false)
    })

    it('should trim values', () => {
      const result = tarotDrawSchema.safeParse({
        categoryId: '  love  ',
        spreadId: '  three-card  ',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.categoryId).toBe('love')
        expect(result.data.spreadId).toBe('three-card')
      }
    })
  })

  describe('tarotInterpretStreamSchema', () => {
    const validRequest = {
      categoryId: 'general',
      cards: [{ name: 'The Sun', isReversed: false, position: 'Outcome' }],
    }

    it('should accept valid stream request', () => {
      expect(tarotInterpretStreamSchema.safeParse(validRequest).success).toBe(true)
    })

    it('should accept all optional fields', () => {
      expect(
        tarotInterpretStreamSchema.safeParse({
          ...validRequest,
          spreadId: 'single-card',
          spreadTitle: 'Daily Card',
          userQuestion: 'What should I focus on today?',
          language: 'en',
          birthdate: '1990-05-15',
          zodiacSign: 'Taurus',
          previousReadings: ['Reading 1', 'Reading 2'],
          questionMood: 'curious',
        }).success
      ).toBe(true)
    })

    it('should accept all question moods', () => {
      const moods = ['worried', 'curious', 'hopeful', 'urgent', 'neutral']
      moods.forEach((mood) => {
        expect(
          tarotInterpretStreamSchema.safeParse({
            ...validRequest,
            questionMood: mood,
          }).success
        ).toBe(true)
      })
    })
  })
})
