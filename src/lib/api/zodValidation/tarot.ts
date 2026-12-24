/**
 * Tarot Schemas
 */

import { z } from 'zod'
import { localeSchema } from './common'

// ============ Tarot Card Schemas ============

export const tarotCardSaveSchema = z.object({
  cardId: z.string().max(100),
  name: z.string().min(1).max(120),
  image: z.string().max(500),
  isReversed: z.boolean(),
  position: z.string().min(1).max(100),
})

export const tarotCardInsightSchema = z.object({
  // LLM 이 질문 맥락에 맞춰 자유 명명 → 한 문장급으로 길어질 수 있어 여유.
  position: z.string().max(300),
  card_name: z.string().max(200),
  is_reversed: z.boolean(),
  // 카드별 해석. 장문(특히 한국어) 리딩이 5000 자를 넘어 저장이 통째로
  // 검증 실패(400)하던 회귀 → 넉넉히 상향.
  interpretation: z.string().max(12000),
})

const tarotQuestionProfileFieldSchema = z.object({
  code: z.string().max(200),
  label: z.string().max(300),
})

const tarotQuestionContextSchema = z.object({
  question_summary: z.string().max(4000).optional(),
  question_profile: z
    .object({
      type: tarotQuestionProfileFieldSchema,
      subject: tarotQuestionProfileFieldSchema,
      focus: tarotQuestionProfileFieldSchema,
      timeframe: tarotQuestionProfileFieldSchema,
      tone: tarotQuestionProfileFieldSchema,
    })
    .optional(),
  direct_answer: z.string().max(4000).optional(),
  intent: z.string().max(200).optional(),
  intent_label: z.string().max(300).optional(),
})

// 보충 카드 (클래리파이어) — 한 장 한정. 자리(position) 없음.
const tarotClarifierCardSchema = z.object({
  name: z.string().min(1).max(120),
  nameKo: z.string().max(120).optional(),
  isReversed: z.boolean(),
  // LLM 이 클래리파이어 직후 흘려준 보충 해석 (있는 경우). 카운슬러 채팅의
  // assistant turn 과 별개로, 단독 리딩에서 채팅 안 거치고 카드 단독 저장
  // 케이스용.
  followupAnswer: z.string().max(3000).optional(),
})

// 결과 화면 followup 채팅의 한 turn — user 또는 assistant.
const tarotFollowupTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(4000),
})

// ============ Tarot Request Schemas ============

export const tarotSaveRequestSchema = z.object({
  // Server-minted reading id (returned by interpret-stream as x-reading-id).
  // When present, save upserts THIS row — the same one the charge-time
  // safety-net created — so the charge and the record converge on one row
  // instead of fragmenting into a separate deterministic-id row.
  readingId: z.string().max(128).optional(),
  question: z.string().min(1).max(1000).trim(),
  spreadId: z.string().min(1).max(100),
  spreadTitle: z.string().min(1).max(200),
  cards: z.array(tarotCardSaveSchema).min(1).max(20),
  // LLM 생성 본문 — 사용자 본인 리딩 내용이라 넉넉히. 직전 5000/2000/500
  // 제한이 장문 한국어 리딩에서 검증 실패(400) → "저장 안 됨" 의 원인.
  overallMessage: z.string().max(12000).optional(),
  cardInsights: z.array(tarotCardInsightSchema).optional(),
  guidance: z.string().max(12000).optional(),
  affirmation: z.string().max(2000).optional(),
  // 'counselor-destiny' / 'counselor-compat' 는 운명/궁합 상담사 안에서 띄운
  // 인라인 타로 — 히스토리 UI 에서 origin 배지를 띄우려고 origin 별로 분리해
  // 받는다. 'counselor' 는 구버전 호환 fallback.
  source: z.enum(['standalone', 'counselor', 'counselor-destiny', 'counselor-compat']).optional(),
  counselorSessionId: z.string().max(100).optional(),
  locale: localeSchema.optional(),
  questionContext: tarotQuestionContextSchema.optional(),
  clarifierCard: tarotClarifierCardSchema.optional(),
  followupTurns: z.array(tarotFollowupTurnSchema).max(20).optional(),
})

// PATCH /api/tarot/save/[id] — 저장된 리딩의 보충 카드(clarifierCard)만 부분
// 업데이트. followupTurns 는 의도적으로 제외 — 그 컬럼의 유일 writer 는 서버의
// 원자적 append(appendTarotFollowupTurns, /api/tarot/followup)다. PATCH 의
// replace 를 허용하면 동시 append 를 덮어써 멀티탭/기기에서 유료 turn 이
// 사라지는 lost-update 가 났다(클라 replace 는 이미 제거됨 — 서버 문도 봉쇄).
export const tarotSavePatchSchema = z.object({
  clarifierCard: tarotClarifierCardSchema,
})

export const tarotQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  offset: z.coerce.number().int().min(0).optional().default(0),
})

export const tarotDrawSchema = z.object({
  categoryId: z.string().min(1).max(200).trim(),
  spreadId: z.string().min(1).max(200).trim(),
  questionContext: tarotQuestionContextSchema.optional(),
})

export const tarotInterpretStreamSchema = z.object({
  categoryId: z.string().min(1).max(200).trim(),
  spreadId: z.string().max(200).trim().optional(),
  spreadTitle: z.string().max(200).trim().optional(),
  cards: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        nameKo: z.string().max(200).optional(),
        isReversed: z.boolean(),
        // LLM이 직접 명명 — 클라가 안 보냄.
        position: z.string().min(1).max(200).optional(),
        positionKo: z.string().max(200).optional(),
        positionMeaning: z.string().max(300).optional(),
        positionMeaningKo: z.string().max(300).optional(),
        keywords: z.array(z.string().max(100)).max(20).optional(),
        keywordsKo: z.array(z.string().max(100)).max(20).optional(),
      })
    )
    .min(1)
    .max(15),
  userQuestion: z.string().max(600).trim().optional(),
  language: z.enum(['ko', 'en']).optional(),
  questionContext: tarotQuestionContextSchema.optional(),
  // 서버가 draw 응답에서 발급한 단일-사용 nonce. 차감 면제(무료 재해석)
  // 판정을 클라이언트 헤더가 아닌 이 서버 발급 토큰에 묶는다. 없거나
  // 위조면 정상 차감(면제 없음).
  drawNonce: z.string().max(200).optional(),
  // 이 해석 요청의 고유 id(클라 생성). 연결이 끊겨도 서버가 끝까지 생성한
  // 완성 리딩을 이 키로 캐시에 저장해 두면, 사용자가 돌아왔을 때 result
  // 엔드포인트로 복원한다. 로그인 사용자만 캐시(게스트는 보관 안 함).
  turnId: z.string().max(80).optional(),
})
