// src/lib/constants/api-limits.ts
// Centralized API request/response limits

/**
 * Body size limits
 */
export const BODY_LIMITS = {
  /** Default body size limit (64KB) */
  DEFAULT: 64 * 1024,
  /** Large body size limit (96KB) - for context-heavy requests */
  LARGE: 96 * 1024,
  /** Small body size limit (32KB) - for simple requests */
  SMALL: 32 * 1024,
  /** Minimal body size limit (8KB) - for simple ID-only requests (e.g. tarot) */
  MINIMAL: 8 * 1024,
  /** Stream request body limit */
  STREAM: 64 * 1024,
} as const

/**
 * Rate limiting presets by API category
 * Based on computational cost and resource usage
 *
 * Tier 1 (Expensive): AI generation, complex calculations - 5-10 req/min
 * Tier 2 (Moderate): Data processing, chart calculations - 15-20 req/min
 * Tier 3 (Light): Simple lookups, reads - 30-60 req/min
 * Tier 4 (Utility): Health checks, static data - 60-100 req/min
 */
export const RATE_LIMIT_PRESETS = {
  /** Tier 2: 사주 차트 계산 (/api/saju). 이전엔 LLM 해석까지 했지만 현재는
   *  pillars / 대운 / 신살 등 pure 계산만 (LLM 제거됨). 궁합 1회 진입 시
   *  person 2명 × saju = 2 calls 소비, 관계 전환마다 또 2 calls — Tier 1
   *  (8/min) 으론 너무 빨리 천장 침. Tier 2 로 상향. */
  SAJU_CALCULATION: { limit: 30, windowSeconds: 60 },

  /** Tier 2: 타로 — /api/tarot. createTarotGuard 가 사용. */
  TAROT_READING: { limit: 10, windowSeconds: 60 },

  /** Tier 2: 점성 계산 — /api/astrology. createAstrologyGuard 가 사용. */
  ASTROLOGY_CALCULATION: { limit: 15, windowSeconds: 60 },

  /** Tier 3: 인증 사용자 데이터 read — createAuthenticatedGuard 기본 limit. */
  DATA_READ: { limit: 30, windowSeconds: 60 },

  /** Tier 4: 가벼운 유틸 — createPublicStreamGuard/createSimpleGuard 기본. */
  UTILITY: { limit: 60, windowSeconds: 60 },
} as const
