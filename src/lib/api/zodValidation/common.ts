/**
 * Common Zod Schemas - shared primitives and helpers
 */

import { z } from 'zod'
import { isExistingLunarDate } from '@/lib/saju/lunarDate'

// ============ Timezone Validation Cache ============

const validTimezoneCache = new Set<string>()
const invalidTimezoneCache = new Set<string>()
/**
 * 캐시 상한 — 익명 페이지(/calendar · /destiny ?tz=)도 이 검사를 거치므로 임의 문자열(무효 존,
 * 대소문자만 바꾼 유효 존)로 Set 이 끝없이 자라지 않게 한다. 넘치면 비운다(재검사 비용만 든다).
 */
const TIMEZONE_CACHE_MAX = 1000

function remember(cache: Set<string>, tz: string): void {
  if (cache.size >= TIMEZONE_CACHE_MAX) cache.clear()
  cache.add(tz)
}

function isValidTimezone(tz: string): boolean {
  if (validTimezoneCache.has(tz)) return true
  if (invalidTimezoneCache.has(tz)) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    remember(validTimezoneCache, tz)
    return true
  } catch {
    remember(invalidTimezoneCache, tz)
    return false
  }
}

// ============ Primitive Schemas ============

const DATE_FORMAT_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const DATE_FORMAT_MESSAGE = 'Date must be in YYYY-MM-DD format'
const DATE_RANGE_MESSAGE = 'Date must be between 1900 and the current year'

/** 'YYYY-MM-DD' 가 실제 그레고리력(양력) 날짜인가 — 2월 30일·4월 31일 등은 false. */
export function isValidGregorianDate(date: string): boolean {
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(year, month - 1, day)
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  )
}

// Reject obviously nonsensical birth dates (year 1800 or 2099). The astro
// and saju engines accept them silently and produce meaningless output,
// which then anchors the entire counselor session.
// 하한 1900 = 사주 엔진 절입표 지원 시작(KASI_START_YEAR, src/lib/saju/constants.ts).
// 둘이 어긋나면 검증을 통과한 출생이 엔진에서 throw → 500 이 된다(엔진 감사 SAJU-5:
// 1900–1939 가 그랬다 — E14 에서 절입표를 1900 까지 생성해 맞춤). 가드:
// tests/sajuIntegrity.test.ts (KASI_START_YEAR === 1900), tests/app/api/sajuRoute.engine.route.test.ts.
function isBirthYearInRange(date: string): boolean {
  const year = Number(date.slice(0, 4))
  const currentYear = new Date().getUTCFullYear()
  return year >= 1900 && year <= currentYear
}

export const dateSchema = z
  .string()
  .regex(DATE_FORMAT_RE, { message: DATE_FORMAT_MESSAGE })
  .refine(isValidGregorianDate, { message: 'Invalid date' })
  .refine(isBirthYearInRange, { message: DATE_RANGE_MESSAGE })

/**
 * 달력 종류와 무관한 출생일 문자열 — 형식(YYYY-MM-DD)과 연도(1900..올해)만 본다.
 * 그 날짜가 실제로 있는지는 calendarType 을 아는 스키마가 판정한다: 양력은
 * isValidGregorianDate, 음력은 isExistingLunarDate(@/lib/saju/lunarDate — 엔진과 같은
 * 변환기). 음력엔 양력 검사를 쓰면 안 된다 — 음력 1990-02-30 은 있는 날짜다(재감사 SP-3).
 */
export const calendarDateStringSchema = z
  .string()
  .regex(DATE_FORMAT_RE, { message: DATE_FORMAT_MESSAGE })
  .refine(isBirthYearInRange, { message: DATE_RANGE_MESSAGE })

/**
 * calendarType 을 받는 모든 출생 스키마의 날짜 실재 검사(단일 출처 — G1 의
 * sajuCalculationRequestSchema 규칙을 모든 스키마로 넓힘, G12). birthDate 필드는
 * calendarDateStringSchema(형식·연도)로 두고, 객체에 `.superRefine(refineCalendarBirthDate)`
 * 를 건다. 양력(또는 calendarType 생략) → 그레고리력 검사 'Invalid date'. 음력 → 엔진과
 * 같은 변환기(isExistingLunarDate) — 작은달 30일·그해에 없는 윤달·지원 범위 밖은
 * 'This lunar date does not exist'. 음력에 양력 검사를 쓰면 있는 날짜(음력 2월 30일)를
 * 막고, 검사를 빼면 없는 날짜가 엔진까지 가 500 이 된다(재감사 SP-3).
 */
