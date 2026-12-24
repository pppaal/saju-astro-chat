// src/lib/validation/patterns.ts
// Shared limits for API routes

export const LIMITS = {
  // Names
  NAME: 80,
  NAME_LONG: 120,

  // Locations
  CITY: 120,
  TIMEZONE: 80,
  PLACE: 64,

  // Content
  THEME: 40,
  PROMPT: 2000,
  // 상담사 채팅 메시지 1건 최대 길이. 미리 써둔 긴 프롬프트 붙여넣기 지원.
  // 운명·궁합 라우트는 withApiMiddleware 를 우회(req.json 직접)해서 64KB body
  // 가드를 안 타므로 이 값을 올려도 body 한도 충돌 없음.
  MESSAGE: 8000,
  NOTE: 240,
  QUESTION: 600,

  // Messages
  MAX_MESSAGES: 20,
  MAX_MESSAGES_SHORT: 10,

  // CV/Documents
  CV_TEXT: 6000,
  CV_TEXT_SHORT: 1200,

  // IDs
  ID: 64,
  REFERRAL_CODE: 32,
  PASSWORD: 128,

  // Tarot
  CARDS: 15,
  CARD_TEXT: 400,
  TITLE_TEXT: 200,
  GUIDANCE_TEXT: 1200,
  KEYWORD_LEN: 60,
  KEYWORDS: 8,
  POSITION: 80,

  // Dream
  DREAM_TEXT: 4000,
  LIST_ITEMS: 20,
  LIST_ITEM_LEN: 200,

  // Body size
  MAX_BODY: 64 * 1024,
  MAX_BODY_LARGE: 96 * 1024,

  // Coordinates
  LATITUDE: { min: -90, max: 90 },
  LONGITUDE: { min: -180, max: 180 },

  // Credits
  CREDIT_AMOUNT: 10,
} as const
