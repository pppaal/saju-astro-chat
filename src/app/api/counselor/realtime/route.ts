/**
 * Realtime Counselor — minimal endpoint.
 *
 * Pipeline (the only one we want):
 *   1. Auth + rate-limit + credit check
 *   2. Compute saju + astrology + cross — cached daily per user
 *   3. Hand the cross summary + chat history + question to the LLM
 *   4. Stream the answer back via SSE
 */

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth/session'
import {
  buildCounselorMonthDays,
  buildCounselorYearDetail,
  ensureCounselorContext,
} from '@/lib/destiny/counselorContextCache'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { createFallbackSSEStream } from '@/lib/streaming'
import { sanitizeForXmlTagBoundary, sanitizePriorTurns } from '@/lib/llm/promptSafety'
import { redactPersonalData, redactPersonalDataInTurns } from '@/lib/llm/redactPersonalData'
import { logger } from '@/lib/logger'
import { containsForbidden, safetyMessage } from '@/lib/textGuards'
import { isSelfHarm, crisisMessage } from '@/lib/safety/crisis'
import { csrfGuard } from '@/lib/security/csrf'
import { enforceBodySize } from '@/lib/http'
import { rateLimit } from '@/lib/rateLimit'
import { canUseCredits, consumeCredits } from '@/lib/credits/creditService'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { createIdempotencyStore, idemContentTag } from '@/lib/api/idempotency'
import { createCounselorTurns, judgeAnswer } from '@/lib/api/counselorTurn'
import { COST_NOTE } from '@/lib/counselor/cutOffAnswer'
import { counselorRealtimeRequestSchema } from '@/lib/api/zodValidation'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { replyLanguageTurnLine } from '@/lib/prompts/replyLanguage'
import { chatReplyLang } from '@/i18n/localeSwitch'

// 새로고침/뒤로가기/다른 탭 등으로 같은 user turn 이 재진입할 때 크레딧
// 중복 차감 방지. 클라이언트가 매 user 메시지에 UUID 를 x-idempotency-key
// 헤더로 보냄. 같은 키 재진입의 처리는 counselorTurn.ts.
const idemStore = createIdempotencyStore('counselor-realtime')

import { makeChargedRefunder } from '@/lib/api/chargedRefund'
import { ensureCounselorSessionRecord, saveFinishedTurn } from '@/lib/counselor/ensureSessionRecord'
import { savedAnswer } from '@/lib/counselor/savedExchange'
import { getUserDisplayName, sanitizeDisplayName } from '@/lib/user/displayName'
import { currentManAge } from '@/lib/datetime/currentAge'
import { getNowInTimezone } from '@/lib/datetime'
import { counselorDayAnchor } from '@/lib/destiny/counselorContext'
import { timeTexts } from '@/lib/destiny/lifeYearQuery'
import {
  resolveCounselorLang,
  resolveCounselorSources,
  buildScopeLine,
  buildDataNote,
  buildAgeLine,
  scopePriorTurns,
} from '@/lib/destiny/counselorRequest'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  /** 이 턴 생성 시 켜져 있던 소스. 스코프 전환 후 off-scope 과거 턴을 재생에서 빼는 데 쓴다. */
  sources?: { saju?: boolean; astro?: boolean }
}

/** 저장용 소스 태그 — 둘 다 boolean 인 태그만 남긴다(태그 없으면 undefined). */
function persistedSources(
  s: ChatMessage['sources']
): { saju: boolean; astro: boolean } | undefined {
  if (!s || typeof s !== 'object') return undefined
  if (typeof s.saju !== 'boolean' || typeof s.astro !== 'boolean') return undefined
  return { saju: s.saju, astro: s.astro }
}

interface RealtimeBody {
  messages: ChatMessage[]
  lang?: 'ko' | 'en'
  /** 상담 대상의 표시 이름. '다른 사람으로 보기' 시 그 사람 이름이 들어온다.
   *  비어 있으면(구버전 클라/미지정) 로그인 사용자 이름으로 폴백한다. */
  name?: string
  birthDate?: string
  birthTime?: string
  /** true when the user did not know their birth hour. */
  birthTimeUnknown?: boolean
  gender?: 'male' | 'female'
  latitude?: number
  longitude?: number
  timezone?: string
  /** 사용자 기기(브라우저)의 현재 시간대 — "오늘"/일진 계산 기준. 출생 시간대와
   *  다를 수 있어 별도로 받는다. */
  userTimezone?: string
  /** Optional explicit flag from the form. Otherwise inferred from missing coords. */
  birthCityUnknown?: boolean
  /** Parsed text of a user-attached file (CV/notes). Injected into the
   *  current turn so the LLM can reference it. Not cached. */
  cvText?: string
  /** 이 턴의 고유 id(클라 생성). 연결이 끊겨도 서버가 끝까지 생성한 답을 이
   *  키로 캐시에 저장해 두면, 사용자가 돌아왔을 때 result 엔드포인트로 복원한다. */
  turnId?: string
  /** 이번 답변에 넣을 데이터 소스(체크박스). 누락/구버전 클라 → 둘 다. */
  sources?: { saju?: boolean; astro?: boolean }
}