export function refineCalendarBirthDate(
  v: { birthDate?: string; calendarType?: 'solar' | 'lunar'; lunarLeap?: boolean | null },
  ctx: z.RefinementCtx
): void {
  // 형식이 틀린 날짜는 birthDate 필드 검사가 이미 이슈를 냈다 — 중복 메시지를 내지 않는다.
  if (typeof v.birthDate !== 'string') return
  if (!calendarDateStringSchema.safeParse(v.birthDate).success) return
  if (v.calendarType === 'lunar') {
    if (!isExistingLunarDate(v.birthDate, v.lunarLeap === true)) {
      ctx.addIssue({
        code: 'custom',
        path: ['birthDate'],
        message:
          v.lunarLeap === true
            ? 'This lunar date does not exist (check the day and the leap month)'
            : 'This lunar date does not exist',
      })
    }
  } else if (!isValidGregorianDate(v.birthDate)) {
    ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'Invalid date' })
  }
}

export const timeSchema = z.string().regex(/^([01]?\d|2[0-3]):([0-5]\d)(\s?(AM|PM))?$/i, {
  message: 'Time must be in HH:MM or HH:MM AM/PM format',
})

export const timezoneSchema = z
  .string()
  .min(1, 'Timezone is required')
  .max(64, 'Timezone is too long')
  .refine(isValidTimezone, { message: 'Invalid timezone' })

export const latitudeSchema = z
  .number()
  .min(-90, 'Latitude must be >= -90')
  .max(90, 'Latitude must be <= 90')

export const longitudeSchema = z
  .number()
  .min(-180, 'Longitude must be >= -180')
  .max(180, 'Longitude must be <= 180')

// Supported genders - 'prefer_not' for users who prefer not to disclose
export const genderValues = ['male', 'female', 'other', 'prefer_not'] as const
export type Gender = (typeof genderValues)[number]

const normalizeGender = (value: unknown) => {
  if (typeof value !== 'string') return value
  const normalized = value.trim().toLowerCase()
  if (normalized === 'm' || normalized === 'male') return 'male'
  if (normalized === 'f' || normalized === 'female') return 'female'
  if (normalized === 'prefer not' || normalized === 'prefer-not' || normalized === 'prefer_not') {
    return 'prefer_not'
  }
  if (normalized === 'other') return 'other'
  return normalized
}

export const genderSchema = z.preprocess(normalizeGender, z.enum(genderValues))

// Supported locales — 앱은 en/ko 만 서빙(SUPPORTED_LOCALES). 그 외 locale 은 폐기.
export const localeValues = ['ko', 'en'] as const
export type Locale = (typeof localeValues)[number]

export const localeSchema = z.enum(localeValues)

export const calendarTypeSchema = z.enum(['solar', 'lunar'])

// ============ Birth Information Schema ============

export const birthInfoSchema = z
  .object({
    // 형식·연도만 — 날짜 실재는 calendarType 별로 refineCalendarBirthDate 가 본다.
    birthDate: calendarDateStringSchema,
    birthTime: timeSchema,
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    timezone: timezoneSchema,
    gender: genderSchema.optional(),
    calendarType: calendarTypeSchema.optional(),
    // 음력 윤달 여부 — calendarType==='lunar' 일 때만 의미 있음.
    lunarLeap: z.boolean().optional(),
    userTimezone: timezoneSchema.optional(),
  })
  .superRefine(refineCalendarBirthDate)

export type BirthInfoValidated = z.infer<typeof birthInfoSchema>

// ============ Chat Message Schema ============

export const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().min(1).max(10000),
  // Stored messages persist timestamp as an ISO string (see counselor
  // chat-history route), while live client messages omit it. Accept both
  // so resuming a saved chat doesn't fail validation.
  timestamp: z.union([z.number(), z.string()]).optional(),
})

export const chatMessageRequestSchema = z.object({
  message: z
    .string()
    .min(1)
    .max(5000)
    .transform((str) => str.trim()),
  conversationId: z.string().uuid().optional(),
  context: z.object({}).passthrough().optional(),
  locale: localeSchema.optional(),
})

export type ChatMessageRequestValidated = z.infer<typeof chatMessageRequestSchema>

// ============ Pagination Schemas ============

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  offset: z.coerce.number().int().min(0).optional().default(0),
  sortBy: z.string().max(50).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
})

export type PaginationQueryValidated = z.infer<typeof paginationQuerySchema>

// ============ Common Param Schemas ============

export const idParamSchema = z.object({
  id: z.string().min(1).max(100),
})

const readingIdParamSchema = z.object({
  readingId: z.string().min(1).max(100),
})

// 끊긴 스트림 복원(result 폴링) 라우트들의 turnId 쿼리 — 클라가 UUID 를
// 보내는 게 정상이라 1~200자면 충분. 그 이상은 캐시 키 abuse 로 보고 거부.
export const turnIdSchema = z.string().min(1, 'turnId is required').max(200, 'turnId is too long')

// ============ Validation Helper Functions ============

export async function validateRequestBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T
): Promise<
  | { success: true; data: z.infer<T> }
  | { success: false; errors: Array<{ path: string; message: string }> }
