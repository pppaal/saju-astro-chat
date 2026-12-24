/**
 * Saju, Astrology & Destiny Map Schemas
 */

import { z } from 'zod'
import {
  dateSchema,
  calendarDateStringSchema,
  refineCalendarBirthDate,
  timeSchema,
  timezoneSchema,
  latitudeSchema,
  longitudeSchema,
  genderSchema,
  localeSchema,
  chatMessageSchema,
} from './common'
import { sajuChatContextSchema } from './domains/saju-domain'
import { astroChatContextSchema } from './domains/astro-domain'

// ============ Saju API Schema ============

export const sajuCalculationRequestSchema = z
  .object({
    // 형식·연도만 — 날짜가 실제로 있는지는 아래 superRefine 이 calendarType 별로 본다.
    birthDate: calendarDateStringSchema,
    // 빈 문자열 = 출생시각 미상(isBirthTimeUnknown 규약) — 라우트가 정오 앵커 + 삼주 분석.
    birthTime: z.union([timeSchema, z.literal('')]),
    // 명시적 "시간 모름" 플래그 — true 면 시각이 남아 있어도 미상(삼주, CONVENTIONS §5).
    birthTimeUnknown: z.boolean().nullable().optional(),
    gender: genderSchema,
    calendarType: z.enum(['solar', 'lunar']),
    timezone: timezoneSchema,
    userTimezone: timezoneSchema.optional(),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    // 음력 윤달 여부. calendarType==='lunar' 일 때만 의미 있음.
    // 윤4월 vs 평4월처럼 같은 Y/M/D에서 분기되는 케이스를 정확히 분리하기 위함.
    lunarLeap: z.boolean().optional(),
  })
  // 날짜 실재 검사 — 양력은 그레고리력, 음력은 엔진과 같은 변환기(lunarDate.ts). 없는 음력
  // 날짜(작은달 30일·그해에 없는 윤달·음력 2050-11-18 이후)는 엔진의 500 대신 여기서
  // VALIDATION_ERROR 로 막는다(재감사 SP-3). calendarType 을 받는 모든 스키마가 같은 검사.
  .superRefine(refineCalendarBirthDate)

// ============ Astrology Schemas ============

export const astrologyOptionsSchema = z.object({
  houseSystem: z.enum(['Placidus', 'WholeSign', 'Koch', 'Equal', 'Campanus']).optional(),
  includeAsteroids: z.boolean().optional(),
  includeFixedStars: z.boolean().optional(),
  includeChiron: z.boolean().optional(),
  includeLilith: z.boolean().optional(),
  aspectOrb: z.number().min(0).max(15).optional(),
})

export const astrologyRequestSchema = z.object({
  date: dateSchema,
  time: timeSchema,
  // 문자열로 와도 parseFloat 후 *반드시* 경계 스키마로 재검증(.pipe) — 직전엔
  // 문자열 분기가 .min/.max·NaN 검사 없이 통과해 "99999"/"abc"(NaN) 좌표가
  // Swiss Ephemeris 까지 흘러갔다.
  latitude: z.union([
    latitudeSchema,
    z
      .string()
      .transform((val) => parseFloat(val))
      .pipe(latitudeSchema),
  ]),
  longitude: z.union([
    longitudeSchema,
    z
      .string()
      .transform((val) => parseFloat(val))
      .pipe(longitudeSchema),
  ]),
  timeZone: timezoneSchema,
  locale: localeSchema.optional(),
  options: astrologyOptionsSchema.optional(),
})

// ============ Destiny Map Schemas ============

// Destiny Matrix 영역 schemas — 코드 + Prisma 모델 통째 폐기로 같이 제거
// (2026-06-06). 옛 "AI 프리미엄 리포트" timing/themed score/grade 가짜 등급
// 시스템. 차트 페이지는 raw + 분석 데이터 + 12 교차 카드만 노출, 테마별
// 해석은 운명상담사 LLM 으로.

// ============ Compatibility Schemas ============

export const counselorPersonSchema = z.object({
  name: z.string().max(120).optional(),
  date: dateSchema.optional(),
  time: timeSchema.optional(),
  birthDate: dateSchema.optional(),
  birthTime: timeSchema.optional(),
  gender: genderSchema.optional(),
  city: z.string().max(120).optional(),
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
  timeZone: timezoneSchema.optional(),
  relation: z.string().max(50).optional(),
  timeUnknown: z.boolean().optional(),
})

