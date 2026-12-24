/**
 * POST /api/year-report — 2027 丁未(Fire Goat) 신년 리포트 1회 구매·생성.
 *
 * 판매 플래그(YEAR_REPORT_2027, 기본 켜짐) 를 off 로 끄면 → 무조건 404(미들웨어보다 먼저). 이미 산 리포트 보기·환불
 * 정리는 플래그와 무관하다(/year-report/[id] · /api/cron/year-report-settle).
 * 보호: withApiMiddleware(CSRF · 로그인 필수 · 사용자 rate limit, Redis 장애 시 fail-closed ·
 * 본문 8KB) + zod 검증.
 *
 * 돈 흐름(운명 상담사 realtime 과 같은 순서 — claim 먼저, 차감은 원자적, 실패 시 환불 + 해제):
 *   0) 같은 사용자의 같은 출생 입력으로 완성된 2027 리포트가 있으면 → 그 id 를 돌려준다(과금 0).
 *   1) x-idempotency-key(필수) 를 (사용자 + 입력 태그)로 scope 해 claim() — create-as-lock.
 *      선점 실패(같은 키 재시도) → 그 키의 리포트 id, 없으면 같은 입력의 진행 중 리포트 id 를
 *      돌려준다(과금 0). 둘 다 없으면 409(클라는 키를 버리고 새 키로 다시 누른다).
 *   2) 선점 성공이어도 같은 키의 행이 이미 있으면(6h claim 만료 뒤 재시도) → 그 id(과금 0).
 *      같은 입력으로 다른 키가 생성 중이면 → 그 id(과금 0).
 *   3) 잔액 프리체크(402) → 엔진 사실 계산(실패해도 과금 전) → 행 생성(pending) →
 *      consumeCredits(트랜잭션 원자 차감) → generating.
 *      행 생성이 입력 잠금이다: (userId, year, inputHash) 부분 unique 라 다른 탭·다른 키가 같은
 *      입력으로 동시에 들어와도 두 번째 createPending 은 P2002 → 첫 시도 id 를 돌려준다(과금 0).
 *   4) Claude 스트리밍(SSE, 사용자가 진행을 본다). 엔진 달력(calendarModel — 과금 전에 계산)의 ref
 *      마다 모델이 글을 붙인 JSON 한 개(reportSchema v3)를 쓴다. 끝나면 judgeYearReportDraft 가
 *      판정한다: 필드마다 결정론 검사(쉬운 말 · 그 ref 의 엔진 날짜만 · 결 · 길이 · 겁주기/조언 …)를
 *      하고, 걸린 필드만 템플릿으로 바꿔 v3 봉투({v:3, schemaVersion, cross, calendar, text, …})로
 *      저장(completed). JSON 이 아니거나 걸린 필드가 많으면 한 번 다시 쓰게 하고(비스트리밍), 다시
 *      쓴 초안은 언제나 저장한다(그래도 JSON 이 아니면 글 전체가 템플릿 — 엔진 달력은 그대로).
 *      다시 쓰기 호출 자체가 실패하면(오류 · 시간 초과 · 잘림) 실패 + 환불.
 *      연결이 끊겨도 끝까지 생성해 저장한다(keepGeneratingOnDisconnect).
 *   5) 어느 단계든 차감 뒤 실패(빈 응답 · 잘린 응답 · 저장 실패 · 스트림 전 예외 · generating 전이
 *      실패) → refundCreditsOnce(키 = 행 id) 한 번 + 행 failed(키 해제) + claim release.
 *      consumeCredits 가 던지면 원장(CONSUME activityRef = 행 id)을 읽어 차감됐으면 한 번 환불하고,
 *      아니면(또는 못 읽으면) 행을 pending 으로 남겨 정리가 15분 뒤 원장을 다시 보게 한다.
 *      서버 함수가 생성 도중 죽은 시도는 settleStaleYearReports(크론 · 보기 페이지 · 다음 요청)가
 *      같은 방식으로 정리한다(pending 으로 남은 시도도 원장에 차감이 있으면 환불).
 *
 * 새 리포트(TWO_REPORTS 켜짐): 위의 순서와 조건은 그대로이고 4)만 다르다 — 글을 모델이 쓰지 않고
 * 표에서 뽑는다(prepareYearly). 사실 계산은 3)에서 차감 전에 끝나고, 차감 뒤에는 저장까지 이 요청
 * 안에서 끝나 JSON { reportId, status: 'completed', charged: true } 로 답한다. 모델 키는 보지 않는다.
 *
 * 그 위에 YEAR_AI 까지 켜지면 4)를 강한 AI 가 쓴다(writeYearly). 표 리포트는 차감 전에 완성해 두고, 글이
 * 검사를 통과하지 못하거나 오지 않으면(거절 · 잘림 · 시간 초과 · 오류) 그 표 리포트를 저장한다 — 다시
 * 쓰기 한 번도 같은 행 · 같은 요청 안이라 차감은 한 번뿐이고, 환불은 저장이 안 될 때만 keep() 이 한다.
 * 초안은 브라우저로 나가지 않는다. 만 19세 미만 · 나이를 모를 때 · 모델 키가 없을 때는 표 리포트다.
 *
 * 응답: 새로 생성하면 SSE(`data: {content, done}`) + 헤더 X-Year-Report-Id. 과금 없이 기존 리포트를
 * 돌려줄 땐 JSON { reportId, status, charged: false }.
 */
