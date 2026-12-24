import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { enabledLocale, chatReplyLang } from '@/i18n/localeSwitch'
import { initializeApiContext, createAuthenticatedGuard } from '@/lib/api/middleware'
import { createFallbackSSEStream } from '@/lib/streaming'
import { streamClaudeAsSSE, type FinalFrame } from '@/lib/llm/claudeSSE'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { guardText, containsForbidden, safetyMessage } from '@/lib/textGuards'
import { isSelfHarm, crisisMessage } from '@/lib/safety/crisis'
import { logger } from '@/lib/logger'
import { HTTP_STATUS } from '@/lib/constants/http'
import { compatibilityCounselorRequestSchema } from '@/lib/api/zodValidation'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { replyLanguageTurnLine } from '@/lib/prompts/replyLanguage'
import { sanitizeForXmlTagBoundary, sanitizePriorTurns } from '@/lib/llm/promptSafety'
import { redactPersonalData, redactPersonalDataInTurns } from '@/lib/llm/redactPersonalData'
import { consumeCredits } from '@/lib/credits/creditService'
import { makeChargedRefunder } from '@/lib/api/chargedRefund'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { ensureCounselorSessionRecord, saveFinishedTurn } from '@/lib/counselor/ensureSessionRecord'
import { savedAnswer } from '@/lib/counselor/savedExchange'
import { createIdempotencyStore, idemContentTag } from '@/lib/api/idempotency'
import { createCounselorTurns, judgeAnswer } from '@/lib/api/counselorTurn'
import { COST_NOTE } from '@/lib/counselor/cutOffAnswer'

// 새로고침/뒤로가기/다른 탭 등으로 같은 user turn 이 재진입할 때 크레딧
// 중복 차감 방지. 클라이언트가 매 메시지에 UUID 를 x-idempotency-key 헤더로
// 보냄. 같은 키 재진입의 처리는 counselorTurn.ts.
const idemStore = createIdempotencyStore('compatibility-counselor')
/** Current question cap (chars) — prior turns use sanitizePriorTurns' own cap (H5). */
const MAX_QUESTION_CHARS = 2000

import { resolveCounselorSources, buildDataNote } from '@/lib/destiny/counselorRequest'
import { timeTexts } from '@/lib/destiny/lifeYearQuery'
import { resolveViewerTimezone } from '@/lib/datetime/resolveTimezone'
import { buildRelationToneBlock } from '@/lib/compatibility/counselor/relationConfig'
import { anyUnder18 } from '@/lib/compatibility/minors'
import {
  buildCompatCounselorContext,
  buildCompatCoupleMonthDays,
  buildCompatCoupleYearDetail,
  type CompatContextPerson,
  type CoupleTurnInput,
} from '@/lib/compatibility/compatCounselorContext'
import { getUserDisplayName } from '@/lib/user/displayName'
import {
  BIRTH_TIMEZONE_REQUIRED_MESSAGE,
  resolveBirthTimezoneStrict,
} from '@/lib/datetime/resolveTimezone'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 90

import { clampMessages, buildPersonSeed } from './routeSupport'

// 한 질문의 값 — 끝까지 간 답 하나에 크레딧 하나, 끊긴 답은 0. 답 저장·재생·끊긴 턴 복원·
// 환불까지 운명 상담과 같은 규칙(counselorTurn.ts).
const compatTurns = createCounselorTurns({
  namespace: 'compat',
  maxDurationSec: maxDuration,
  store: idemStore,
})

