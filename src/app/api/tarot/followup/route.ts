// src/app/api/tarot/followup/route.ts
// Follow-up Q&A on a finished tarot reading. The user can ask a more
// specific question about the cards they just drew; this route gives
// them a tight, in-character answer that re-uses the same 4-step
// method as the original interpretation, but scoped to the follow-up.

import { NextRequest, NextResponse } from 'next/server'
import { enabledLocale, chatReplyLang } from '@/i18n/localeSwitch'
import { z } from 'zod'
import { withApiMiddleware, createPublicStreamGuard, type ApiContext } from '@/lib/api/middleware'
import { captureServerError } from '@/lib/telemetry'
import { enforceBodySize } from '@/lib/http'
import { checkAndConsumeCredits, creditErrorResponse } from '@/lib/credits/withCredits'
import { refundCreditsOnce } from '@/lib/credits/refundOnce'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { isSelfHarm, crisisMessage } from '@/lib/safety/crisis'
import { logger } from '@/lib/logger'
import { createIdempotencyStore } from '@/lib/api/idempotency'
import { createHash } from 'crypto'

// 새로고침/뒤로가기/다른 탭 등으로 같은 follow-up 질문이 재진입할 때
// 크레딧 중복 차감 방지. 클라이언트가 x-idempotency-key 헤더로 messageId
// UUID 를 보내면 (userId|ip):key:contentTag 로 6 시간 기억. 재진입 시 차감만
// 스킵. contentTag(질문+카드 해시) 를 섞어 같은 키를 서로 다른 질문으로
// 재사용해 두 번째부터 공짜로 받는 free-replay 누수를 막는다 — 클래리파이어
// "한 장 더 뽑기" 도 이 라우트를 거치므로 매 호출 정확히 1 크레딧 과금.
const idemStore = createIdempotencyStore('tarot-followup')

// 멱등 재요청(같은 질문 재진입) 시 첫 답변을 그대로 돌려주기 위한 메모리 캐시.
// 차감은 첫 호출에서 끝났고 같은 답을 다시 만들 이유가 없다 — 직전엔 replay
// 에서도 Claude 를 재호출해 비용·지연이 그대로 들고(같은 키로 무한 반복 시
// 공짜 LLM 호출 누수) 답변도 매번 달라졌다. 메모리 전용(인스턴스 로컬)이라
// cold start / 다른 인스턴스에선 miss → 정상 재생성으로 안전하게 폴백.
const FOLLOWUP_ANSWER_TTL_MS = 6 * 60 * 60 * 1000
const FOLLOWUP_ANSWER_MAX = 500
const followupAnswerCache = new Map<string, { answer: string; expiresAt: number }>()

function getCachedFollowupAnswer(key: string): string | null {
  const hit = followupAnswerCache.get(key)
  if (!hit) return null
  if (Date.now() > hit.expiresAt) {
    followupAnswerCache.delete(key)
    return null
  }
  return hit.answer
}

function setCachedFollowupAnswer(key: string, answer: string): void {
  followupAnswerCache.set(key, { answer, expiresAt: Date.now() + FOLLOWUP_ANSWER_TTL_MS })
  if (followupAnswerCache.size <= FOLLOWUP_ANSWER_MAX) return
  const now = Date.now()
  for (const [k, v] of followupAnswerCache.entries()) {
    if (now > v.expiresAt) followupAnswerCache.delete(k)
  }
  while (followupAnswerCache.size > FOLLOWUP_ANSWER_MAX) {
    const k = followupAnswerCache.keys().next().value
    if (k === undefined) break
    followupAnswerCache.delete(k)
  }
}

// 질문 + 카드 구성에서 짧은 안정 해시. 같은 idempotency-key 라도 내용이
// 다르면 다른 scopedKey → free-replay 차단.
function contentTagFor(question: string, cards: { name: string; isReversed: boolean }[]): string {
  const cardSig = cards.map((c) => `${c.name}:${c.isReversed ? 'r' : 'u'}`).join('|')
  return createHash('sha256').update(`${question}\u0000${cardSig}`).digest('hex').slice(0, 16)
}
import { HTTP_STATUS } from '@/lib/constants/http'
import { callClaude, isClaudeAvailable } from '@/lib/llm/claude'
import { sanitizeForXmlTagBoundary, sanitizePriorTurns } from '@/lib/llm/promptSafety'
import { pickTarotFollowupRules } from '@/lib/tarot/promptShared'
import { replyLanguageTurnLine } from '@/lib/prompts/replyLanguage'
import { getUserDisplayName } from '@/lib/user/displayName'
import { appendTarotFollowupTurns } from '@/lib/tarot/ensureReadingRecord'
import { careFor } from '@/lib/tarot/table/care'
import { typedText } from '@/lib/tarot/table/request'
import { tableReplyCall, tableReplyIn, visitorToday } from '@/lib/tarot/table/server'