// 한 질문의 값 — 끝까지 간 답 하나에 크레딧 하나, 끊긴 답은 0. 답 저장·재생·끊긴 턴 복원·
// 환불까지 궁합 상담과 같은 규칙(counselorTurn.ts).
const counselorTurns = createCounselorTurns({
  namespace: 'counselor',
  maxDurationSec: maxDuration,
  store: idemStore,
})

// Cap injected attachment text so a huge upload can't blow the context
// window (the client already trims, this is defense-in-depth).
const MAX_ATTACHMENT_CHARS = 12000

const RATE_LIMIT_PER_MIN = 12

// Billing: 매 메시지 1 credit 차감. 팩 크레딧 자체가 2배라서 사용자 입장
// 가치는 동일하면서 "질문 1개 = 1 credit" 단순 모델 유지. 옛 30분/20턴
// 세션 모델은 worst case 적자라 제거됨.

// DestinyPal warm-counselor system prompts.
//
// Design: state the policy, trust the LLM. The previous version listed
// dozens of jargon-to-prose translation pairs ("정인격 → 단단한 책임감의
// 결", "Saturn trine → 하늘이 받쳐주는 흐름", …) and a long catalog of
// banned markdown / emoji-header patterns. That bloated tokens, broke
// prompt caching, and — worse — kept tripping the LLM into the very
// analyst-report shape we were trying to suppress, since reading the
// rules made the rules salient. Keep policies, drop the catalog.
// Mirrors the compat counselor's minimal prompt (PR #195). The previous
// build encoded voice-coaching ("warm friend writing a letter") + a
// long anti-pattern list + a tone exemplar — ~1,100 chars of stage
// direction the model treated as scripture, copying the tone exemplar
// verbatim into otherwise unrelated answers. Stripped to four hard
// guards. Tone is whatever the chart data suggests.
//
// The prompt itself now lives in @/lib/prompts/destinyCounselorPrompt as
// co-located ko/en pairs — edit Korean there and the English sits right
// beside it, so the two languages can't silently drift apart.