// 상담사 데이터 소스 토글 — 사주만/점성만/둘 다(체크박스). 누락 시 라우트가
// resolveCounselorSources 로 둘 다로 폴백하므로 optional. 운명·궁합 상담사가
// 같은 스키마를 공유한다(궁합은 사주/점성 *시너스트리* 블록을 같은 토글로 게이팅).
const counselorSourcesSchema = z
  .object({
    saju: z.boolean().optional(),
    astro: z.boolean().optional(),
  })
  .optional()

/**
 * 히스토리의 빈 턴은 검증 전에 버린다 — 업스트림 에러로 첫 토큰 전에 끝난 턴은 클라에 빈
 * assistant 말풍선을 남겼고, 그게 다음 요청 히스토리에 실려 와 chatMessageSchema 의
 * content min(1) 에 걸려 이후 모든 질문이 400 이 됐다(라이브 핫픽스 H2). 마지막 메시지(현재
 * 질문)는 건드리지 않는다 — 비어 있으면 그대로 검증이 잡는다.
 */
function dropEmptyHistoryTurns(messages: unknown): unknown {
  if (!Array.isArray(messages)) return messages
  const last = messages.length - 1
  return messages.filter((m, i) => {
    if (i === last || !m || typeof m !== 'object') return true
    const content = (m as { content?: unknown }).content
    return !(content == null || (typeof content === 'string' && content.trim() === ''))
  })
}

export const compatibilityCounselorRequestSchema = z.object({
  persons: z.array(counselorPersonSchema).min(2).max(4),
  person1Saju: sajuChatContextSchema.nullable().optional(),
  person2Saju: sajuChatContextSchema.nullable().optional(),
  person1Astro: astroChatContextSchema.nullable().optional(),
  person2Astro: astroChatContextSchema.nullable().optional(),
  fullContext: z.record(z.string(), z.unknown()).optional(),
  useRag: z.boolean().optional(),
  lang: z.enum(['ko', 'en']).optional(),
  // 이번 답변에 넣을 시너스트리 도메인(체크박스). 누락 시 서버가 둘 다로 폴백.
  sources: counselorSourcesSchema,
  messages: z.preprocess(dropEmptyHistoryTurns, z.array(chatMessageSchema).max(50)).optional(),
  // Parsed text of a user-attached file (notes/chat log). Injected into the
  // current turn so the LLM can reference it. Client trims to ~6000 chars.
  cvText: z.string().max(8000).optional(),
  // 끊김 복구용 턴 식별자 — 클라이언트가 idempotencyKey 와 동일 값을 보냄.
  // 서버는 keepGeneratingOnDisconnect 로 끝까지 생성한 답을 이 키로 캐시해
  // 두고, 사용자가 돌아오면 /result?turnId=… 로 복원한다.
  turnId: z.string().max(80).optional(),
  // 보는 사람 기기 시간대 — 상담사 '오늘'(세운·대운·만 나이의 날짜)의 기준. 운명상담사와
  // 같은 규칙(resolveViewerTimezone): 없으면 첫 사람(A)의 출생 tz. 기기가 Node 가 모르는 존
  // (Chromium 'Etc/Unknown' 등)을 보고해도 턴 전체를 400 으로 막지 않고 없음으로 본다.
  userTimezone: timezoneSchema.optional().catch(undefined),
})

// ============ Realtime (운명) Counselor Schemas ============

// 핵심 매출 라우트(/api/counselor/realtime POST)라 "코어만 엄격 + passthrough"
// 전략을 쓴다: 클라이언트가 saju/astro/predictionContext/userContext 등 부가
// 컨텍스트 필드를 계속 실어 보내므로(useChatApi.ts), unknown 필드를 거부하면
// 배포 시점이 어긋난 구버전 클라이언트가 통째로 깨진다. 잠그는 건
// messages 배열 + birthDate 두 코어와 turnId/cvText 의 타입/길이뿐.
const realtimeCounselorTurnSchema = z
  .object({
    // 라우트가 user/assistant 외 role('system' 위조 포함)을 직접 필터하므로
    // enum 으로 막지 않는다 — 클라가 보낸 비표준 턴이 422 가 되면 안 됨.
    role: z.string().max(50).optional(),
    // 일부 복원/저장 경로에서 content 가 비거나 null 일 수 있어 라우트의
    // `m.content ?? ''` 처리와 동일하게 관대히 받는다. 길이는 abuse 방지 캡만
    // 둔다 — prior 턴은 sanitizePriorTurns 가 8,000자로 자르고, 현재(마지막)
    // user 메시지는 예전엔 어떤 캡도 없이 프롬프트로 들어가 1크레딧에 수 MB
    // 입력 토큰을 태울 수 있었다. cvText(12,000자)보다 여유 있게 20,000자.
    content: z.string().max(20_000).nullish(),
  })
  .passthrough()

