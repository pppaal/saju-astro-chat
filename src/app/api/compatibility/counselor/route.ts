import { NextRequest, NextResponse } from 'next/server'
import { enabledLocale, chatReplyLang } from '@/i18n/localeSwitch'
import { initializeApiContext, createAuthenticatedGuard } from '@/lib/api/middleware'
import { createFallbackSSEStream } from '@/lib/streaming'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { answerCheckGate } from '@/lib/counselor/answerGate'
import { answerLog } from '@/lib/counselor/answerLog'
import { earlierWords } from '@/lib/counselor/talkMemory'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { guardText, containsForbidden, safetyMessage } from '@/lib/textGuards'
import { isSelfHarm, crisisMessage } from '@/lib/safety/crisis'
import { logger } from '@/lib/logger'
import { HTTP_STATUS } from '@/lib/constants/http'
import { compatibilityCounselorRequestSchema } from '@/lib/api/zodValidation'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { replyLanguageTurnLine } from '@/lib/prompts/replyLanguage'
import { sanitizeForXmlTagBoundary, sanitizePriorTurns } from '@/lib/llm/promptSafety'
import { redactPersonalData, redactPersonalDataInTurns } from '@/lib/llm/redactPersonalData'
import { consumeCredits } from '@/lib/credits/creditService'
import { makeChargedRefunder } from '@/lib/api/chargedRefund'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { ensureCounselorSessionRecord } from '@/lib/counselor/ensureSessionRecord'
import { rememberAnswers } from '@/lib/counselor/priorAnswer'
import { counselorStreamLimits, SOFT_STOP_MS } from '@/lib/counselor/streamLimits'
import { createIdempotencyStore, idemContentTag } from '@/lib/api/idempotency'
import {
  isCutOff,
  keepAnswer,
  makeReplayCacheKeys,
  streamCachedAnswer,
} from '@/lib/api/counselorReplayCache'
import { cacheGet } from '@/lib/cache/redis-cache'

// 끊긴 턴 복원용 캐시 키 — userId 를 포함해 ownership 검증 (다른 사용자가
// turnId 알아도 조회 불가). replay 키는 scopedIdemKey(=차감 멱등키) 로 완성
// 답안을 캐시 — replay 시 Claude 재호출 없이 저장본 재생. 키 포맷·
// streamCachedAnswer·TTL 은 counselor/realtime 과 공유(counselorReplayCache).
const { turnResultKey: compatTurnResultKey, replayResultKey: compatReplayResultKey } =
  makeReplayCacheKeys('compat')
export { compatTurnResultKey }

// 30분 — 크레딧 충전하러 갔다 오는 왕복도 복구되게 (10→30분).
export const COMPAT_TURN_RESULT_TTL_SEC = 1800

// 새로고침/뒤로가기/다른 탭 등으로 같은 user turn 이 재진입할 때 크레딧
// 중복 차감 방지. 클라이언트가 매 메시지에 UUID 를 x-idempotency-key 헤더로
// 보냄. 같은 키 재진입 시 차감만 스킵.
const idemStore = createIdempotencyStore('compatibility-counselor')
/** Current question cap (chars) — prior turns use sanitizePriorTurns' own cap (H5). */
const MAX_QUESTION_CHARS = 2000

import {
  buildDataNote,
  buildNextDaysLine,
  buildScopeLine,
  resolveCounselorSources,
  switchedSources,
} from '@/lib/destiny/counselorRequest'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { timeTexts } from '@/lib/destiny/lifeYearQuery'
import { buildPriorDatesLine } from '@/lib/destiny/priorDates'
import { asksAboutPlanets } from '@/lib/destiny/turnNeeds'
import { resolveViewerTimezone } from '@/lib/datetime/resolveTimezone'
import { buildRelationToneBlock, mayBeACouple } from '@/lib/compatibility/counselor/relationConfig'
import { anyUnder18 } from '@/lib/compatibility/minors'
import { coupleCallerLine } from '@/lib/compatibility/coupleCaller'
import {
  buildCompatCounselorContext,
  buildCompatCoupleMonthDays,
  buildCompatCoupleYearDetail,
  buildCompatCoupleYearGlance,
  type CompatContextPerson,
  type CoupleTurnInput,
} from '@/lib/compatibility/compatCounselorContext'
import {
  buildCoupleSheetExtras,
  buildCoupleSheetNotes,
  coupleAnswerFacts,
  coupleKnown,
  coupleMissingNote,
  ensureCoupleSheet,
} from '@/lib/compatibility/coupleSheetStore'
import type { MissingTable } from '@/lib/destiny/counselorSheet'
import { answeredQuestions, failedAt } from '@/lib/destiny/mustTell'
import { ASKED_ROWS, readableFor } from '@/lib/destiny/rawTables/check'
import { without } from '@/lib/destiny/rawTables/whole'
import { counselorForm, isLong, usesSheet } from '@/lib/config/counselorForm'
import { getUserDisplayName } from '@/lib/user/displayName'
import {
  BIRTH_TIMEZONE_REQUIRED_MESSAGE,
  resolveBirthTimezoneStrict,
} from '@/lib/datetime/resolveTimezone'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 긴 답 하나가 4분을 넘을 수 있다 — 운명 상담사 라우트와 같은 까닭, 같은 값.
export const maxDuration = 300

import { clampMessages, buildPersonSeed } from './routeSupport'