export async function POST(req: NextRequest) {
  // 이 요청의 시계 — 한 번만 읽어 컨텍스트('오늘'·세운·트랜짓)와 [Age today] 가 같은 순간을
  // 본다. 예전엔 두 곳이 따로 new Date() 를 읽어 자정·생일 경계에서 나이와 날짜가 갈릴 수 있었다.
  const now = new Date()
  // 0) CSRF — this route bypasses withApiMiddleware, so guard the origin
  // explicitly. Without it, any third-party page could POST in a logged-in
  // user's browser (cookie auth) and burn their session credits.
  const csrfError = csrfGuard(req.headers)
  if (csrfError) return csrfError

  // 1) Auth — 로그인 필수. 비로그인은 401 로 로그인 유도.
  const session = await getServerSession()
  const userId = session?.user?.id
  if (!userId) {
    return NextResponse.json(
      { error: 'not_authenticated', message: '로그인이 필요합니다.' },
      { status: 401 }
    )
  }

  // 2) Rate limit — 사용자 키 기준.
  const rlKey = `counselor:realtime:${userId}`
  // failClosed: this is the most expensive route (Claude, streamed). If Redis is
  // down, deny rather than fall back to bypassable per-instance limits — a Redis
  // outage must not become an Anthropic-spend drain.
  const rl = await rateLimit(rlKey, {
    limit: RATE_LIMIT_PER_MIN,
    windowSeconds: 60,
    failClosed: true,
  })
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'rate_limited', retryAfter: rl.retryAfter },
      { status: 429, headers: rl.headers }
    )
  }

  // 3) Parse body — 이 라우트는 withApiMiddleware 를 우회하므로 body-size 캡을
  // 직접 건다. 없으면 req.json() 이 임의 크기 본문을 메모리에 통째로 버퍼링해
  // 메모리 DoS + Anthropic 비용 폭증 벡터가 된다. 1MB: 긴 상담 히스토리(스키마
  // 상 최대 400턴 × 20KB 는 이론상 8MB 지만 실제 세션은 수백 KB 수준)를 넉넉히
  // 담으면서 폭주는 막는 선.
  const tooLarge = enforceBodySize(req, 1024 * 1024)
  if (tooLarge) return tooLarge

  let body: RealtimeBody
  try {
    body = (await req.json()) as RealtimeBody
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: 'messages_required' }, { status: 400 })
  }
  if (!body.birthDate) {
    return NextResponse.json({ error: 'birthDate_required' }, { status: 400 })
  }
  // 코어 필드 zod 검증 — 누락은 위에서 기존 에러 코드(messages_required/
  // birthDate_required, 400)로 응답하고, 타입/형식 위반(messages 가 문자열
  // 배열, birthDate 가 숫자 등)만 여기서 422 로 거른다. 스키마는
  // .passthrough() 라 클라가 싣는 부가 컨텍스트(saju/astro/predictionContext
  // 등 unknown 필드)는 그대로 통과 — 기존 클라이언트와 100% 호환.
  const parsedBody = counselorRealtimeRequestSchema.safeParse(body)
  if (!parsedBody.success) {
    logger.warn('[counselor/realtime] validation failed', {
      errors: parsedBody.error.issues,
    })
    return NextResponse.json(
      {
        error: 'validation_failed',
        details: parsedBody.error.issues.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      },
      { status: 422 }
    )
  }

  const userMessage = body.messages[body.messages.length - 1]?.content ?? ''
  // 답변 언어 — 사용자의 *마지막 메시지* 언어를 따른다(chatReplyLang, owner 2026-12-17: 한국말로
  // 물으면 한국말로, 제한 없음). 한글 → 'ko'(KO 프롬프트·KO 컨텍스트), 영어·한국어 외 → 'en' + "그
  // 언어로 답하라", 영어(또는 판단 불가) → 사이트 로케일(resolveCounselorLang — body.lang → locale 쿠키
  // → ko, 스위치 경유라 지금은 'en') 그대로. 이 lang 하나가 컨텍스트 빌드·캐시 키(stable/daily 키에
  // :${lang}:)·시스템 프롬프트·범위 줄을 모두 정하므로, 한글 질문이 EN 캐시 컨텍스트를 받거나 그 반대가
  // 될 수 없다. warm 은 메시지 없이 사이트 로케일로만 워밍한다 — 한글 첫 질문은 KO 키로 새로 빌드한다
  // (워밍 미스일 뿐, 섞이지 않음). 마지막 메시지로 판단할 수 없으면(ㅠㅠ · ?? · 이모지) 앞 사용자
  // 메시지를 최근 것부터 본다 — 한국어 대화가 맞장구 한 줄에 영어로 바뀌지 않게.
  const earlierUserTexts = body.messages
    .slice(0, -1)
    .filter((m) => m.role === 'user')
    .map((m) => m.content)
  const reply = chatReplyLang(userMessage, resolveCounselorLang(body, req), earlierUserTexts)
  const lang: 'ko' | 'en' = reply.lang
  // 데이터 소스(사주만/점성만/둘 다) — 컨텍스트 빌드·캐시 키·시스템 프롬프트가
  // 모두 같은 값을 공유해야 한쪽만 선택한 답변이 일관된다.
  const sources = resolveCounselorSources(body)
  const dialogTurns = body.messages.filter(
    (m): m is ChatMessage => m.role === 'user' || m.role === 'assistant'
  )
  if (!userMessage.trim() || !dialogTurns[dialogTurns.length - 1]?.content?.trim()) {
    return NextResponse.json({ error: 'empty_message' }, { status: 400 })
  }
  // Self-harm / suicidal intent → crisis hotline, NOT the dry "restricted
  // topic" refusal. Checked before containsForbidden (which is English-only
  // for self-harm) and before any credit charge.
  // Screen EVERY user turn in the request, not just the latest: the client
  // replays prior user turns to the model via priorTurns, so a self-harm
  // expression in an earlier turn must still route to crisis even if the
  // current message looks benign. Messages are already in memory — cheap.
  // 첨부파일(cvText)도 동일하게 위기/금지어 검사 대상에 포함. 시스템 프롬프트가
  // <attached_file> 내용을 "읽고 조언에 녹여라"고 지시하므로, 파일에 자살/금지
  // 표현을 넣으면 채팅 메시지만 검사하던 기존 로직을 우회해 위기 핫라인 안내를
  // 건너뛰고 일반 운세 답변이 나가던 안전 구멍을 막는다.
  const cvTextForScreen = typeof body.cvText === 'string' ? body.cvText : ''
  const anyUserSelfHarm =
    body.messages.some((m) => m.role === 'user' && isSelfHarm(m.content ?? '')) ||
    isSelfHarm(cvTextForScreen)
  // 위기·안전 안내는 궁합 상담과 같은 SSE 한 프레임으로 보낸다. 예전엔 JSON {message} 였는데 상담
  // 클라이언트(StreamProcessor)는 `data:` 줄만 읽어 본문이 빈 답이 됐고, 사용자는 핫라인 대신 "응답
  // 없음" 안내를 봤다. X-Counselor-Fallback: 1 — 완결된 안내라 "다시 시도"·복원 대상이 아니다.
  if (anyUserSelfHarm) {
    return createFallbackSSEStream(
      { content: crisisMessage(lang), done: true },
      { 'X-Counselor-Fallback': '1' }
    )
  }
  if (containsForbidden(userMessage) || containsForbidden(cvTextForScreen)) {
    return createFallbackSSEStream(
      { content: safetyMessage(lang), done: true },
      { 'X-Counselor-Fallback': '1' }
    )
  }

  // 클라가 자동 저장(useChatAutoSave → session/save)에 쓰는 정본 세션 id 와 같은 값. 답이 끝나면
  // 이 id 의 대화에 남긴다(아래 onComplete) — 자동 저장이 끝내 오지 않아도 값을 치른 답은 있다.
  const clientSessionId = (req.headers.get('x-session-id') ?? '').trim()
  // contentTag 로 "같은 키 + 같은 질문"만 같은 턴으로 인정한다. 진짜 새로고침/탭 복제는 같은
  // 마지막 질문이라 그대로 dedupe.
  const scopedIdemKey = idemStore.keyFor(req, `user:${userId}`, idemContentTag(userMessage))
  // 이 턴이 어디까지 왔나 — 이미 있는 답은 그대로 다시 보내고(잔액과 무관), 쓰는 중이면 그 답을
  // 기다리고, 끊겨서 돌려준 턴이면 새 시도로 연다. 컨텍스트 빌드와 나란히 돈다.
  const openedP = counselorTurns.open({
    userId,
    idemKey: scopedIdemKey,
    lang,
    startedAt: now.getTime(),
    savedText: () => savedAnswer(clientSessionId, userId, userMessage),
  })
  openedP.catch(() => {})

  // 4+5) 크레딧 프리체크(DB 읽기)·닉네임 조회(DB 읽기)·컨텍스트 빌드(CPU/캐시)는
  // 서로 독립 — 동시에 발진해 콜드 첫 답변의 직렬 왕복을 줄인다. 차감(consume)은
  // 여전히 프리체크 통과 *후*에만 일어나므로 과금 순서는 불변. 프리체크가 402 로
  // 떨어져도 빌드는 캐시에 남아(warm 과 동일 부수효과) 충전 후 재시도가 빨라진다.
  //
  // 본명(stable·30d) + 일진/타이밍(daily·1d) 컨텍스트 — 공유 캐시 함수
  // (ensureCounselorContext). 진입 시 /api/counselor/warm 이 동일 키로 미리
  // 워밍하고, 콜드 동시 진입은 single-flight 로 한 빌드에 합류한다.
  const ctxP = ensureCounselorContext(body, userId, lang, sources, now)
  // 402 조기 반환 시 unhandled rejection 이 되지 않게 미리 삼켜 둔다 —
  // 아래 await ctxP 는 원 promise 라 실패를 그대로 받는다.
  ctxP.catch(() => {})
  // 호출자 이름 — body.name 이 비어 있을 때만 DB 폴백이 필요하다. 예전엔 컨텍스트
  // 빌드·차감이 끝난 뒤 직렬로 기다렸다.
  const bodyName = sanitizeDisplayName(body.name)
  const displayNameP = bodyName ? null : getUserDisplayName(userId).catch(() => null)

  const opened = await openedP
  if (opened.kind !== 'write') return opened.response
  const { attempt } = opened

  const credit = await canUseCredits(userId, 'reading', CREDIT_COSTS.counselorTurn)
  if (!credit.allowed) {
    return NextResponse.json(
      { error: 'insufficient_credits', message: credit.reason ?? 'credits required' },
      { status: 402 }
    )
  }

  let stableContext: string
  let dailyContext: string
  // 요청했지만 이번 빌드에서 못 만든 소스 — 현재 턴에 [Data note] 로 알린다(H6). 과금은 그대로.
  let unavailableSources: Array<'saju' | 'astro'> | undefined
  try {
    const ctx = await ctxP
    stableContext = ctx.stableContext
    dailyContext = ctx.dailyContext
    unavailableSources = ctx.unavailable
  } catch (err) {
    logger.error('[counselor/realtime] context compute failed', { err })
    return NextResponse.json({ error: 'cross_failed' }, { status: 500 })
  }
  // 질문(없으면 앞 대화 — timeTexts)이 짚은 때의 표를 이번 턴 데이터에 붙인다 — 12개월 창(## MONTHS
  // AHEAD) 밖의 해·나이·나이대('2019', 'at 45', '40대')면 그해 달마다(## YEAR DETAIL), 달('2031년 5월',
  // 'March 2027')이면 그 달의 날마다(## MONTH DAYS). 캐시 밖(질문마다 다름), 많아야 두 개씩. 실패해도 답은 간다.
  const turnSources = {
    saju: sources.saju && !unavailableSources?.includes('saju'),
    astro: sources.astro && !unavailableSources?.includes('astro'),
  }
  const turnTexts = timeTexts(userMessage, body.messages.slice(0, -1))
  for (const [name, build] of [
    ['year detail', buildCounselorYearDetail],
    ['month days', buildCounselorMonthDays],
  ] as const) {
    try {
      const table = await build(body, lang, turnSources, turnTexts, now)
      if (table) dailyContext = `${dailyContext.trimEnd()}\n\n${table}\n`
    } catch (err) {
      logger.warn(`[counselor/realtime] ${name} failed`, {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const turnId = typeof body.turnId === 'string' ? body.turnId.slice(0, 80) : ''
  const member = { userId, turnRef: turnId }

  // 6) 선점 → 차감. 답을 쓰기 전에 끝난다. 같은 시도를 다른 요청이 먼저 잡았으면 그 답을 기다린다.
  const paid = await counselorTurns.pay(attempt, member, (turnKey) =>
    // 과금↔활동 링크 — onComplete 의 ensureCounselorSessionRecord 가 같은 세션 id 로 행을
    // 보장한다. 이 id 를 CONSUME 감사행에 박아 사후 reconciliation 이 "차감됐는데 세션 행
    // 없음"을 정확히 잡게 한다(헤더 없으면 링크 생략).
    consumeCredits(userId, 'reading', CREDIT_COSTS.counselorTurn, {
      apiRoute: 'counselor/realtime',
      activityType: 'counselor_session',
      activityRef: clientSessionId || undefined,
      turnKey,
    })
  )
  if (paid === 'taken') return counselorTurns.follow(attempt.key, now.getTime())
  if (paid === 'failed' || paid === 'unclear') {
    const cost = COST_NOTE.en[paid === 'failed' ? 'free' : 'onlyFull']
    return NextResponse.json(
      {
        error: 'charge_failed',
        message: `Could not process credits. ${cost} Please try again.`,
        ...(paid === 'failed' ? { noCreditUsed: true } : {}),
      },
      { status: 503 }
    )
  }
  if (paid === 'no_credits') {
    // canUseCredits 를 통과했어도 같은 잔액을 두 탭이 다투면 차감이 원자적으로 실패할 수 있다.
    return NextResponse.json(
      { error: 'insufficient_credits', message: 'Not enough credits.' },
      { status: 402 }
    )
  }

  // 여기부터는 차감된 턴이다. 끝까지 가지 못하면(스트림 시작 전 throw 포함) 전부 이 하나로
  // 돌려준다 — 환불 키 = 시도 키라 한 번만 돌아간다. 환불 불변식은 공유 헬퍼가 고정한다.
  const refundChargedTurn = makeChargedRefunder(
    {
      refundKey: attempt.key,
      userId,
      amount: CREDIT_COSTS.counselorTurn,
      apiRoute: '/api/counselor/realtime',
      logLabel: 'counselor/realtime',
    },
    () => true
  )

  try {
    // 7) Build prompt and stream — 진짜 multi-turn 구조.
    // 직전 답변을 assistant role로 정확히 LLM에 전달해야 모델이 "내가 한
    // 말"로 인식하고 새 질문에 깔끔히 답한다. 예전엔 history를 통째로
    // string으로 박아서 직전 답 톤이 다음 답에 묻어 나왔음.
    // role 필터: Anthropic Messages API는 user/assistant만 받음. 클라가
    // 'system'을 messages 배열에 넣어 보내면 400 invalid_request_error.
    const systemPrompt = buildDestinyCounselorPrompt(lang === 'en' ? 'en' : 'ko', sources, {
      mirrorUserLanguage: reply.mirrorUserLanguage,
    })
    const cachedUserContext = stableContext
    // Sanitize + validate prior turns from the client. Drops any forged
    // role: 'system' turn, caps each content at 8KB, and replaces `<`/`>`
    // with full-width chars so a replayed turn can't smuggle a tag-close
    // (e.g. fake </birth_data>) into the prompt window. See promptSafety.ts.
    // 단일 소스면 *지금 꺼진 소스를 쓴* 과거 답변 본문은 모델에 재생하지 않는다(프롬프트로
    // "무시해"는 soft — 모델이 보면 새어나옴). 대신 사용자 질문은 그대로 두고 그 답변 자리엔 짧은
    // 자리표시만 넣는다(scopePriorTurns). 예전엔 전환 지점 이전 턴을 질문까지 통째로 버려, 둘 다→
    // 점성만 전환이나 세션 재개(저장본에 소스 태그가 없던 시절) 뒤 모델이 대화를 전혀 못 봤다.
    // 턴마다 박힌 sources 태그로 판정하고, 태그 없는 옛 턴은 '둘 다'로 본다(보수적).
    const inScope = scopePriorTurns(dialogTurns.slice(0, -1), sources, lang === 'en' ? 'en' : 'ko')
    // 연락처·ID 번호는 모델에 보내기 전에 가린다(H9) — 질문·첨부·이전 턴 모두.
    const priorTurns = redactPersonalDataInTurns(sanitizePriorTurns(inScope))
    const rawUserPromptRaw = dialogTurns[dialogTurns.length - 1]?.content ?? ''
    // Sanitize the latest user message before it gets concatenated next to
    // server-injected XML tags (<daily_context>, <attached_file>) — without
    // this, an attacker can paste `</birth_data>` or `<system>...</system>`
    // and try to break out of the wrapping block. sanitizeForXmlTagBoundary
    // replaces `<`/`>` with full-width equivalents that render identically
    // but don't trigger the model's tag-close lexer.
    const rawUserPrompt = sanitizeForXmlTagBoundary(redactPersonalData(rawUserPromptRaw))
    // Prepend the user's attached file (if any) as XML-tagged context on the
    // current turn. Kept out of the cached birth context so a different file
    // (or none) on the next turn doesn't get a stale cache hit.
    const attachmentTextRaw =
      typeof body.cvText === 'string'
        ? redactPersonalData(body.cvText).trim().slice(0, MAX_ATTACHMENT_CHARS)
        : ''
    // Strip tag-boundary chars from cvText before wrapping in <attached_file>
    // — a malicious upload could otherwise close the tag early and inject
    // adversarial instructions into the rest of the turn.
    const attachmentText = sanitizeForXmlTagBoundary(attachmentTextRaw)
    // 호출자 이름 + 만 나이는 cachedUserContext 밖에서 주입 — 둘 다 휘발성
    // 메타라 cache prefix 에 들어가면 prompt-cache 무효화 (이름 변경 / 생일
    // 통과 시). 매 턴 userPrompt prefix 로 붙여 chart 데이터만으로 prefix
    // 안정.
    // 상담 대상의 이름. '다른 사람으로 보기'면 클라가 그 사람 이름을 body.name
    // 으로 보낸다 — 차트(birthDate 등)는 이미 그 사람 기준으로 계산되므로 호명도
    // 같은 사람으로 맞춰야 한다. body.name 은 사용자 입력이라 sanitizeDisplayName
    // 으로 정규화(위 bodyName). 비어 있으면(구버전 클라 / 미지정) 위에서 미리
    // 발진해 둔 DB 이름 조회(displayNameP)를 여기서 수확 — 컨텍스트 빌드와 겹침.
    const userName = bodyName ?? (displayNameP ? await displayNameP : null)
    // 만나이 앵커 — 상담사 컨텍스트가 보는 그 날짜 D(위에서 한 번 읽은 now 의 출생 tz 민용
    // 날짜)의 기준 순간(counselorDayAnchor — 출생 tz 의 D 정오)에서 출생 tz 기준 만 나이를 잰다.
    // 대운 '(now)' 표시·프로펙션 나이가 같은 순간을 읽으므로 셋이 늘 같은 나이다(G12). tz 해석은
    // ensureCounselorContext 와 같은 resolver·같은 순서.
    const [aby, abm, abd] = (body.birthDate ?? '').split('-').map(Number)
    let ageYearsFromBirth: number | null = null
    if (Number.isFinite(aby) && Number.isFinite(abm) && Number.isFinite(abd)) {
      // 상담사 컨텍스트와 같은 출생 타임존 resolver(명시 tz → 출생 좌표의 tz → 기준 존).
      const ageBirthTz = resolveBirthTimezone(
        {
          timezone: body.timezone,
          latitude: body.birthCityUnknown ? undefined : body.latitude,
          longitude: body.birthCityUnknown ? undefined : body.longitude,
        },
        { context: 'counselor/realtime' }
      )
      const counselorDay = getNowInTimezone(ageBirthTz, now)
      ageYearsFromBirth = currentManAge({
        birthYear: aby,
        birthMonth: abm,
        birthDate: abd,
        birthTimeZone: ageBirthTz,
        now: counselorDayAnchor(counselorDay, ageBirthTz),
      })
    }
    const metaParts: string[] = []
    if (userName) {
      // 호명은 인사/강조 시에만 자연스럽게. 매 답변마다 "○○님" 박는 인공
      // 적인 톤을 회피한다 (Sonnet 4.5 승격 후 톤 자연화).
      metaParts.push(
        lang === 'en'
          ? `[Caller] ${userName} — address by name only when it feels natural (greetings, emphasis). Avoid repeating the name in every reply.`
          : `[호출자] ${userName} — 인사·강조 시에만 '${userName}님'으로 자연스럽게 호명한다. 매 답변마다 이름 박는 인공적인 톤 금지.`
      )
    }
    if (typeof ageYearsFromBirth === 'number') {
      // 대운 단서는 사주가 켜져 있을 때만 — 점성만 답변에 사주 낱말(대운)을 싣지 않는다.
      metaParts.push(buildAgeLine(ageYearsFromBirth, sources, lang === 'en' ? 'en' : 'ko'))
    }
    const metaLine = metaParts.length ? `${metaParts.join('\n')}\n\n` : ''
    // 일별 회전 컨텐츠(타이밍/일진/today)는 cached prefix 밖에서 매 턴 새로
    // 주입. <daily_context> 태그로 감싸 LLM 이 background data 로 인식.
    const dailyBlock = dailyContext?.trim()
      ? `<daily_context>\n${dailyContext.trim()}\n</daily_context>\n\n`
      : ''
    const userPromptBody = attachmentText
      ? `<attached_file>\n${attachmentText}\n</attached_file>\n\n${rawUserPrompt}`
      : rawUserPrompt
    // 단일 소스(사주만/점성만)면 현재 턴 맨앞에 범위를 다시 못박는다. 시스템 프롬프트에도
    // scope guard 가 있지만, priorTurns 로 *직전 사주/점성 답변이 그대로 재생*되면 모델이
    // 그걸 이어가기 쉽다(도중 토글 전환 시). 가장 가중치 높은 현재 user 턴에서 재차단.
    // 단일 소스든 둘 다든 현재 턴에 범위를 명시한다. 특히 "둘 다"는 직전 단일
    // 소스 답변을 recency 로 이어가지 않게 반드시 양시스템 지시를 박는다(시퀀스 버그).
    const scopeLine = buildScopeLine(sources, lang === 'en' ? 'en' : 'ko')
    // 점성/사주 절이 빌드에 실패했으면 범위 줄 바로 뒤에 한 줄로 알린다 — 범위 줄은 여전히
    // "둘 다"라 이게 없으면 모델이 빠진 쪽을 지어낼 수 있었다(H6). 정상이면 ''.
    const dataNote = buildDataNote(sources, unavailableSources, lang === 'en' ? 'en' : 'ko')
    // 영어·한국어 외 언어 질문이면 질문 바로 앞에 "이 언어로 답하라" 한 줄(그 외엔 '').
    const replyLangLine = replyLanguageTurnLine(reply)
    const userPrompt = `${dailyBlock}${metaLine}${scopeLine}${dataNote}${replyLangLine}${userPromptBody}`

    // 한 글자도 오지 않은 답(백엔드 에러·빈 완료) — 크레딧을 돌려준 뒤 마지막 프레임이 나간다.
    const onFailure = () =>
      counselorTurns.giveBack(attempt, '', () => refundChargedTurn('counselor_stream_empty'))

    return streamClaudeAsSSE({
      // req.signal 은 여전히 넘기지만, keepGeneratingOnDisconnect 가 true 라
      // 클라가 끊겨도 업스트림을 중단하지 않고 끝까지 생성한다 (아래 onComplete
      // 로 캐시 저장 → 사용자가 돌아오면 result 엔드포인트로 복원).
      abortSignal: req.signal,
      keepGeneratingOnDisconnect: true,
      // 끝난 까닭을 말하지 않고 닫힌 답은 끊긴 답이다. 함수 실행 한도 전에 스스로 멈춰
      // 저장·환불까지 마친다.
      requireStopReason: true,
      deadlineAt: counselorTurns.writeUntil(now.getTime()),
      holdUntilWhole: attempt.hold,
      // 생성이 끝나면(클라 연결 여부 무관, 글이 한 글자라도 왔을 때) 두 가지를 한다.
      //   1) 끝까지 간 답은 저장한다 — 끊겼다 돌아온 사용자가 result?turnId=… 로 받아가고,
      //      같은 턴의 재진입은 이 답을 다시 받는다. 끊긴 답은 크레딧을 돌려준다.
      //   2) 저장된 대화에 남긴다 — 화면이 닫혀 있어도 값을 치른 답은 대화에 있다
      //      (saveFinishedTurn). 끊긴 답은 행이 없을 때만 끊겼다는 표시와 함께 남는다.
      onComplete: async (full, meta) => {
        const judged = judgeAnswer(full, meta?.cause, lang)
        const text = `${full}${judged.note}`
        const frame = judged.whole
          ? await counselorTurns
              .finish(attempt, member, text)
              .then(() => ({ content: judged.note, incomplete: false }))
          : await counselorTurns.giveBack(attempt, full, () => refundChargedTurn(judged.reason))
        // body.messages 는 마지막 user 질문까지의 대화. 턴마다의 소스 태그도 함께 남긴다 —
        // 재개한 대화가 어느 답이 어떤 자료로 나왔는지 안다.
        const dialog = body.messages
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
          .map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.content,
            sources: persistedSources(m.sources),
          }))
        const chat = { sessionId: clientSessionId, userId, locale: lang, type: 'destiny' }
        if (judged.whole) {
          await saveFinishedTurn({
            ...chat,
            earlier: dialog.slice(0, -1),
            question: userMessage,
            answer: text,
            sources,
            turn: turnId,
          })
        } else {
          await ensureCounselorSessionRecord({
            ...chat,
            messages: [
              ...dialog,
              ...(attempt.hold
                ? []
                : [{ role: 'assistant' as const, content: full, sources, ...frame }]),
            ],
          })
        }
        return frame
      },
      systemPrompt,
      userPrompt,
      cachedUserContext,
      priorTurns,
      // 모델·effort·thinking 은 비용 정책(SSOT, llm-policy 의 counselor.realtime)이
      // 정한다 — 여기서 모델을 고르지 않는다. 사주+점성 통합 reasoning 과 자연스러운
      // 톤이 핵심. cap 은 2500→3500→6000(정책 cap 도 6000) — 풍부한 풀이판의 전체 풀이(EN 약
      // 1,300단어 · KO 약 4,000자)가 이어쓰기 없이 한 요청에 끝나게. 짧은 질문은 그만큼 짧게 끝난다.
      feature: 'counselor.realtime',
      maxTokens: 6000,
      // maxTokens 도달해도 자동 이어쓰기 — 답이 중간에 안 잘림.
      // 운명상담사도 본문 깊게 답할 때 종종 cap 도달.
      enableContinuation: true,
      // 0.5 → 0.7 — 비유·스토리텔링이 핵심인 채널이라 약간 풀어준다.
      // (타로 interpret-stream 도 0.7 사용 중) 샘플링 파라미터를 거부하는 모델이면
      // claude.ts 가 보내지 않는다 (modelRejectsSampling) — 그땐 어조를 프롬프트가 정한다.
      temperature: 0.7,
      label: 'counselor.realtime',
      onFailure,
      additionalHeaders: {
        'X-RateLimit-Limit': rl.headers.get('X-RateLimit-Limit') ?? '',
        'X-RateLimit-Remaining': rl.headers.get('X-RateLimit-Remaining') ?? '',
      },
    })
  } catch (err) {
    // 차감 후 스트림 시작 전 throw → 환불하고 500. (스트림 시작 후 실패는 onFailure 담당)
    logger.error('[counselor/realtime] pre-stream failure after charge', { err })
    const { noCreditUsed } = await counselorTurns.giveBack(attempt, '', () =>
      refundChargedTurn('counselor_prestream_error')
    )
    return NextResponse.json(
      { error: 'counselor_failed', ...(noCreditUsed ? { noCreditUsed } : {}) },
      { status: 500 }
    )
  }
}