const followupCardSchema = z.object({
  position: z.string().max(120),
  positionKo: z.string().max(120).optional(),
  name: z.string().max(120),
  nameKo: z.string().max(120).optional(),
  isReversed: z.boolean(),
})

const followupTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(2000),
})

const followupRequestSchema = z.object({
  // 저장된 리딩의 서버 id — 있으면 서버가 이 리딩에 followup turn 을 직접
  // append 해, 클라의 best-effort PATCH 가 유실돼도 유료 후속 대화가 남는다.
  readingId: z.string().max(128).optional(),
  spreadTitle: z.string().min(1).max(200),
  originalQuestion: z.string().max(600).optional(),
  overallMessage: z.string().max(4000).optional(),
  cards: z.array(followupCardSchema).min(1).max(15),
  history: z.array(followupTurnSchema).max(20).optional(),
  question: z.string().min(1).max(600),
  language: z.enum(['ko', 'en']).default('ko'),
})

// 차감 후 LLM 호출이 실패해서 사용자가 의미있는 답변을 받지 못한 경우 호출.
// 로그인 사용자만 환불 (guest 는 cookie 카운터라 후속에서 별도 정책 필요).
// 이번 호출로 실제로 돌려줬을 때만 true.
async function refundOnLlmFailure(
  creditResult: Awaited<ReturnType<typeof checkAndConsumeCredits>> | null,
  reason: string,
  errorMessage?: string,
  idempotencyKey?: string | null
): Promise<boolean> {
  if (!creditResult?.userId || !creditResult.chargedAs) return false
  try {
    // Idempotent: every failure path may call this, but a turn refunds once.
    return await refundCreditsOnce(idempotencyKey ?? null, {
      userId: creditResult.userId,
      creditType: creditResult.chargedAs,
      // 차감과 같은 SSOT 값 — 환불액이 차감액과 어긋나지 않게.
      amount: CREDIT_COSTS.tarotFollowup,
      reason,
      apiRoute: '/api/tarot/followup',
      errorMessage,
    })
  } catch (refundErr) {
    logger.error('[followup] refund failed', {
      refundErr: refundErr instanceof Error ? refundErr.message : String(refundErr),
      reason,
      userId: creditResult.userId,
    })
    return false
  }
}

// Vercel 런타임 설정 — interpret-stream 과 동일한 누락 버그(default 10s
// function timeout 에 걸려 Claude 응답 전 죽음) 방지. clarifier card 한 장
// 더 뽑기 + 후속 질문 모두 Claude 호출이 들어가므로 같은 처리.
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 테이블의 답장은 생각을 먼저 하는 모델이 쓴다: 75초씩 두 번까지 기다리고(table/server.ts), 환불이 돌 틈을 둔다.
export const maxDuration = 180