// 출생/지오 필드는 사주·점성 엔진에 그대로 흘러가므로 *경계*를 잠근다 — 직전엔
// passthrough 로 latitude:9999 / longitude:"x" / timezone:"garbage" 가 무검증으로
// ensureCounselorContext 까지 갔다(이 라우트는 1 크레딧 과금 경로). 알 수 없는
// 컨텍스트 필드는 계속 passthrough.
// gender 는 라우트가 normalizeGender 로 관대히 처리(불명 → male 폴백)하므로 여기서
// 잠그지 않고 passthrough — 잘못된 gender 는 엔진에 garbage 가 아니라 기본값으로
// 간다. 실제 garbage-into-engine 위험인 좌표/tz/시각만 경계를 강제한다.
const counselorBirthGeoFields = {
  birthTime: timeSchema.optional(),
  // 출생 tz — 잘못된 이름이면 요청을 거절하지 않고 무시한다(서버 resolver 가 좌표 → 기준 존으로
  // 넘어간다). 클라가 프로필 tz 를 그대로 싣기 시작해(H3) 옛 프로필의 이상한 값이 턴을 막으면 안 된다.
  timezone: timezoneSchema.optional().catch(undefined),
  // 기기 tz — 브라우저가 모르는 tz 를 'Etc/Unknown' 등으로 보고하면 매 턴이 422 였다(H7).
  // 궁합 스키마처럼 버리고 서버가 출생 tz → 기준 존으로 '오늘'을 정한다(resolveUserTz).
  userTimezone: timezoneSchema.optional().catch(undefined),
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
}

export const counselorRealtimeRequestSchema = z
  .object({
    // 배열 개수 상한 — 예전엔 .max() 가 없어 수만 개 턴을 담은 단일 요청이
    // req.json() 에서 통째로 버퍼링되고 전 턴이 프롬프트로 재생돼 메모리·토큰
    // abuse 가 가능했다. 매우 긴 상담 세션도 커버하도록 넉넉히 400.
    messages: z.array(realtimeCounselorTurnSchema).min(1).max(400),
    // YYYY-MM-DD 강제 — 엔진이 birthDate.split('-').map(Number) 로 파싱하므로
    // 애초에 이 포맷을 기대한다. 예전엔 min(1).max(64) 로 느슨해 'hello'/'2026-13-99'
    // 같은 값이 통과→calculateSajuData 에서 throw→차트 없는 컨텍스트가 캐시되고
    // 턴은 그대로 과금됐다(다른 모든 스키마와 동일하게 dateSchema 로 통일).
    birthDate: dateSchema,
    // 상담 대상 이름('다른 사람으로 보기' 시 그 사람 이름). 라우트가
    // sanitizeDisplayName 으로 50자 cap + 정규화하므로 여기선 폭주만 차단.
    name: z.string().max(200).optional(),
    // 라우트는 80자로 자르지만 입력은 여유 있게 — 길이만 abuse 방지 캡.
    turnId: z.string().max(200).optional(),
    // 첨부 파일 텍스트 — 라우트가 12,000자로 자르므로 여기선 폭주만 차단.
    cvText: z.string().max(200_000).optional(),
    sources: counselorSourcesSchema,
    ...counselorBirthGeoFields,
  })
  .passthrough()

// 워밍 라우트(/api/counselor/warm) — realtime 과 동일한 CounselorBirthInput
// 을 받지만 LLM 호출·과금이 없어 잠그는 코어는 birthDate + 지오 경계.
export const counselorWarmRequestSchema = z
  .object({
    // realtime 과 동일하게 YYYY-MM-DD 강제(위 주석 참조).
    birthDate: dateSchema,
    sources: counselorSourcesSchema,
    ...counselorBirthGeoFields,
  })
  .passthrough()

// ============ Utility Schemas ============

export const citiesSearchQuerySchema = z.object({
  q: z.string().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
})