import { NextRequest, NextResponse } from 'next/server'
import { withApiMiddleware, createAuthenticatedGuard, type ApiContext } from '@/lib/api/middleware'
import { createIdempotencyStore, idemContentTag } from '@/lib/api/idempotency'
import { isAdminUser } from '@/lib/auth/admin'
import { canUseCredits, consumeCredits } from '@/lib/credits/creditService'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { callClaude, isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { enabledLocale } from '@/i18n/localeSwitch'
import {
  isYearReportEnabled,
  YEAR_REPORT_PRICE_CREDITS,
  YEAR_REPORT_TARGET_YEAR,
} from '@/lib/destiny/yearReport/config'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { formatYearReportFacts } from '@/lib/destiny/yearReport/format'
import { buildCrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { formatYearCalendarForWriter } from '@/lib/destiny/yearReport/calendarFormat'
import {
  judgeYearReportDraft,
  type YearReportDraftVerdict,
  type YearReportOutputContext,
} from '@/lib/destiny/yearReport/reportSchema'
import {
  normalizeYearReportInput,
  yearlyRequestSchema,
  yearReportRequestSchema,
  type NormalizedYearReportInput,
  type YearlyRequest,
} from '@/lib/destiny/yearReport/input'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import {
  createPending,
  deletePending,
  findByIdempotencyKey,
  findChargedCredits,
  findCompletedForInput,
  findInFlightForInput,
  hashIdempotencyKey,
  markCompleted,
  markGenerating,
} from '@/lib/destiny/yearReport/store'
import {
  failYearReportAttempt,
  settleStaleYearReports,
  YEAR_REPORT_API_ROUTE,
  type YearReportFailReason,
} from '@/lib/destiny/yearReport/service'
import {
  buildYearReportSystemPrompt,
  buildYearReportUserPrompt,
} from '@/lib/prompts/yearReportPrompt'
import { prepareYearly } from './prepareYearly'
import { streamYearly } from './writeYearly'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 엔진 ref 마다 글을 붙인 JSON 한 편 스트리밍 + (검사에 걸리면) 비스트리밍 재작성 1회 여유. 이보다 오래 걸려 함수가
// 죽으면 콜백이 돌지 않으므로 settleStaleYearReports(15분 뒤, 크론·보기 페이지)가 실패 처리·환불한다.
export const maxDuration = 300

// 키 scope = 라우트 + 사용자 + 헤더 키 + 입력 태그 → 같은 키를 다른 출생 입력에 재사용해 공짜로
// 받는 free-replay 를 막는다.
const idemStore = createIdempotencyStore('year-report')

const RATE_LIMIT_PER_MIN = 6
/** 검사에 걸린 초안을 다시 쓰는 비스트리밍 호출 한도(ms). */
const RETRY_TIMEOUT_MS = 150_000
/**
 * 요청 시작부터 쓸 수 있는 시간(ms) — maxDuration(300초)보다 조금 짧게 잡아 저장할 틈을 남긴다.
 * 다시 쓰기는 남은 시간 안에서만 하고(그때 abort), 남은 시간이 RETRY_MIN_MS 보다 짧으면 다시 쓰지
 * 않고 첫 초안을 걸린 필드만 템플릿으로 바꿔 저장한다(함수가 다시 쓰기 도중 죽어 15분 정리를
 * 기다리게 하지 않는다). 그 첫 초안이 JSON 이 아니면 저장하지 않고 실패 + 환불한다.
 */
const REQUEST_BUDGET_MS = 280_000
const RETRY_MIN_MS = 30_000

type Json = Record<string, unknown>
const json = (body: Json, status = 200) => NextResponse.json(body, { status })

/** 지금 리포트(스트리밍)의 사실 · 달력 · 글쓴이 브리프. null = 점성 절반이 빠졌다(팔지 않는다). */
async function prepareCalendar(input: NormalizedYearReportInput, lang: 'en' | 'ko', now: Date) {
  const facts = await buildYearReportFacts(input.factsInput, {
    now,
    targetYear: YEAR_REPORT_TARGET_YEAR,
  })
  if (facts.degraded) return null
  // 두 시계 한 줄(사주 달 × 하늘) — 순수 계산, 역시 과금 전. 글쓴이 사실과 저장 봉투가 같은 값을 쓴다.
  const cross = buildCrossTimeline(facts)
  const factsText = formatYearReportFacts(facts, lang, cross)
  // 엔진 달력(구간 · your call · 표시한 날 · 14달) — 순수 계산, 과금 전. 글쓴이 브리프 · 검사 · 저장 봉투가 같은 값.
  const calendar = buildYearCalendar(cross, facts, cross.datesTz, now)
  return { cross, factsText, calendar, calendarText: formatYearCalendarForWriter(calendar, lang) }
}

async function handler(req: NextRequest, context: ApiContext): Promise<Response> {
  const userId = context.userId
  if (!userId) return json({ error: 'not_authenticated' }, 401)
  const now = new Date()

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }
  const newReport = twoReportsEnabled()
  const parsed = (newReport ? yearlyRequestSchema : yearReportRequestSchema).safeParse(raw)
  if (!parsed.success) {
    return json(
      {
        error: 'validation_failed',
        details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      422
    )
  }
  const lang = enabledLocale(context.locale)
  const { birth, userTimezone, answer }: YearlyRequest = parsed.data
  const input = normalizeYearReportInput(birth, userTimezone, YEAR_REPORT_TARGET_YEAR)

  // 0) 이미 산 리포트 — 다시 과금하지 않는다.
  const done = await findCompletedForInput(userId, YEAR_REPORT_TARGET_YEAR, input.inputHash)
  if (done) return json({ reportId: done.id, status: 'completed', charged: false })

  // 1) 멱등 키 선점.
  const scopedKey = idemStore.keyFor(req, `user:${userId}`, idemContentTag(input.inputHash))
  if (!scopedKey) return json({ error: 'idempotency_key_required' }, 400)
  const keyHash = hashIdempotencyKey(scopedKey)
  const claimed = await idemStore.claim(scopedKey)
  if (!claimed) {
    const prior = await findByIdempotencyKey(keyHash)
    if (prior) {
      return json({ reportId: prior.id, status: prior.status, charged: false, replay: true })
    }
    // 그 키의 행이 없다 — 첫 요청이 아직 행을 만들기 전이거나, 그 시도가 정리돼 키가 풀렸다
    // (claim 은 6h 남는다). 같은 입력의 진행 중 리포트가 있으면 그걸 돌려준다.
    const live = await findInFlightForInput(userId, YEAR_REPORT_TARGET_YEAR, input.inputHash)
    if (live) return json({ reportId: live.id, status: live.status, charged: false })
    // 잠시 뒤 다시 — 클라는 이 키를 버리고 새 키로 시도한다(입력 잠금이 이중 차감을 막는다).
    return json({ error: 'in_progress' }, 409)
  }

  // 여기부터 선점 소유. 차감까지 가지 않는 모든 길은 release 한다.
  let reportId: string | null = null
  let charged = 0
  try {
    // 2) 선점은 새로 됐지만 같은 키의 행이 이미 있다(6h claim 만료 뒤 같은 키 재시도) → 그 리포트.
    const prior = await findByIdempotencyKey(keyHash)
    if (prior) {
      return json({ reportId: prior.id, status: prior.status, charged: false, replay: true })
    }
    // 같은 입력으로 다른 키가 생성 중(새 탭 등) → 그 리포트를 기다리게 한다. 오래 멈춘 시도는 먼저 정리.
    await settleStaleYearReports(now, { userId, limit: 5 })
    const inflight = await findInFlightForInput(userId, YEAR_REPORT_TARGET_YEAR, input.inputHash)
    if (inflight) {
      await idemStore.release(scopedKey)
      return json({ reportId: inflight.id, status: inflight.status, charged: false })
    }

    // 모델 키가 없으면(설정 누락) 차감 전에 멈춘다.
    if (!newReport && !isClaudeAvailable()) {
      await idemStore.release(scopedKey)
      return json({ error: 'service_unavailable' }, 503)
    }

    // 3a) 잔액 프리체크 — 402 면 클라(apiFetch)가 크레딧 모달을 띄운다.
    const credit = await canUseCredits(userId, 'reading', YEAR_REPORT_PRICE_CREDITS)
    if (!credit.allowed) {
      await idemStore.release(scopedKey)
      return json(
        {
          error: 'insufficient_credits',
          required: YEAR_REPORT_PRICE_CREDITS,
          remaining: credit.remaining ?? 0,
        },
        402
      )
    }

    // 3b) 엔진 사실 — 과금 전에 계산해 엔진 실패가 돈을 건드리지 않게.
    const prepared = newReport
      ? await prepareYearly(input, {
          answer: answer ?? 'unsaid',
          year: YEAR_REPORT_TARGET_YEAR,
          now,
          lang,
          isOwner: () => isAdminUser(userId, context.session?.user?.email),
        })
      : await prepareCalendar(input, lang, now)
    if (!prepared) {
      // 점성 절반이 빠진 리포트를 유료로 팔지 않는다.
      await idemStore.release(scopedKey)
      return json({ error: 'engine_unavailable' }, 503)
    }

    // 3c) 행 생성 — idempotencyKey unique + 입력 잠금(부분 unique)이 DB 잠금.
    const created = await createPending({
      userId,
      year: YEAR_REPORT_TARGET_YEAR,
      inputHash: input.inputHash,
      locale: lang,
      birthSnapshot: input.snapshot,
      idempotencyKeyHash: keyHash,
    })
    if ('duplicate' in created) {
      const dup = await findByIdempotencyKey(keyHash)
      if (dup) return json({ reportId: dup.id, status: dup.status, charged: false, replay: true })
      // 같은 입력의 살아 있는 행(다른 탭·다른 키가 먼저 만들었다) — 이 요청은 차감하지 않는다.
      await idemStore.release(scopedKey)
      // 진행 중을 먼저 읽는다 — 두 조회 사이에 막 완성돼도 뒤의 조회가 찾는다.
      const live =
        (await findInFlightForInput(userId, YEAR_REPORT_TARGET_YEAR, input.inputHash)) ??
        (await findCompletedForInput(userId, YEAR_REPORT_TARGET_YEAR, input.inputHash))
      if (live) return json({ reportId: live.id, status: live.status, charged: false })
      return json({ error: 'in_progress' }, 409)
    }
    const rid = created.record.id
    reportId = rid

    // 3d) 차감 — 트랜잭션 원자 차감(기존 함수). 잔액 부족이면 행을 지우고 해제.
    let consumed: { success: boolean }
    try {
      consumed = await consumeCredits(userId, 'reading', YEAR_REPORT_PRICE_CREDITS, {
        apiRoute: 'year-report',
        activityRef: rid,
      })
    } catch (err) {
      logger.warn('[year-report] credit deduction error', {
        reportId: rid,
        err: err instanceof Error ? err.message : String(err),
      })
      // 차감이 커밋된 뒤 응답만 잃었을 수 있다 — 원장(CONSUME activityRef = 행 id)을 읽어 확인한다.
      //  - 차감됨 → 그만큼 한 번 환불(행 failed · 환불 잠금).
      //  - 차감 없음 · 확인 못 함 → 행을 pending 으로 남긴다. 0 으로 읽혀도 COMMIT 이 아직 닿는 중일
      //    수 있어 지우지 않는다(지우면 늦게 닿은 차감을 아무도 못 찾는다). 오래된 시도 정리(15분)가
      //    원장을 다시 보고 차감이 있으면 환불, 없으면 failed 로 닫는다.
      let ledgerCharged: number | null = null
      try {
        ledgerCharged = await findChargedCredits(userId, rid)
      } catch (e) {
        logger.warn('[year-report] ledger check after a deduction error failed', {
          reportId: rid,
          err: e instanceof Error ? e.message : String(e),
        })
      }
      if (ledgerCharged && ledgerCharged > 0) {
        await failYearReportAttempt(
          { id: rid, userId, charged: ledgerCharged },
          'charge_error',
          new Date()
        )
      }
      await idemStore.release(scopedKey)
      return json({ error: 'charge_failed' }, 503)
    }
    if (!consumed.success) {
      await deletePending(rid).catch(() => {})
      await idemStore.release(scopedKey)
      return json(
        { error: 'insufficient_credits', required: YEAR_REPORT_PRICE_CREDITS, remaining: 0 },
        402
      )
    }
    charged = YEAR_REPORT_PRICE_CREDITS
    // 상태를 못 옮기면(행이 pending 이 아니다) 생성하지 않고 환불 길(아래 catch)로 간다.
    if (!(await markGenerating(rid, charged))) throw new Error('mark_generating_failed')

    // 차감 뒤 실패의 단일 출구 — 환불 1회 + failed + claim 해제.
    const fail = async (reason: YearReportFailReason) => {
      await failYearReportAttempt({ id: rid, userId, charged }, reason, new Date())
      await idemStore.release(scopedKey)
    }

    /** 완성본 저장 — DB 오류면 한 번 더, 그래도 안 되면 실패 + 환불. false = 읽을 리포트가 없다. */
    const keep = async (text: string): Promise<boolean> => {
      try {
        const ok = await markCompleted(rid, text, new Date())
        if (!ok) logger.warn('[year-report] completed after the attempt was settled', { rid })
        return ok
      } catch (err) {
        logger.warn('[year-report] persist failed — retrying once', {
          reportId: rid,
          err: err instanceof Error ? err.message : String(err),
        })
        try {
          if (await markCompleted(rid, text, new Date())) return true
          // 첫 저장이 실은 커밋됐으면 완성본이 있다. 정리가 먼저 닫았으면 읽을 리포트가 없다.
          return (await findByIdempotencyKey(keyHash).catch(() => null))?.status === 'completed'
        } catch {
          await fail('persist_failed')
          return false
        }
      }
    }

    // 4) 새 리포트 — 표에서 글을 뽑아 바로 저장한다. 글 뽑기가 던지면 아래 catch 가 환불한다.
    if (typeof prepared === 'function') {
      if (await keep(prepared())) return json({ reportId: rid, status: 'completed', charged: true })
      return json({ error: 'year_report_failed' }, 500)
    }
    // 4) 새 리포트를 AI 가 쓴다 — 언제나 저장할 것이 있다(검사한 글 또는 미리 만든 표 리포트).
    if ('sheet' in prepared) {
      return await streamYearly({
        job: prepared,
        reportId: rid,
        startedAt: now.getTime(),
        signal: req.signal,
        keep,
      })
    }

    const { cross, factsText, calendar, calendarText } = prepared
    const systemPrompt = buildYearReportSystemPrompt(lang)
    const userPrompt = buildYearReportUserPrompt(factsText, calendarText, lang)
    const checkCtx: YearReportOutputContext = { lang, cross, calendar }
    type StoreVerdict = Extract<YearReportDraftVerdict, { kind: 'store' }>

    /** 검사에 걸린 초안 → 한 번 다시 쓰기(비스트리밍). 저장할 판정, 호출이 실패하면 null. */
    const rewrite = async (draft: string, instruction: string): Promise<StoreVerdict | null> => {
      const left = now.getTime() + REQUEST_BUDGET_MS - Date.now()
      if (left < RETRY_MIN_MS) {
        // 다시 쓸 시간이 없다 — 첫 초안을 그대로 판정해 걸린 필드만 템플릿으로 저장한다.
        const asIs = judgeYearReportDraft(draft, checkCtx, { final: true })
        if (asIs.kind !== 'store' || asIs.format === 'template') {
          // 첫 초안에 쓸 모델 글이 없다(JSON 이 아니거나, 빈 객체 · 다른 키로 감싼 JSON 처럼 남는 필드가
          // 하나도 없다) — 글 전체가 템플릿인 리포트를 새로 만들지 않는다. 다시 쓰기 호출이 실패한 것과
          // 같게 실패 + 환불(이 시간 조건이 생기기 전과 같은 결과).
          logger.warn('[year-report] no time left to rewrite an unusable draft — failing', {
            reportId: rid,
            leftMs: left,
            ...(asIs.kind === 'store' ? asIs.summary : {}),
          })
          return null
        }
        logger.warn('[year-report] no time left to rewrite — storing the checked draft', {
          reportId: rid,
          leftMs: left,
        })
        return asIs
      }
      // 다시 쓰기는 남은 시간 안에서 끝나야 한다. timeoutMs 는 정책 바닥(year.report 90초)으로 올려지고
      // 상태 코드 재시도는 새 타임아웃을 받으므로, 남은 시간에 abort 하는 신호로 직접 묶는다.
      const budget = Math.min(RETRY_TIMEOUT_MS, left)
      const deadline = new AbortController()
      const timer = setTimeout(() => deadline.abort(), budget)
      try {
        const r = await callClaude({
          feature: 'year.report',
          label: 'year.report.retry',
          systemPrompt,
          priorTurns: [
            { role: 'user', content: userPrompt },
            { role: 'assistant', content: draft },
          ],
          userPrompt: instruction,
          maxTokens: 8000,
          timeoutMs: budget,
          abortSignal: deadline.signal,
          retryOnTransportError: false,
        })
        if (r.stopReason === 'max_tokens') return null
        // 다시 쓴 초안은 언제나 저장한다(걸린 필드는 템플릿, JSON 이 아니면 글 전체가 템플릿).
        const again = judgeYearReportDraft(r.text.trim(), checkCtx, { final: true })
        logger.info('[year-report] rewrite checked', {
          reportId: rid,
          ok: again.kind === 'store',
          ...(again.kind === 'store' ? { format: again.format } : {}),
          ...again.summary,
        })
        return again.kind === 'store' ? again : null
      } catch (err) {
        logger.warn('[year-report] rewrite failed', {
          reportId: rid,
          timedOut: deadline.signal.aborted,
          err: err instanceof Error ? err.message : String(err),
        })
        return null
      } finally {
        clearTimeout(timer)
      }
    }

    // 4) 스트리밍 생성.
    return await streamClaudeAsSSE({
      feature: 'year.report',
      label: 'year.report',
      systemPrompt,
      userPrompt,
      maxTokens: 8000,
      enableContinuation: true,
      // 사용자가 탭을 닫아도 끝까지 써서 저장한다 — 보기 페이지가 완성본을 보여 준다.
      abortSignal: req.signal,
      keepGeneratingOnDisconnect: true,
      onComplete: async (full, meta) => {
        if (meta?.incomplete) {
          // 잘린 리포트는 값을 받은 완성본이 아니다 — 환불하고 다시 시도하게 한다.
          await fail('incomplete')
          return
        }
        const draft = full.trim()
        const verdict = judgeYearReportDraft(draft, checkCtx)
        let stored: StoreVerdict
        if (verdict.kind === 'retry') {
          // JSON 이 아니거나 걸린 필드가 많다 — 템플릿으로 메우기보다 한 번 다시 쓴다.
          logger.warn('[year-report] draft failed the check — rewriting once', {
            reportId: rid,
            ...verdict.summary,
          })
          const fixed = await rewrite(draft, verdict.instruction)
          if (!fixed) {
            await fail('facts_check_failed')
            return
          }
          stored = fixed
        } else {
          stored = verdict
          if (Object.keys(verdict.summary).length)
            logger.info('[year-report] draft notes', { reportId: rid, ...verdict.summary })
        }
        if (stored.format === 'template') {
          // 다시 쓴 초안도 쓸 글이 없었다(JSON 이 아니거나 남는 필드가 없다) — 엔진 달력 + 템플릿 글로
          // 저장한다(산 사람이 빈손이 되지 않게 — 오너 결정).
          logger.warn('[year-report] stored template text (no usable model JSON)', {
            reportId: rid,
          })
        } else if (stored.fallbacks.length) {
          logger.info('[year-report] stored with template fields', {
            reportId: rid,
            fallbackFields: stored.fallbacks.length,
          })
        }
        await keep(stored.content)
      },
      // 빈 응답·즉시 오류 — 아무것도 못 받았으니 환불.
      onFailure: () => fail('empty_or_error'),
      additionalHeaders: { 'X-Year-Report-Id': rid },
    })
  } catch (err) {
    logger.error('[year-report] request failed', {
      reportId,
      charged,
      err: err instanceof Error ? err.message : String(err),
    })
    if (reportId && charged > 0) {
      await failYearReportAttempt({ id: reportId, userId, charged }, 'prestream_error', now)
    } else if (reportId) {
      await deletePending(reportId).catch(() => {})
    }
    await idemStore.release(scopedKey)
    return json({ error: 'year_report_failed' }, 500)
  }
}

const guarded = withApiMiddleware(handler, {
  ...createAuthenticatedGuard({
    route: YEAR_REPORT_API_ROUTE,
    limit: RATE_LIMIT_PER_MIN,
    windowSeconds: 60,
    // Claude 장문 라우트 — Redis 장애가 Anthropic 비용 구멍이 되지 않게 막는다.
    failClosed: true,
  }),
  maxBodyBytes: 8 * 1024,
})

export async function POST(req: NextRequest): Promise<Response> {
  // 판매 플래그 꺼짐 = 이 라우트는 없다(인증·CSRF 보다 먼저, 존재 자체를 숨긴다).
  if (!isYearReportEnabled()) return json({ error: 'not_found' }, 404)
  return guarded(req)
}