> {
  try {
    const body = await request.json()
    const result = schema.safeParse(body)

    if (!result.success) {
      const errors = result.error.issues.map((err) => ({
        path: err.path.join('.'),
        message: err.message,
      }))

      return { success: false, errors }
    }

    return { success: true, data: result.data }
  } catch (error) {
    return {
      success: false,
      errors: [
        {
          path: 'body',
          message: error instanceof Error ? error.message : 'Invalid JSON body',
        },
      ],
    }
  }
}

function validateQueryParams<T extends z.ZodTypeAny>(
  request: Request,
  schema: T
):
  | { success: true; data: z.infer<T> }
  | { success: false; errors: Array<{ path: string; message: string }> } {
  try {
    const url = new URL(request.url)
    const params = Object.fromEntries(url.searchParams.entries())

    const converted = Object.entries(params).reduce(
      (acc, [key, value]) => {
        const numValue = Number(value)
        acc[key] = !isNaN(numValue) && value !== '' ? numValue : value
        return acc
      },
      {} as Record<string, unknown>
    )

    const result = schema.safeParse(converted)

    if (!result.success) {
      const errors = result.error.issues.map((err) => ({
        path: err.path.join('.'),
        message: err.message,
      }))

      return { success: false, errors }
    }

    return { success: true, data: result.data }
  } catch (error) {
    return {
      success: false,
      errors: [
        {
          path: 'query',
          message: error instanceof Error ? error.message : 'Invalid query parameters',
        },
      ],
    }
  }
}

export function sanitizeInput(input: string, maxLength = 10000): string {
  return input
    .trim()
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+=/gi, '')
    .slice(0, maxLength)
}

// ============ Zod Error to API Error Mapping ============

import { createErrorResponse, ErrorCodes, type ErrorCode } from '../errorHandler'

/**
 * Zod 검증 에러 상세 정보
 */
export interface ValidationErrorDetail {
  path: string
  message: string
  code?: string
}

// Zod v4 compatible issue type
type ZodIssue = z.core.$ZodIssue

/**
 * Zod 에러를 표준화된 검증 에러 상세로 변환
 */
export function formatZodErrors(zodError: z.ZodError): ValidationErrorDetail[] {
  return zodError.issues.map((issue: ZodIssue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
    code: issue.code,
  }))
}

/**
 * Zod 에러를 ErrorCode로 매핑
 * 첫 번째 이슈 기반으로 적절한 ErrorCode 반환
 */
function mapZodErrorToCode(zodError: z.ZodError): ErrorCode {
  const firstIssue = zodError.issues[0]
  if (!firstIssue) return ErrorCodes.VALIDATION_ERROR

  const path = firstIssue.path.map(String).join('.').toLowerCase()
  const msg = firstIssue.message.toLowerCase()
  const issueCode = firstIssue.code

  // 특정 필드에 따른 에러 코드 매핑
  if (path.includes('date') || msg.includes('date')) {
    return ErrorCodes.INVALID_DATE
  }
  if (path.includes('time') || msg.includes('time')) {
    return ErrorCodes.INVALID_TIME
  }
  if (path.includes('lat') || path.includes('lon') || path.includes('coord')) {
    return ErrorCodes.INVALID_COORDINATES
  }
  // Check for missing/undefined fields
  if (issueCode === 'invalid_type') {
    // Zod v4 uses 'input' property for the actual received value
    const issue = firstIssue as { input?: unknown }
    if (issue.input === undefined) {
      return ErrorCodes.MISSING_FIELD
    }
  }
  if (msg.includes('format') || issueCode === 'invalid_format') {
    return ErrorCodes.INVALID_FORMAT
  }

  return ErrorCodes.VALIDATION_ERROR
}

/**
 * Zod 검증 결과를 표준 API 에러 응답으로 변환
 * 일관된 에러 형식을 보장
 */
export function createValidationErrorResponse(
  zodError: z.ZodError,
  options: {
    locale?: string
    route?: string
  } = {}
) {
  const code = mapZodErrorToCode(zodError)
  const details = formatZodErrors(zodError)

  return createErrorResponse({
    code,
    details,
    locale: options.locale || 'en',
    route: options.route,
  })
}

/**
 * Zod safeParse 결과를 처리하는 헬퍼
 * 성공 시 데이터 반환, 실패 시 표준화된 에러 응답 반환
 */
function handleZodValidation<T>(
  result: { success: true; data: T } | { success: false; error: z.ZodError },
  options: {
    locale?: string
    route?: string
  } = {}
):
  | { success: true; data: T }
  | { success: false; response: ReturnType<typeof createErrorResponse> } {
  if (result.success) {
    return { success: true, data: result.data }
  }

  return {
    success: false,
    response: createValidationErrorResponse(result.error, options),
  }
}