export async function POST(req: NextRequest) {
  // 차감된 턴을 돌려주는 함수 — 차감 직후 할당한다. 스트림 시작 전의 throw(차트·프롬프트
  // 빌드)를 잡는 outer catch 도 같은 함수를 부른다. 차감 전이면 undefined → no-op. 환불 키 =
  // 시도 키라 어느 경로가 몇 번 불러도 한 번만 돌아간다.
  let giveBack:
    | ((part: string, reason: string, errorMessage?: string) => Promise<FinalFrame>)
    | undefined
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

    // 끊김 복구용 턴 식별자.
    const turnId = typeof rawTurnId === 'string' ? rawTurnId.slice(0, 80) : ''

    // 차감-기록 불일치 방지(destiny realtime 과 동일 취지). 궁합 상담은 차감은
    // 서버에서 확실히 일어나지만 세션 기록은 클라의 fire-and-forget chat-history
    // 저장에만 의존했다 — 그 POST 가 실패하면 "차감됐는데 활동 0". 해결: 세션
    // id 를 서버가 정해(클라가 직전 턴 응답 헤더로 받은 값을 echo; 첫 턴엔 비어
    // 새로 생성) onComplete 에서 그 id 로 세션 행을 보장 생성하고, 같은 id 를
    // 응답 헤더로 돌려줘 클라 저장이 동일 행에 내용을 append 하게 한다(행 분리·
    // 중복 차단).
    const incomingSessionId = (req.headers.get('x-session-id') ?? '').trim()
    const persistSessionId =
      incomingSessionId && incomingSessionId.length <= 128
        ? incomingSessionId
        : `compat_${now.getTime()}_${Math.random().toString(36).slice(2, 9)}`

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

    // 크레딧 차감 — middleware 의 requireCredits 가 false 라서 여기서 명시 처리한다.
    const payerId = context.userId
    if (!payerId) {
      return createErrorResponse({
        code: ErrorCodes.UNAUTHORIZED,
        locale: lang,
        route: 'compatibility/counselor',
      })
    }
    // 이 턴이 어디까지 왔나 — 이미 있는 답은 그대로 다시 보내고(잔액과 무관), 쓰는 중이면 그
    // 답을 기다리고, 끊겨서 돌려준 턴이면 새 시도로 연다. contentTag(마지막 질문 해시)로 "같은
    // 키 + 같은 질문"만 같은 턴으로 인정한다. 운명상담사 realtime 과 동일.
    const opened = await compatTurns.open({
      userId: payerId,
      idemKey: idemStore.keyFor(req, `user:${payerId}`, idemContentTag(lastUser?.content ?? '')),
      lang,
      startedAt: now.getTime(),
      savedText: () => savedAnswer(incomingSessionId, payerId, lastUser?.content ?? ''),
    })
    if (opened.kind !== 'write') return opened.response
    const { attempt } = opened
    const member = { userId: payerId, turnRef: turnId }

    // 선점 → 차감. 답을 쓰기 전에 끝난다. 같은 시도를 다른 요청이 먼저 잡았으면 그 답을 기다린다.
    const paid = await compatTurns.pay(attempt, member, (turnKey) =>
      // 과금↔활동 링크 — persistSessionId 는 onComplete 의 ensureCounselorSessionRecord 가
      // 행을 보장하는 바로 그 id. CONSUME 감사행에 박아 사후 reconciliation 이 "차감됐는데
      // 세션 행 없음"을 정확히 잡게 한다.
      consumeCredits(payerId, 'compatibility', CREDIT_COSTS.compatibilityTurn, {
        apiRoute: 'compatibility/counselor',
        activityType: 'compat_session',
        activityRef: persistSessionId,
        turnKey,
      })
    )
    if (paid === 'taken') return compatTurns.follow(attempt.key, now.getTime())
    if (paid === 'failed' || paid === 'unclear') {
      const cost = COST_NOTE[lang][paid === 'failed' ? 'free' : 'onlyFull']
      return createErrorResponse({
        code: ErrorCodes.INTERNAL_ERROR,
        message:
          lang === 'ko'
            ? `크레딧 처리 중 문제가 생겼어요. ${cost} 잠시 후 다시 시도해주세요.`
            : `Could not process credits. ${cost} Please try again.`,
        locale: lang,
        route: 'compatibility/counselor',
      })
    }
    if (paid === 'no_credits') {
      return createErrorResponse({
        code: ErrorCodes.PAYMENT_REQUIRED,
        message:
          lang === 'ko'
            ? '크레딧이 부족해요. 충전 후 다시 시도해주세요.'
            : 'Insufficient credits. Please top up and try again.',
        locale: lang,
        route: 'compatibility/counselor',
      })
    }
    // 여기부터는 차감된 턴이다. 끝까지 가지 못하면 전부 giveBack 하나로 돌려준다. 환불 불변식은
    // 공유 헬퍼가 고정한다.
    const refundChargedTurn = makeChargedRefunder(
      {
        refundKey: attempt.key,
        userId: payerId,
        amount: CREDIT_COSTS.compatibilityTurn,
        apiRoute: 'compatibility/counselor',
        logLabel: 'compat/counselor',
      },
      () => true
    )
    const giveTurnBack = (part: string, reason: string, errorMessage?: string) =>
      compatTurns.giveBack(attempt, part, () => refundChargedTurn(reason, errorMessage))
    giveBack = giveTurnBack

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
    const priorTurns =
      lastUserIdxInDialog >= 0
        ? redactPersonalDataInTurns(sanitizePriorTurns(dialogTurns.slice(0, lastUserIdxInDialog)))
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
    const userQuestion = attachmentText
      ? `<attached_file>\n${attachmentText}\n</attached_file>\n\n${rawUserQuestion}`
      : rawUserQuestion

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
    const relationToneBlock = buildRelationToneBlock(
      counterpart?.relation,
      counselorLang,
      counterpart?.relationNote,
      anyUnder18(
        persons.map((p) => p.date),
        { now, timeZone: viewerTz }
      )
    )
    const systemPrompt =
      buildCompatibilityCounselorPrompt(counselorLang, sources, {
        mirrorUserLanguage: reply.mirrorUserLanguage,
      }) + relationToneBlock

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
    const { cachedUserContext, unavailable } = await buildCompatCounselorContext({
      persons: promptPersons as CompatContextPerson[],
      seeds: [person1Seed, person2Seed],
      viewerTz,
      now,
      lang,
      sources,
      // 천체력 계산은 테스트 환경에서 끈다(예전 인라인 게이트와 같은 동작).
      withAstro: process.env.NODE_ENV !== 'test',
    })

    // 시기 데이터는 cachedUserContext 맨 끝의 == Timing == 블록(한 시계 기준 대운·세운·
    // 월운·향후 월운·일월식·느린 트랜짓, 사람별 원국 관계 토큰)이 담당한다. 일진·리턴 같은
    // 1인 일상 운세는 넣지 않는다.
    // 호출자 이름은 cachedUserContext 밖에서 주입 — 이전엔 callerLine
    // 이 cached prefix 안에 들어가서 (a) 유저 간 prompt-cache 공유 불가,
    // (b) 이름 변경시 다음 세션 캐시 무효화. 이제 휘발성 userPrompt
    // prefix 라 차트 데이터만으로 캐시 안정.
    // 이름만 알린다 — 예전 "'Hi 이름,'으로 부르라"는 줄이 매 턴 같은 인사로 열게 했다. 이제 한 답에
    // 한 번까지만, 인사로 열지 않게(시스템 프롬프트 '모양과 길이'와 같은 말).
    const callerName = await getUserDisplayName(context.userId)
    const callerLine = callerName
      ? lang === 'ko'
        ? `[호출자(질문자)] ${callerName} — 묻는 사람의 이름이에요. 부를 땐 '${callerName}님', 한 답에 한 번까지만이고 인사로 열지 않아요.\n\n`
        : `[Caller] ${callerName} — the asker's name. Use it once at most, never as a "Hi" opener.\n\n`
      : ''
    // 사주/점성 블록이 빌드 실패로 빠졌으면 질문 앞에 한 줄로 알린다 — 시스템 프롬프트는 여전히
    // 두 시스템을 쓰라고 해 모델이 빠진 쪽을 지어낼 수 있었다(H6). 정상이면 ''. 과금은 그대로.
    const dataNote = buildDataNote(sources, unavailable, lang)
    // 질문(없으면 앞 대화 — timeTexts)이 짚은 때의 표를 턴마다 붙인다(캐시 밖, 운명상담사와 같은 파서):
    // 커플 달마다 밖의 해·나이·나이대면 그해 커플 달, 달이면 그 달의 날마다. 실패해도 답은 계속 — 경고만.
    const turnInput: CoupleTurnInput = {
      seeds: [person1Seed, person2Seed],
      viewerTz,
      now,
      lang,
      sources,
      withAstro: process.env.NODE_ENV !== 'test',
      relation: counterpart?.relation,
      texts: timeTexts(rawUserQuestion, priorTurns),
      names: persons.map((p) => p.name),
    }
    let turnTables = ''
    for (const [name, build] of [
      ['couple year detail', buildCompatCoupleYearDetail],
      ['couple month days', buildCompatCoupleMonthDays],
    ] as const) {
      try {
        const table = await build(turnInput)
        if (table) turnTables += `${table}\n\n`
      } catch (err) {
        logger.warn(`[compat counselor] ${name} failed`, {
          err: err instanceof Error ? err.message : String(err),
        })
      }
    }
    // 영어·한국어 외 언어 질문이면 질문 바로 앞에 "이 언어로 답하라" 한 줄(그 외엔 '').
    const userPrompt = `${callerLine}${dataNote}${turnTables}${replyLanguageTurnLine(reply)}${userQuestion}`

    try {
      return await streamClaudeAsSSE({
        // req.signal 은 여전히 넘기지만, keepGeneratingOnDisconnect 가 true 라
        // 클라가 끊겨도 업스트림을 중단하지 않고 끝까지 생성한다 (아래 onComplete
        // 로 캐시 저장 → 사용자가 돌아오면 result 엔드포인트로 복원).
        abortSignal: req.signal,
        keepGeneratingOnDisconnect: true,
        // 클라가 같은 세션 id 로 chat-history 에 내용을 저장하도록 응답 헤더로
        // 돌려준다(아래 onComplete 의 존재 보장 행과 동일 id).
        additionalHeaders: { 'x-session-id': persistSessionId },
        // 끝난 까닭을 말하지 않고 닫힌 답은 끊긴 답이다. 함수 실행 한도 전에 스스로 멈춰
        // 저장·환불까지 마친다.
        requireStopReason: true,
        deadlineAt: compatTurns.writeUntil(now.getTime()),
        holdUntilWhole: attempt.hold,
        // 생성이 끝나면(클라 연결 여부 무관, 글이 한 글자라도 왔을 때) 두 가지를 한다.
        //   1) 끝까지 간 답은 저장한다 — 끊겼다 돌아온 사용자가 result?turnId=… 로 받아가고,
        //      같은 턴의 재진입은 이 답을 다시 받는다. 끊긴 답은 크레딧을 돌려준다.
        //   2) 저장된 대화에 남긴다 — 화면이 닫혀 있어도 값을 치른 답은 대화에 있다. 화면의
        //      chat-history 저장이 뒤에 와도 같은 턴은 한 번만 남는다(saveFinishedTurn). 끊긴 답은
        //      행만 보장하고 내용은 화면이 남긴다.
        onComplete: async (full, meta) => {
          const judged = judgeAnswer(full, meta?.cause, lang)
          const frame: FinalFrame = judged.whole
            ? await compatTurns
                .finish(attempt, member, `${full}${judged.note}`)
                .then(() => ({ content: judged.note, incomplete: false }))
            : await giveTurnBack(full, judged.reason)
          const chat = {
            sessionId: persistSessionId,
            userId: payerId,
            locale: lang,
            type: 'compat',
          }
          const question = lastUser?.content ?? ''
          if (judged.whole) {
            await saveFinishedTurn({
              ...chat,
              earlier: dialogTurns.slice(0, lastUserIdxInDialog),
              question,
              answer: `${full}${judged.note}`,
              turn: turnId,
              // 화면이 저장하면 차트까지 담은 meta 가 대신한다.
              meta: { persons } as Prisma.InputJsonValue,
            })
          } else {
            await ensureCounselorSessionRecord({
              ...chat,
              messages: [],
              existenceOnly: true,
              title: question,
            })
          }
          return frame
        },
        systemPrompt,
        cachedUserContext,
        userPrompt,
        priorTurns,
        // 모델은 비용 정책(SSOT, llm-policy)이 정한다 — feature 라벨만 넘긴다.
        // 운명 상담사와 같은 깊이·톤. 캐싱(1h)으로 컨텍스트 비용 회수.
        feature: 'compatibility.counselor',
        // maxTokens 6500 + continuation hook — 6500 도달해도 자동으로 이어
        // 써서 답이 절대 중간에 안 잘림 (최대 2회 continuation, 누적 24000
        // chars 절대 cap). claudeWithContinuation 참고.
        maxTokens: 6500,
        enableContinuation: true,
        temperature: 0.7,
        timeoutMs: 80000,
        label: 'compatibility-counselor',
        // Mid-stream failures (empty completion / backend error) surface
        // inside the SSE body, not as a thrown error, so the catch below
        // never sees them. Refund the consumed credit here too.
        onFailure: () =>
          giveTurnBack('', 'api_error', 'compatibility-counselor stream delivered no content'),
      })
    } catch (claudeErr) {
      logger.error('[Compatibility Counselor] Claude error:', {
        error: claudeErr instanceof Error ? claudeErr.message : String(claudeErr),
      })

      const { noCreditUsed } = await giveTurnBack(
        '',
        'api_error',
        `Claude error: ${claudeErr instanceof Error ? claudeErr.message : 'unknown'}`
      )

      const fallback =
        lang === 'ko'
          ? `AI 서버 연결에 문제가 있어요. ${COST_NOTE.ko[noCreditUsed ? 'free' : 'onlyFull']} 잠시 후 다시 시도해주세요.`
          : `AI server connection issue. ${COST_NOTE.en[noCreditUsed ? 'free' : 'onlyFull']} Please try again later.`

      return createFallbackSSEStream(
        { content: fallback, done: true },
        // The text is about the fault: the chat does not keep it as an answer.
        {
          'X-Counselor-Fallback': '1',
          'X-Counselor-No-Answer': noCreditUsed ? 'no-credit-used' : 'open',
        }
      )
    }
  } catch (error) {
    // Charge-without-delivery guard: if a credit was consumed before the
    // failure (e.g. chart building threw before the stream started), refund it
    // here. The inner claudeErr catch returns instead of rethrowing, so this
    // only runs for pre-stream failures → no double refund.
    // giveBack 이 undefined 면(차감 전 throw) 환불할 것도 없다 → no-op.
    const given = await giveBack?.(
      '',
      'api_error',
      `handler error: ${error instanceof Error ? error.name : 'Unknown'}`
    )
    logger.error('[Compatibility Counselor] Error:', { error: error })
    // Never reflect raw internal/DB error text to the client (project policy:
    // "don't reflect raw errors"). The detail is captured server-side via the
    // logger.error above. In non-production only, attach a *short* error tag
    // (name + first 120 chars of message) as a debug aid — the prod response
    // stays generic.
    const body: { error: string; errorTag?: string; noCreditUsed?: boolean } = {
      error: 'Internal server error',
      ...(given?.noCreditUsed ? { noCreditUsed: true } : {}),
    }
    if (process.env.NODE_ENV !== 'production') {
      const errName = error instanceof Error ? error.name : 'UnknownError'
      const errMsg =
        error instanceof Error ? error.message.slice(0, 120) : String(error).slice(0, 120)
      body.errorTag = `${errName}: ${errMsg}`
    }
    return NextResponse.json(body, { status: HTTP_STATUS.SERVER_ERROR })
  }
}