export async function POST(req: NextRequest) {
  const startedAt = Date.now()
  // Hoisted to function scope so the outer catch can refund a credit that was
  // charged before a failure (e.g. a throw during chart building, which the
  // stream's own onFailure/claudeErr refunds never reach). refundKey is the
  // shared per-turn idempotency key so inner + outer refunds never double-pay.
  let chargedUserId: string | null = null
  let refundKey: string | null = null
  // 함수 스코프로 hoist — replay 판정 블록과 onComplete(replay 캐시 저장) 양쪽에서
  // 같은 키를 써야 하므로. 실제 값은 아래 credit 블록에서 산출.
  let scopedIdemKey: string | null = null
  // 공유 refunder — try 안에서 charge 직후 할당. outer catch(try 밖)도 같은
  // 클로저를 호출해 pre-stream throw 를 환불한다(refundKey dedupe 로 이중환불 없음).
  // 아직 차감 전이면 undefined → catch 에서 optional-call 이 no-op.
  let refundChargedCredit: ((reason: string, errorMessage?: string) => Promise<void>) | undefined
  // 요청 경계에서 '지금'을 한 번만 읽어 아래로 내린다 — 현재 대운(만 나이)·세운·[만 나이]가
  // 계산 깊은 곳에서 서버 시계를 읽지 않게(CLAUDE.md 결정론, G13). 테스트는 시스템 시각을 고정.
  const now = new Date()
  try {
    // Apply middleware: authenticated guard — 로그인 필수. 비로그인은 401.
    // requireCredits 는 false — 새로고침 idempotent replay 일 때 차감을
    // 스킵해야 하는데 middleware 가 먼저 차감하면 늦음. 핸들러 안에서
    // idempotency 체크 후 consumeCredits 명시 호출.
    const authedGuardOptions = createAuthenticatedGuard({
      route: 'compatibility-counselor',
      limit: 30,
      windowSeconds: 60,
      requireCredits: false,
      // Claude route — deny on Redis outage rather than fail open (cost guard).
      failClosed: true,
    })

    const { context, error } = await initializeApiContext(req, authedGuardOptions)
    if (error) {
      return error
    }

    const rawBody = await req.json()
    const validationResult = compatibilityCounselorRequestSchema.safeParse(rawBody)
    if (!validationResult.success) {
      logger.warn('[compatibility/counselor] validation failed', {
        errors: validationResult.error.issues,
      })
      return NextResponse.json(
        {
          error: 'validation_failed',
          details: validationResult.error.issues.map((e) => ({
            path: e.path.join('.'),
            message: e.message,
          })),
        },
        { status: HTTP_STATUS.BAD_REQUEST }
      )
    }

    const {
      persons,
      lang: bodyLang,
      messages = [],
      cvText,
      turnId: rawTurnId,
      userTimezone,
    } = validationResult.data

    // 출생 타임존도 출생 도시(좌표)도 없는 사람 — 서울 기둥을 지어내지 않고 422(차감 전).
    // 화면은 저장 tz → 도시 tz → 보는 사람 기기 tz 로 채워 보내므로(resolveBirthTimezoneOnDevice)
    // 이 분기는 tz·좌표를 모두 뺀 직접 API 호출에서만 탄다. 사주·점성 시너스트리는 앞 두 사람만 계산.
    const tzMissing = persons.slice(0, 2).flatMap((p, i) =>
      resolveBirthTimezoneStrict({
        timezone: p.timeZone,
        latitude: p.latitude,
        longitude: p.longitude,
      })
        ? []
        : [{ path: `persons.${i}.timeZone`, message: BIRTH_TIMEZONE_REQUIRED_MESSAGE }]
    )
    if (tzMissing.length > 0) {
      return NextResponse.json(
        { error: 'validation_failed', details: tzMissing },
        { status: HTTP_STATUS.UNPROCESSABLE_ENTITY ?? 422 }
      )
    }
    // person*Saju / person*Astro / fullContext 는 옛 client 가 보내던
    // legacy 필드 (Phase E 에 제거). 입력 validation 에서는 optional 로
    // 유지해 옛 client request 가 400 으로 막히지 않게 하되, 라우트에서는
    // 무시한다.

    // 끊김 복구용 턴 식별자. 로그인 사용자만 캐시 → 게스트는 turnId 가 있어도
    // 복원 대상에서 제외(아래 onComplete 가 recoverUserId 가드).
    const turnId = typeof rawTurnId === 'string' ? rawTurnId.slice(0, 80) : ''
    const recoverUserId = context.userId // string | null — 로그인 사용자만 복구 캐시

    // 차감-기록 불일치 방지(destiny realtime 과 동일 취지). 궁합 상담은 차감은
    // 서버에서 확실히 일어나지만 세션 기록은 클라의 fire-and-forget chat-history
    // 저장에만 의존했다 — 그 POST 가 실패하면 "차감됐는데 활동 0". 해결: 세션
    // id 를 서버가 정해(클라가 직전 턴 응답 헤더로 받은 값을 echo; 첫 턴엔 비어
    // 새로 생성) onComplete 에서 그 id 로 세션 행을 보장 생성하고, 같은 id 를
    // 응답 헤더로 돌려줘 클라 저장이 동일 행에 내용을 append 하게 한다(행 분리·
    // 중복 차단). 로그인 사용자만 — 게스트는 기존대로 영속화 안 함.
    const incomingSessionId = (req.headers.get('x-session-id') ?? '').trim()
    const persistSessionId = recoverUserId
      ? incomingSessionId && incomingSessionId.length <= 128
        ? incomingSessionId
        : `compat_${now.getTime()}_${Math.random().toString(36).slice(2, 9)}`
      : ''

    // 이번 답변에 넣을 시너스트리 도메인 — 사용자가 체크박스로 사주만/점성만/둘
    // 다를 고른다(운명상담사와 동일 토글). 선택 안 된 시스템은 facts 계산·블록
    // 빌드에서 통째로 빠지고(토큰·연산 절약), 시스템 프롬프트도 "그 시스템은
    // 언급·창작 금지"로 바뀐다. 누락/구버전 클라 → 둘 다로 폴백.
    const sources = resolveCounselorSources(validationResult.data)

    const trimmedHistory = clampMessages(messages)

    // Safety check
    const lastUser = [...trimmedHistory].reverse().find((m) => m.role === 'user')
    // Answer language follows the app i18n setting: the client sends it as
    // body.lang and the I18nProvider mirrors it into the `locale` cookie
    // (auto-sent), so the toggle is honored. Accept-Language is last resort.
    // 결과는 로케일 스위치를 거친다 — 영어 전용(KO_ENABLED=false) 중엔 body.lang 'ko' 도 'en'.
    const cookieLocale = req.cookies.get('locale')?.value
    const siteLang: 'ko' | 'en' = enabledLocale(
      bodyLang === 'en' || bodyLang === 'ko'
        ? bodyLang
        : cookieLocale === 'en' || cookieLocale === 'ko'
          ? cookieLocale
          : context.locale === 'ko'
            ? 'ko'
            : 'en'
    )
    // 채팅 답 언어 — 사용자의 *마지막 질문* 언어를 따른다(chatReplyLang, owner 2026-12-17). 한글 →
    // 'ko'(KO 프롬프트·KO 컨텍스트·KO 타이밍 캐시 키), 영어·한국어 외 → 'en' + "그 언어로 답하라",
    // 영어 → 위 사이트 로케일 그대로. 이 lang 이 컨텍스트·관계 톤·캐시 키·프롬프트를 모두 정한다.
    // 마지막 질문으로 판단할 수 없으면(ㅠㅠ · ?? · 이모지) 앞 사용자 메시지를 최근 것부터 본다.
    const userTurnTexts = trimmedHistory.filter((m) => m.role === 'user').map((m) => m.content)
    const reply = chatReplyLang(lastUser?.content, siteLang, userTurnTexts.slice(0, -1))
    const lang: 'ko' | 'en' = reply.lang
    // Self-harm / suicidal intent → crisis hotline, before the dry "restricted
    // topic" refusal and before any credit charge. containsForbidden is
    // English-only for self-harm, so this also covers Korean distress.
    // Screen EVERY user turn in the request, not just the latest: the client
    // replays prior user turns to the model via priorTurns, so a self-harm
    // expression in an earlier turn must still route to crisis even if the
    // current message looks benign. Messages are already in memory — cheap.
    const anyUserSelfHarm = trimmedHistory.some(
      (m) => m.role === 'user' && isSelfHarm(m.content ?? '')
    )
    if (anyUserSelfHarm) {
      return createFallbackSSEStream(
        { content: crisisMessage(lang), done: true },
        { 'X-Counselor-Fallback': '1' }
      )
    }
    if (lastUser && containsForbidden(lastUser.content)) {
      // X-Counselor-Fallback: 1 — 클라이언트가 "스트림이 잘림" 으로 잘못
      // 인식해 retry 칩을 띄우지 않도록. fallback / 안전 응답은 ||FOLLOWUP||
      // 마커가 없는 *완결된* 메시지다.
      return createFallbackSSEStream(
        { content: safetyMessage(lang), done: true },
        { 'X-Counselor-Fallback': '1' }
      )
    }

    // 새 상담이면 같은 두 사람의 일로 전에 쓴 말을 나란히 읽는다(COUNSELOR_MEMORY, 기본은 꺼짐).
    const earlier = earlierWords({
      userId: context.userId,
      type: 'compat',
      people: persons,
      messages,
      sessionId: incomingSessionId,
      lang,
      timeZone: resolveViewerTimezone(
        { viewerTimezone: userTimezone, birth: { timezone: persons[0]?.timeZone ?? 'UTC' } },
        { context: 'compatibility-counselor' }
      ),
    })

    // 크레딧 차감 — 새로고침/탭 복제 idempotent replay 시 차감 스킵.
    // middleware 의 requireCredits 가 false 라서 여기서 명시 처리.
    // chargedUserId 는 함수 스코프에 hoist 됨 (외부 catch 환불용).
    if (context.userId) {
      // contentTag(마지막 질문 해시)로 "같은 키 + 같은 질문"만 replay 로 인정 →
      // 같은 x-idempotency-key 를 다른 질문에 재사용해 첫 차감 후 공짜로 받던
      // free-replay 차단. 운명상담사 realtime 과 동일 보호(그쪽엔 있었고 여긴 빠져
      // 있던 비대칭 해소).
      scopedIdemKey = idemStore.keyFor(
        req,
        `user:${context.userId}`,
        idemContentTag(lastUser?.content ?? '')
      )
      // 원자적 선점 — 동시 요청 중 하나만 첫 진입으로 차감(이중 차감 방지).
      const claimed = scopedIdemKey ? await idemStore.claim(scopedIdemKey) : true
      if (scopedIdemKey && !claimed) {
        // 같은 질문의 정당한 재진입 — 원턴에서 이미 차감됨. 예전엔 여기서 그대로
        // Claude 를 재호출해 매번 다른 유료 답변을 무과금 재생성(6h claim 창 동안
        // re-roll)하던 수익 누수였다. 이제 원턴에서 저장한 "이미 결제한 그 답변"
        // 을 그대로 재생하고, 캐시가 비었을 때만 재생성으로 폴백한다.
        const cachedAnswer = await cacheGet<string>(compatReplayResultKey(scopedIdemKey))
        if (cachedAnswer && cachedAnswer.trim() !== '') {
          logger.info('[compat/counselor] idempotent replay, serving cached answer', {
            userId: context.userId,
          })
          // "다시 시도"는 새 turnId 로 온다 — 또 끊기면 그 값으로 찾는다.
          if (turnId) {
            await keepAnswer({
              text: cachedAnswer,
              turnKey: compatTurnResultKey(context.userId, turnId),
              turnTtlSec: COMPAT_TURN_RESULT_TTL_SEC,
            })
          }
          return streamCachedAnswer(cachedAnswer, { 'X-Counselor-Replay': '1' })
        }
        logger.info('[compat/counselor] idempotent replay, no cache — regenerating uncharged', {
          userId: context.userId,
        })
      } else {
        // 과금↔활동 링크 — persistSessionId(위에서 산출, 로그인 사용자면 항상
        // 비어있지 않음)는 onComplete 의 ensureCounselorSessionRecord 가 행을
        // 보장하는 바로 그 id. CONSUME 감사행에 박아 사후 reconciliation 이
        // "차감됐는데 세션 행 없음"을 정확히 잡게 한다.
        let res: { success: boolean }
        try {
          res = await consumeCredits(
            context.userId,
            'compatibility',
            CREDIT_COSTS.compatibilityTurn,
            {
              apiRoute: 'compatibility/counselor',
              activityType: 'compat_session',
              activityRef: persistSessionId || undefined,
            }
          )
        } catch (err) {
          // consumeCredits 는 비즈니스 실패만 {success:false} 로 돌리고 시스템
          // 에러(Prisma/네트워크)는 rethrow 한다. 여기서 잡지 않으면 예외가 외부
          // catch 로 빠져 idemStore.release 없이 claim(6h) 이 남고, 클라 5xx 자동
          // 재시도가 replay 로 판정돼 프리미엄 스트림이 무료로 나갔다. realtime
          // 라우트와 동일하게 선점 해제 후 503 으로 막는다 — 절대 무료 스트림 금지.
          logger.warn('[compat/counselor] credit deduction error', { err })
          if (scopedIdemKey) await idemStore.release(scopedIdemKey)
          return createErrorResponse({
            code: ErrorCodes.INTERNAL_ERROR,
            message:
              lang === 'ko'
                ? '결제 처리 중 문제가 생겼어요. 잠시 후 다시 시도해주세요.'
                : 'Could not process credits. Please try again.',
            locale: lang,
            route: 'compatibility/counselor',
          })
        }
        if (!res.success) {
          // 차감 실패 → 선점 해제 후 결제 요구 응답(재시도가 다시 차감 가능).
          if (scopedIdemKey) await idemStore.release(scopedIdemKey)
          const refusal = createErrorResponse({
            code: ErrorCodes.PAYMENT_REQUIRED,
            message:
              lang === 'ko'
                ? '크레딧이 부족해요. 충전 후 다시 시도해주세요.'
                : 'Insufficient credits. Please top up and try again.',
            locale: lang,
            route: 'compatibility/counselor',
          })
          // 화면이 말할 수 있게 드는 크레딧만 더한다. 잔액은 읽지 않았으니 싣지 않는다.
          return NextResponse.json(
            { ...(await refusal.json()), required: CREDIT_COSTS.compatibilityTurn },
            { status: refusal.status, headers: refusal.headers }
          )
        }
        chargedUserId = context.userId
        // 환불 키는 차감과 1:1 이어야 한다. turnId 가 비어도 null(시간버킷 합성키 →
        // 같은 시간 다른 턴이 충돌해 환불 누락) 로 떨어지지 않게, 차감에 쓴
        // scopedIdemKey 를 그대로 환불 키로 재사용한다(둘 다 없을 때만 null).
        refundKey = turnId
          ? `compat:${chargedUserId}:${turnId}`
          : scopedIdemKey
            ? `compat-idem:${scopedIdemKey}`
            : null
      }
    }

    // Claude 호출 실패 시 차감된 크레딧 환불 (인증 사용자 + 이번 turn 에
    // 실제 차감한 경우만). idempotent replay 일 땐 chargedUserId === null
    // 이므로 no-op. 환불 불변식(creditType='reading' + refundKey dedupe)은
    // 공유 헬퍼가 고정한다 — 전엔 이 클로저와 outer-catch 에 각각 복붙돼 있었다.
    // 이 시점엔 refundKey·chargedUserId 가 확정 상태다: 차감했으면 세팅됐고,
    // 아니면(게스트 / replay-uncharged) null 이라 refunder 가 no-op 이 된다.
    // (replay-cache 히트·차감 실패는 위에서 early return 해 여기 안 온다.)
    refundChargedCredit = makeChargedRefunder(
      {
        refundKey,
        userId: chargedUserId ?? '',
        amount: CREDIT_COSTS.compatibilityTurn,
        apiRoute: 'compatibility/counselor',
        logLabel: 'compat/counselor',
      },
      () => chargedUserId !== null
    )

    // Build raw saju + astro contexts. We hand the LLM raw chart tables
    // (saju pillars, natal planets/houses/aspects) and let it do its
    // own picking — previously we also fed it fusion scores, extended
    // saju/astro compatibility analyses, and a 9-layer couple matrix,
    // but those structured outputs were bleeding into the model's
    // response template and effectively duplicating work the LLM does
    // better itself.
    const person1Seed = buildPersonSeed((persons?.[0] as Record<string, unknown>) || null)
    const person2Seed = buildPersonSeed((persons?.[1] as Record<string, unknown>) || null)

    // 상담사 '오늘' — 운명상담사와 같은 규칙(오너 결정 17, 재감사 G3). 날짜 D 는 보는 사람의
    // 현지 민용 날짜(resolveViewerTimezone — 기기 tz, 없으면 A 의 출생 tz). 궁합 컨텍스트의
    // 모든 기간(대운·세운·월운·월 타임라인·식·트랜짓)이 이 한 시계를 쓴다.
    const viewerTz = resolveViewerTimezone(
      { viewerTimezone: userTimezone, birth: { timezone: person1Seed?.timeZone ?? 'UTC' } },
      { context: 'compatibility-counselor' }
    )

    // 진짜 multi-turn — assistant 답변을 LLM이 자기 발화로 정확히
    // 인식하게. 예전엔 Q:/A: 한 덩어리 string으로 박아서 직전 답 톤이
    // 다음 답에 묻어 나왔다.
    const dialogTurns = trimmedHistory.filter(
      (m): m is { role: 'user' | 'assistant'; content: string } =>
        m.role === 'user' || m.role === 'assistant'
    )
    // 마지막 user 턴까지만 prior, 마지막 user 턴 자체는 userPrompt로.
    const lastUserIdxInDialog = (() => {
      for (let i = dialogTurns.length - 1; i >= 0; i--) {
        if (dialogTurns[i].role === 'user') return i
      }
      return -1
    })()
    // Sanitize prior turns from the client — drops forged 'system' roles,
    // caps length (8000) and strips `<`/`>` to prevent fake tag-close injection.
    // See src/lib/llm/promptSafety.ts. Same path as the destiny counselor.
    // Live hotfix H5: prior turns used to go through guardText(400) as well, so
    // the counselor's own earlier answers came back to the model cut to 400
    // chars, with topic keywords rewritten to '[filtered]'. The keyword screen
    // is for the user's new question (containsForbidden above), not for replays.
    // Contact details / ID numbers are masked before anything reaches the model (H9) — the
    // question, the attachment and the replayed turns alike.
    const form = counselorForm()
    const priorTurns =
      lastUserIdxInDialog >= 0
        ? redactPersonalDataInTurns(
            sanitizePriorTurns(
              // Long answers go back as a short memory (counselor/priorAnswer): cut at 8000 they
              // would lose their later parts.
              rememberAnswers(dialogTurns.slice(0, lastUserIdxInDialog), { long: isLong(form) })
            )
          )
        : []
    // sanitizeForXmlTagBoundary replaces `<`/`>` with full-width chars so
    // attacker text in the question can't break out of the adjacent
    // <attached_file> wrapper or fake a new tag. Question cap 2000 (was 600 —
    // a detailed question was cut mid-sentence; H5).
    const rawUserQuestion = lastUser
      ? sanitizeForXmlTagBoundary(
          guardText(redactPersonalData(lastUser.content), MAX_QUESTION_CHARS)
        )
      : ''
    // Prepend the user's attached file (if any) as XML-tagged context on the
    // current turn — same approach as the destiny counselor (realtime route).
    const attachmentText =
      typeof cvText === 'string'
        ? sanitizeForXmlTagBoundary(redactPersonalData(cvText).trim().slice(0, 8000))
        : ''

    // System prompt — minimal. The previous build pulled in the full
    // counselorVoiceBase (identity + listening protocol + 16 signature
    // sentences + absolute rules + anti-patterns + length guide) plus
    // compat domain rules plus citation rules — ~3k tokens of stage
    // direction that the model treated as scripture. Two side effects:
    //   1. answers got copy-pasted from the "한계 인정" signature
    //      block ("그 부분은 차트에 안 잡혀요…") even when the chart
    //      *could* speak to the question.
    //   2. every turn paid the full prompt cost.
    // User asked for raw-data-in, direct-answer-out. We keep only the
    // four hard safety/format guards. Tone is whatever the data
    // suggests; the model is no longer told *how* to sound.
    const counselorLang: 'ko' | 'en' = lang === 'ko' ? 'ko' : 'en'
    // 관계 유형별 상담 톤 — 사용자가 폼에서 고른 관계(연인/썸/부부/예비부부/
    // 헤어진사이/친구/가족/형제자매/동료/비즈니스/기타)에 맞춰 한 줄 디렉티브를
    // 시스템 프롬프트에 주입한다. 친구 페어에 결혼 얘기, 동료 페어에 로맨스 같은
    // 미스매치를 막는다. 상대(persons[1]) 기준 — anchor(persons[0])는 본인.
    // relationNote(관계 '기타'의 자유 텍스트)는 관계 톤 줄(시스템 프롬프트)과 참여자 줄에 들어가므로
    // 질문과 같은 마스킹을 거친다(H9). 지금 스키마(counselorPersonSchema)는 이 필드를 떼어 내지만,
    // 스키마가 바뀌어도 원문이 모델로 새지 않게 여기서 막는다.
    const promptPersons = persons.map((p) => {
      const note = (p as { relationNote?: unknown }).relationNote
      return typeof note === 'string' ? { ...p, relationNote: redactPersonalData(note) } : p
    })
    const counterpart = promptPersons[1] as { relation?: string; relationNote?: string } | undefined
    const minor = anyUnder18(
      persons.map((p) => p.date),
      { now, timeZone: viewerTz }
    )
    const relationToneBlock = buildRelationToneBlock(
      counterpart?.relation,
      counselorLang,
      counterpart?.relationNote,
      minor
    )
    // User prompt를 두 블록으로 분할 — multi-turn caching:
    //  - cachedUserContext: 두 사람의 차트와 분석 (테마·세션 무관, 진짜 안정)
    //  - userPrompt: 테마·시기 흐름·가이드·이력·질문 (테마 바뀌면 변동)
    //
    // 테마/품질가이드/시기 흐름(wolun/ilun이 테마 의존)을 변동 블록으로 옮겨
    // 같은 페어로 테마만 바꿔도 캐시 prefix가 hit하도록 한다.
    // cached에는 계산된 사실과, 맨 앞의 == 판정 (코드가 내림) == 한 블록(궁합 페이지와 같은 점수·말)만
    // 둔다. 매트릭스/종합/사주심화/점성심화 같은 2차 분석 텍스트는 만들지 않는다 — 해석은 모델이 사실에서
    // 직접 한다.
    // ── 컨텍스트 조립 ──
    // 참여자·[Meta]·사주/점성 synastry·composite·== Timing == 은 buildCompatCounselorContext
    // 가 만든다(라우트·덤프 하네스·정확도 테스트가 같은 함수). 날짜 의존 Timing 블록은 맨 끝 —
    // 안정 prefix 뒤에 붙어 하루 단위로만 바뀐다(compatTimingCache).
    // 계산 원본 표는 태어난 부분과 오늘 부분을 따로 저장해 둔다(coupleSheetStore). 긴 답과 짧은 답이 같이 쓴다.
    const sheet = usesSheet(form)
    const turnTexts = timeTexts(rawUserQuestion, priorTurns)
    const turnInput = {
      seeds: [person1Seed, person2Seed],
      viewerTz,
      now,
      lang,
      sources,
      // 천체력 계산은 테스트 환경에서 끈다(예전 인라인 게이트와 같은 동작).
      withAstro: process.env.NODE_ENV !== 'test',
      relation: counterpart?.relation,
      texts: turnTexts,
      names: persons.map((p) => p.name),
    } satisfies CoupleTurnInput
    const systemPrompt =
      buildCompatibilityCounselorPrompt(counselorLang, sources, {
        mirrorUserLanguage: reply.mirrorUserLanguage,
        birthTimeKnown: persons.every((p) => !isBirthTimeUnknown(p.time, p.timeUnknown)),
        couple: !minor && mayBeACouple(counterpart?.relation),
        ...(isLong(form) ? coupleKnown(turnInput) : {}),
      }) + relationToneBlock

    // 두 번 세어도 없는 표 — 덧붙는 표 뒤에서 이름을 말한다(원본 표에서만).
    const missingTables: MissingTable[] = []
    const callerName = await getUserDisplayName(context.userId)
    const { cachedUserContext, skyDetail, unavailable } = sheet
      ? await ensureCoupleSheet({ ...turnInput, asker: callerName }).then((s) => {
          missingTables.push(...s.missing)
          return { cachedUserContext: s.text, skyDetail: '', unavailable: s.unavailable }
        })
      : await buildCompatCounselorContext({
          persons: promptPersons as CompatContextPerson[],
          seeds: turnInput.seeds,
          viewerTz,
          now,
          lang,
          sources,
          withAstro: turnInput.withAstro,
        })

    // 시기 데이터는 cachedUserContext 맨 끝의 == Timing == 블록(한 시계 기준 대운·세운·
    // 월운·향후 월운·일월식·느린 트랜짓, 사람별 원국 관계 토큰)이 담당한다. 일진·리턴 같은
    // 1인 일상 운세는 넣지 않는다.
    // 호출자 이름은 cachedUserContext 밖에서 주입 — 이전엔 callerLine
    // 이 cached prefix 안에 들어가서 (a) 유저 간 prompt-cache 공유 불가,
    // (b) 이름 변경시 다음 세션 캐시 무효화. 이제 휘발성 userPrompt
    // prefix 라 차트 데이터만으로 캐시 안정.
    // 누가 묻는지와 어떻게 부르는지는 이 줄이 다 말한다(시스템 프롬프트에는 없다).
    const callerLine = callerName ? `${coupleCallerLine(callerName, lang, isLong(form))}\n\n` : ''
    // 사주/점성 블록이 빌드 실패로 빠졌으면 질문 앞에 한 줄로 알린다 — 시스템 프롬프트는 여전히
    // 두 시스템을 쓰라고 해 모델이 빠진 쪽을 지어낼 수 있었다(H6). 정상이면 ''. 과금은 그대로.
    const dataNote = buildDataNote(sources, unavailable, lang)
    // 질문(없으면 앞 대화 — timeTexts)이 짚은 때의 표를 턴마다 붙인다(캐시 밖, 운명상담사와 같은 파서):
    // 커플 달마다 밖의 해·나이·나이대면 그해 커플 달, 달이면 그 달의 날마다. 실패해도 답은 계속 — 경고만.
    // 식 · 나머지 느린 트랜짓 · 정확각은 질문이나 바로 앞 질문이 행성을 말할 때만 싣는다(turnNeeds).
    let turnTables = skyDetail && asksAboutPlanets(turnTexts) ? `${skyDetail}\n\n` : ''
    const rawExtras = async (turn: typeof turnInput) => {
      const left = without(sources, unavailable ?? [])
      const { text, missing } = await buildCoupleSheetExtras({ ...turn, sources: left })
      missingTables.push(...missing)
      return text
    }
    for (const [name, build] of sheet
      ? ([['couple raw extras', rawExtras]] as const)
      : ([
          ['couple year glance', buildCompatCoupleYearGlance],
          ['couple year detail', buildCompatCoupleYearDetail],
          ['couple month days', buildCompatCoupleMonthDays],
        ] as const)) {
      try {
        const table = await build(turnInput)
        if (table) turnTables += `${table}\n\n`
      } catch (err) {
        if (sheet) missingTables.push(ASKED_ROWS)
        logger[sheet ? 'error' : 'warn'](`[compat counselor] ${name} failed`, {
          err: err instanceof Error ? err.message : String(err),
        })
      }
    }
    turnTables += coupleMissingNote(missingTables, turnInput)
    // 영어·한국어 외 언어 질문이면 질문 바로 앞에 "이 언어로 답하라" 한 줄(그 외엔 '').
    // 요일은 코드가 센다 — 보는 사람의 오늘부터 이레.
    const nextDays = buildNextDaysLine(ymdInTz(now, viewerTz), lang === 'ko' ? 'ko' : 'en')
    // 앞 답이 이미 말한 때 — 창(clampMessages)과 글자 수에 잘리기 전의 대화 전부에서 뽑는다.
    const lastUserAt = messages.map((m) => m.role).lastIndexOf('user')
    const before = messages.slice(0, Math.max(lastUserAt, 0))
    const priorDates = buildPriorDatesLine(before, lang === 'ko' ? 'ko' : 'en')
    // 앞의 답이 지금과 다른 쪽을 보고 쓴 것인가(표시가 없는 답은 둘 다 본 것으로 친다).
    const switched = switchedSources(before, sources)
    const scopeLine =
      sheet && sources.saju !== sources.astro && switched ? buildScopeLine(sources, lang) : ''
    // 짧은 답에서만 — 이 질문에서 빠지면 안 되는 이야기를 코드가 고른다(mustTell). 못 만들어도 답은 간다. 빠진 표가
    // 있으면 메모도 없다: 없는 표의 자리를 말하게 된다. 긴 답은 둘 사이의 모든 부분을 첫 블록에 싣는다(mustTell/menu).
    let notes = ''
    if (sheet && !isLong(form) && readableFor(missingTables).tell) {
      try {
        notes = await buildCoupleSheetNotes({
          ...turnInput,
          question: rawUserQuestion,
          earlier: answeredQuestions(before),
          fresh: switched,
          sources: without(sources, unavailable ?? []),
          asker: callerName,
        })
      } catch (err) {
        logger.warn('[compat counselor] must-tell list failed', { err: failedAt(err) })
      }
    }
    const question = notes ? `${notes}\n\n${rawUserQuestion}` : rawUserQuestion
    const userQuestion = attachmentText
      ? `<attached_file>\n${attachmentText}\n</attached_file>\n\n${question}`
      : question
    // 전에 한 말은 저장되는 첫 블록이 아니라 여기에 둔다.
    const memory = await earlier()
    const userPrompt = `${callerLine}${memory.text}${scopeLine}${dataNote}${turnTables}${nextDays}${priorDates}${replyLanguageTurnLine(reply)}${userQuestion}`

    const log = answerLog({
      counselor: 'couple',
      form,
      lang,
      question: messages.filter((m) => m.role === 'user').length,
      data: `${cachedUserContext}\n${turnTables}`,
      unavailable,
      missing: missingTables,
      memory: memory.talks,
      startedAt,
    })

    try {
      return await streamClaudeAsSSE({
        // req.signal 은 여전히 넘기지만, keepGeneratingOnDisconnect 가 true 라
        // 클라가 끊겨도 업스트림을 중단하지 않고 끝까지 생성한다 (아래 onComplete
        // 로 캐시 저장 → 사용자가 돌아오면 result 엔드포인트로 복원).
        abortSignal: req.signal,
        keepGeneratingOnDisconnect: true,
        // 클라가 같은 세션 id 로 chat-history 에 내용을 저장하도록 응답 헤더로
        // 돌려준다(아래 onComplete 의 존재 보장 행과 동일 id). 로그인 사용자만.
        additionalHeaders: persistSessionId ? { 'x-session-id': persistSessionId } : {},
        // 생성이 끝나면(클라 연결 여부 무관) 두 가지를 한다 — 로그인 사용자만.
        //   1) 완성 답안을 캐시에 저장(turnId 있을 때) — 끊겼다 돌아온 사용자가
        //      /api/compatibility/counselor/result?turnId=… 로 받아간다.
        //   2) 세션 행 존재 보장 — 클라의 chat-history 저장이 끝내 안 와도 활동
        //      기록이 남도록 같은 id 로 행을 없으면 생성(차감-기록 불일치 방지).
        //      메시지는 비워 둔다(클라가 append 로 채움 → 중복 방지). 제목만 질문
        //      에서 뽑는다.
        onComplete: recoverUserId
          ? async (full, meta) => {
              // 끊긴 답은 그렇다는 표시와 함께 남고, 같은 질문의 재생본은 되지 않는다("다시 시도"가 새로 쓴다).
              await keepAnswer({
                text: full,
                cutOff: isCutOff(full, meta),
                turnKey: turnId ? compatTurnResultKey(recoverUserId, turnId) : null,
                turnTtlSec: COMPAT_TURN_RESULT_TTL_SEC,
                // scopedIdemKey 는 replay 판정과 같은 키.
                replayKey: scopedIdemKey ? compatReplayResultKey(scopedIdemKey) : null,
              })
              try {
                await ensureCounselorSessionRecord({
                  sessionId: persistSessionId,
                  userId: recoverUserId,
                  messages: [],
                  existenceOnly: true,
                  title: lastUser?.content ?? '',
                  locale: lang,
                  type: 'compat',
                })
              } catch {
                /* 존재 보장 실패는 무시 — 과금/응답 경로엔 영향 없음 */
              }
            }
          : undefined,
        systemPrompt,
        cachedUserContext,
        userPrompt,
        priorTurns,
        // 모델은 비용 정책(SSOT, llm-policy)이 정한다 — feature 라벨만 넘긴다.
        // 운명 상담사와 같은 깊이·톤. 캐싱(1h)으로 컨텍스트 비용 회수.
        feature: 'compatibility.counselor',
        // 길이와 멈추는 시각은 두 상담 라우트가 함께 쓴다(counselor/streamLimits). maxTokens 에 닿아도
        // 자동으로 이어 쓴다(claudeWithContinuation).
        ...counselorStreamLimits('compatibility.counselor', form, startedAt),
        // 다 쓴 문장을 계산과 맞춰 본다(COUNSELOR_CHECK). 표를 보낸 답만, 한국어나 영어일 때만.
        gate: answerCheckGate({
          lang: sheet && !reply.mirrorUserLanguage ? lang : null,
          talk: [memory.text, ...before.map((m) => m.content), rawUserQuestion],
          deadlineAt: startedAt + SOFT_STOP_MS,
          facts: () =>
            coupleAnswerFacts({
              ...turnInput,
              sources: without(sources, unavailable ?? []),
              asker: callerName,
            }),
          onDone: log.onChecked,
        }),
        onEnd: log.onEnd,
        enableContinuation: true,
        temperature: 0.7,
        timeoutMs: 80000,
        label: 'compatibility-counselor',
        // Mid-stream failures (empty completion / backend error) surface
        // inside the SSE body, not as a thrown error, so the catch below
        // never sees them. Refund the consumed credit here too.
        onFailure: chargedUserId
          ? async () => {
              await refundChargedCredit?.(
                'api_error',
                'compatibility-counselor stream delivered no content'
              )
            }
          : undefined,
      })
    } catch (claudeErr) {
      logger.error('[Compatibility Counselor] Claude error:', {
        error: claudeErr instanceof Error ? claudeErr.message : String(claudeErr),
      })

      // Refund credit if Claude failed (authed users only, this turn 차감 후)
      await refundChargedCredit?.(
        'api_error',
        `Claude error: ${claudeErr instanceof Error ? claudeErr.message : 'unknown'}`
      )

      const fallback =
        lang === 'ko'
          ? 'AI \uC11C\uBC84 \uC5F0\uACB0\uC5D0 \uBB38\uC81C\uAC00 \uC788\uC5B4\uC694. \uC7A0\uC2DC \uD6C4 \uB2E4\uC2DC \uC2DC\uB3C4\uD574\uC8FC\uC138\uC694.'
          : 'AI server connection issue. Please try again later.'

      return createFallbackSSEStream(
        { content: fallback, done: true },
        { 'X-Counselor-Fallback': '1' }
      )
    }
  } catch (error) {
    // Charge-without-delivery guard: if a credit was consumed before the
    // failure (e.g. chart building threw before the stream started), refund it
    // here. The inner claudeErr catch returns instead of rethrowing, so this
    // only runs for pre-stream failures → no double refund.
    // 같은 공유 refunder(refundKey dedupe) — 스트림 inner catch 가 이미 환불했으면
    // no-op. inner claudeErr catch 는 rethrow 하지 않으므로 이 outer catch 는
    // pre-stream 실패(차감 후 차트/프롬프트 빌드 throw)에서만 실제 환불한다.
    // refundChargedCredit 이 undefined 면(차감 전 throw) 환불할 것도 없다 → no-op.
    await refundChargedCredit?.(
      'api_error',
      `handler error: ${error instanceof Error ? error.name : 'Unknown'}`
    )
    logger.error('[Compatibility Counselor] Error:', { error: error })
    // Never reflect raw internal/DB error text to the client (project policy:
    // "don't reflect raw errors"). The detail is captured server-side via the
    // logger.error above. In non-production only, attach a *short* error tag
    // (name + first 120 chars of message) as a debug aid — the prod response
    // stays generic.
    const body: { error: string; errorTag?: string } = { error: 'Internal server error' }
    if (process.env.NODE_ENV !== 'production') {
      const errName = error instanceof Error ? error.name : 'UnknownError'
      const errMsg =
        error instanceof Error ? error.message.slice(0, 120) : String(error).slice(0, 120)
      body.errorTag = `${errName}: ${errMsg}`
    }
    return NextResponse.json(body, { status: HTTP_STATUS.SERVER_ERROR })
  }
}