export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    let creditResult: Awaited<ReturnType<typeof checkAndConsumeCredits>> | null = null
    // Hoisted so the outer catch can pass the same per-turn idempotent refund
    // key. Mirrors interpret-stream/route.ts's turnId-derived refundKey: a turn
    // refunds at most once across every failure path (503 / callClaude throw /
    // outer catch) and across retries of the same idempotency-keyed request.
    let refundKey: string | null = null
    // 새 타로 테이블이 보낸 요청이면 그 부분, 아니면 null(예전 그대로). 아래 catch 에서도 쓴다.
    let table: ReturnType<typeof tableReplyIn> = null

    try {
      const oversized = enforceBodySize(req, 64 * 1024)
      if (oversized) return oversized

      let raw: unknown
      try {
        raw = await req.json()
      } catch {
        return NextResponse.json(
          { error: 'invalid_json_body' },
          { status: HTTP_STATUS.BAD_REQUEST }
        )
      }

      const validated = followupRequestSchema.safeParse(raw)
      if (!validated.success) {
        return NextResponse.json(
          {
            error: 'validation_failed',
            details: validated.error.issues.map((e) => ({
              path: e.path.join('.'),
              message: e.message,
            })),
          },
          { status: HTTP_STATUS.BAD_REQUEST }
        )
      }

      const rawData = validated.data
      table = tableReplyIn(raw)
      // Sanitize every client-supplied free-text field before it gets
      // concatenated into the prompt. Even though the current readingContext
      // template uses markdown (not XML tags), the model still pays attention
      // to `<...>`-shaped sequences and routes elsewhere DO wrap content in
      // tags — so we normalize at the boundary. See src/lib/llm/promptSafety.ts.
      const spreadTitle = sanitizeForXmlTagBoundary(rawData.spreadTitle)
      const originalQuestion = rawData.originalQuestion
        ? sanitizeForXmlTagBoundary(rawData.originalQuestion)
        : undefined
      const overallMessage = rawData.overallMessage
        ? sanitizeForXmlTagBoundary(rawData.overallMessage)
        : undefined
      const cards = rawData.cards.map((c) => ({
        ...c,
        position: sanitizeForXmlTagBoundary(c.position),
        positionKo: c.positionKo ? sanitizeForXmlTagBoundary(c.positionKo) : undefined,
        name: sanitizeForXmlTagBoundary(c.name),
        nameKo: c.nameKo ? sanitizeForXmlTagBoundary(c.nameKo) : undefined,
      }))
      const history = rawData.history
      const question = sanitizeForXmlTagBoundary(rawData.question)
      // 채팅 답 언어 — 후속 질문을 쓴 언어를 따른다(chatReplyLang, owner 2026-12-17). 한글 → 'ko'
      // (KO 규칙·KO 카드 이름), 영어·한국어 외 → 'en' + "그 언어로 답하라", 영어 → 사이트 로케일
      // (로케일 스위치 — 영어 전용 중엔 language 'ko'(zod 기본값 포함)도 'en') 그대로.
      // 후속 질문으로 판단할 수 없으면(ㅠㅠ · ?? · 이모지) 앞 후속 질문 → 처음 리딩 질문 순으로 본다.
      const earlierUserTexts = [
        rawData.originalQuestion,
        ...(history ?? []).filter((t) => t.role === 'user').map((t) => t.content),
      ]
      const reply = chatReplyLang(
        rawData.question,
        enabledLocale(rawData.language, 'ko'),
        earlierUserTexts
      )
      const language = reply.lang

      // 테이블: 이 답과 함께 모델에 가는 말은 모두 본다 — 되묻는 질문에 직접 쓴 답까지. 화면이 말 대신
      // 도움받을 곳을 보여 주도록 헤더로 알린다.
      if (table) {
        const typed = [typedText(rawData.question, table.told), ...earlierUserTexts]
        if (typed.some((text) => careFor(text ?? '') !== null)) {
          const headers = { 'X-Tarot-Safety': '1' }
          return NextResponse.json({ answer: crisisMessage(language) }, { headers })
        }
      }

      // Self-harm / suicidal intent → crisis hotline, before any credit charge.
      // The follow-up turn previously had no crisis check at all, so distress
      // raised on a follow-up slipped straight through to a normal reading.
      if (isSelfHarm(rawData.question)) {
        return NextResponse.json({ answer: crisisMessage(language) })
      }

      // follow-up 도 reading 호출과 동일하게 reading 크레딧 1회 차감. 가격
      // 모델은 "질문 1개 = 1 credit" 으로 단순; 팩 크레딧 자체가 2배라서
      // 사용자 가치는 동일.
      // 새로고침/탭 복제 등으로 같은 messageId 가 재진입하면 차감만 스킵.
      // owner 는 인증된 userId 로 스코프 — IP 로 스코프하면 같은 NAT(회사/CGNAT)
      // 뒤 서로 다른 사용자가 같은 idem-key + 동일 질문/카드로 한 명의 캐시 답변을
      // 과금 없이 받는 교차사용자 free-replay 가 생긴다. realtime/compat 와 동일하게
      // userId 스코프. (requireAuth: true 라 context.userId 는 항상 존재.)
      const ownerKey = `user:${context.userId}`
      // contentTag — 질문+카드 해시. 같은 idempotency-key 를 서로 다른 질문/
      // 클래리파이어로 재사용해 두 번째부터 공짜로 받는 free-replay 차단.
      const contentTag = contentTagFor(
        question,
        cards.map((c) => ({ name: c.name, isReversed: c.isReversed }))
      )
      const scopedIdemKey = idemStore.keyFor(req, ownerKey, contentTag)
      // 원자적 선점 — 동시 요청(더블클릭/탭 복제) 중 하나만 첫 진입으로 차감.
      const claimed = scopedIdemKey ? await idemStore.claim(scopedIdemKey) : true

      // 환불 dedupe 키는 차감 claim 키(scopedIdemKey)와 1:1 이어야 한다.
      // 예전엔 raw 헤더에서만 파생해(contentTag 누락) — 한 x-idempotency-key 를
      // 서로 다른 질문 두 개에 재사용하면 차감은 contentTag 덕에 2번 되는데,
      // 두 실패의 환불은 같은 refundKey 로 dedupe 돼 두 번째 환불이 조용히 스킵,
      // 사용자가 과금된 채 남았다(interpret-stream 이 이미 고친 그 충돌). 헤더가
      // 있으면 contentTag 까지 담은 scopedIdemKey 를 그대로 쓰고(refundCreditsOnce
      // 가 'refund:' prefix 를 붙여 차감 claim 레코드와 안 겹침), 헤더가 없으면
      // contentTag 스코프 키로 폴백해 서로 다른 질문이 다른 키를 갖게 한다.
      refundKey = scopedIdemKey ?? `tarot-followup:${ownerKey}:${contentTag}`

      if (scopedIdemKey && !claimed) {
        logger.info('[tarot/followup] idempotent replay, skip credit consume', { ownerKey })
        creditResult = null
        // 첫 호출에서 캐시한 답이 있으면 Claude 재호출 없이 즉시 반환. 같은
        // 답변을 매번 새로 생성하던 비용/지연/변동 제거. miss(cold start 등)면
        // 아래로 떨어져 정상 재생성.
        const cachedAnswer = scopedIdemKey ? getCachedFollowupAnswer(scopedIdemKey) : null
        if (cachedAnswer !== null) {
          return NextResponse.json({ answer: cachedAnswer })
        }
      } else {
        creditResult = await checkAndConsumeCredits('reading', CREDIT_COSTS.tarotFollowup, {
          apiRoute: 'tarot/followup',
          activityType: 'tarot_followup',
          // 후속질문은 기존 리딩에 턴을 append(appendTarotFollowupTurns) 한다.
          // 부모 readingId 를 활동 링크로 박아 reconciliation 이 "차감됐는데 그
          // 리딩이 없음"을 잡게 한다(요청 body 의 readingId, 차감 전 이미 알려짐).
          activityRef:
            typeof rawData.readingId === 'string' && rawData.readingId
              ? rawData.readingId
              : undefined,
        })
        if (!creditResult.allowed) {
          // 차감 실패 → 선점 해제 후 에러 (재시도가 다시 차감 가능).
          if (scopedIdemKey) await idemStore.release(scopedIdemKey)
          return creditErrorResponse(creditResult, CREDIT_COSTS.tarotFollowup)
        }
      }

      const isKo = language === 'ko'

      const cardList = cards
        .map((c, i) => {
          const name = isKo && c.nameKo ? c.nameKo : c.name
          const pos = isKo && c.positionKo ? c.positionKo : c.position
          return `${i + 1}. [${pos}] ${name}${c.isReversed ? (isKo ? ' (역방향)' : ' (reversed)') : ''}`
        })
        .join('\n')

      const systemPrompt = pickTarotFollowupRules(isKo ? 'ko' : 'en', {
        mirrorUserLanguage: reply.mirrorUserLanguage,
      })

      // 카드·원래 리딩 정보 = 세션 내 안정 컨텍스트 (cached). question_by_question
      // 동작 위해 history는 진짜 multi-turn (priorTurns)으로 전송.
      // 호출자 이름은 cachedUserContext 밖 (userPrompt prefix) 에 둠 —
      // 캐시된 prefix 에 이름이 박히면 유저별로 prompt cache 가 분리되고
      // 이름 변경시 무효화돼서 hit ratio 가 낮아지는 문제.
      const readingContext = isKo
        ? `# 원래 리딩
스프레드: ${spreadTitle}
원래 질문: ${originalQuestion || '-'}

## 펼친 카드
${cardList}
${overallMessage ? `\n## 전체 해석 (참고)\n${overallMessage}` : ''}`
        : `# Original Reading
Spread: ${spreadTitle}
Original Question: ${originalQuestion || '-'}

## Cards on the table
${cardList}
${overallMessage ? `\n## Overall reading (reference)\n${overallMessage}` : ''}`

      // 메인페이지 저장 이름을 DB 에서 직접 조회. creditResult.userId 는
      // checkAndConsumeCredits 에서 인증된 userId.
      const callerName = await getUserDisplayName(creditResult?.userId)
      const callerLine = callerName
        ? isKo
          ? `[호출자] ${callerName} — 한국어로 답할 때 '${callerName}님'으로 정중히 호명.\n\n`
          : `[Caller] ${callerName} — address as 'Hi ${callerName},' naturally.\n\n`
        : ''

      // sanitizePriorTurns rejects forged `system` roles, caps content,
      // and strips `<`/`>` so replayed turns can't smuggle tag-close
      // sequences into the prompt window. See src/lib/llm/promptSafety.ts.
      const priorTurns = sanitizePriorTurns(history || [])
      // 영어·한국어 외 언어 질문이면 질문 앞에 "이 언어로 답하라" 한 줄(그 외엔 '').
      const replyLangLine = replyLanguageTurnLine(reply)
      const userPrompt = isKo
        ? `${callerLine}${replyLangLine}# 후속 질문\n${question}\n\n# 답변`
        : `${callerLine}${replyLangLine}# Follow-up question\n${question}\n\n# Answer`

      if (!isClaudeAvailable()) {
        const refunded = await refundOnLlmFailure(
          creditResult,
          'tarot_llm_unavailable',
          'ANTHROPIC_API_KEY missing',
          refundKey
        )
        return NextResponse.json(
          { error: 'llm_unavailable', ...(table && { refunded }) },
          { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
        )
      }

      const result = await callClaude({
        systemPrompt,
        userPrompt,
        cachedUserContext: readingContext,
        priorTurns,
        // 모델은 비용 정책(SSOT, llm-policy)이 정한다 — tarot.followup = Sonnet 4.5.
        // 답변 깊이·맥락 연결 품질 위해. 1h 캐시로 컨텍스트 토큰 비용 회수.
        feature: 'tarot.followup',
        maxTokens: 700,
        temperature: 0.7,
        timeoutMs: 30000,
        label: 'tarot-followup',
        // 테이블: 규칙 · 지금까지의 리딩 · 모델이 통째로 다르다(table/server.ts).
        ...(table &&
          (await tableReplyCall({
            language,
            today: visitorToday(req, language),
            mirrorUserLanguage: reply.mirrorUserLanguage,
            cards,
            userQuestion: originalQuestion ?? '',
            overall: overallMessage ?? '',
            reply: table,
            said: replyLangLine + question,
          }))),
      })

      const answer = result.text.trim()
      // 빈 답을 답으로 치지 않는다 — 아래 catch 가 크레딧을 돌려주고 화면이 그렇게 말한다.
      if (table && !answer) throw new Error('empty answer')
      // 같은 질문 재진입 시 재사용할 수 있게 캐시 (replay 가 Claude 재호출 안 하도록).
      if (scopedIdemKey) setCachedFollowupAnswer(scopedIdemKey, answer)
      // 차감-기록 안전망 — 첫 과금(claimed)일 때만 서버가 이 리딩에 followup
      // turn 을 직접 append 한다. 클라의 best-effort PATCH(replace)가 유실돼도
      // 유료 후속 대화가 기록에 남는다. PATCH 가 정상이면 같은 내용으로 덮어써
      // 중복되지 않는다. best-effort — 실패해도 답변 응답엔 영향 없음.
      if (claimed && rawData.readingId && creditResult?.userId && answer) {
        await appendTarotFollowupTurns(rawData.readingId, creditResult.userId, [
          { role: 'user', content: question },
          { role: 'assistant', content: answer },
        ])
      } else if (table && rawData.readingId && context.userId) {
        // 테이블: 앞선 시도가 크레딧만 쓰고 답을 못 남겼을 수 있다 — 지금 답을 남긴다(이미 있으면 그대로).
        await appendTarotFollowupTurns(
          rawData.readingId,
          context.userId,
          [
            { role: 'user', content: question },
            { role: 'assistant', content: answer },
          ],
          { unlessAsked: true }
        )
      }
      return NextResponse.json({ answer })
    } catch (err: unknown) {
      // 차감 *후* 발생한 모든 실패 (LLM 호출 throw 포함) 에서 환불.
      // creditResult 가 null 이면 아직 차감 전이라 환불 대상 아님.
      let refunded = false
      if (creditResult) {
        refunded = await refundOnLlmFailure(
          creditResult,
          'tarot_followup_error',
          err instanceof Error ? err.message : String(err),
          refundKey
        )
      }
      captureServerError(err as Error, { route: '/api/tarot/followup' })
      logger.error('Tarot followup error:', err)
      // 클라이언트에는 일반화된 에러만 노출. 원본 err.message 는 위 로그/
      // sentry 에서만 확인 (DB 에러·내부 경로·스택 힌트 누출 방지).
      return NextResponse.json(
        { error: 'followup_failed', ...(table && { refunded }) },
        { status: HTTP_STATUS.SERVER_ERROR }
      )
    }
  },
  {
    ...createPublicStreamGuard({
      route: 'tarot/followup',
      limit: 20,
      windowSeconds: 60,
      // Claude route — deny on Redis outage rather than fail open (cost guard).
      failClosed: true,
    }),
    // 게스트 제거 — 로그인 필수. 비로그인은 401.
    requireAuth: true,
  }
)
