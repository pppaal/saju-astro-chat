/**
 * 상담 한 번의 숫자 한 줄 — COUNSELOR_METRICS=on 일 때만(기본은 꺼짐: 재는 일도 줄도 없다).
 *
 * 구성(COUNSELOR_VARIANT)끼리 비용과 시간을 견주려고 둔다. 질문, 답, 이름, 날짜, 태어난 자료, 사용자 · 세션 · 턴의
 * 식별자는 싣지 않는다: 줄의 칸은 숫자이거나 정해진 낱말뿐이고(Closed), 답은 글자 수만 센다. 답을 바꾸거나 모델을 더
 * 부르지 않으며, 재다가 실패해도 상담은 그대로 간다.
 */
import { counselorPlan, type CounselorVariant } from '@/lib/config/counselorVariant'
import { HIGHEST_PRICING, pricingFor } from '@/lib/config/llm-policy'
import type { ClaudeCallObserver, ClaudeStreamReport } from '@/lib/llm/claude'
import type { StreamSettled } from '@/lib/llm/claudeSSE'
import { logger } from '@/lib/logger'

export const TURN_METRICS_MESSAGE = '[counselor] turn metrics'

/** 단가표가 아는 모델 이름. 모르는 이름은 'other', 모델을 부르지 않았으면 'none'. */
type ModelName = `claude-${string}` | 'other' | 'none'
/**
 * answered 끝까지 간 답 · cut 도중에 끊긴 답 · empty 빈 답 · failed 답이 나가기 전의 실패 · notice 답 대신 나간 안내 ·
 * replay 이미 쓴 답을 다시 보여 줌(모델을 부르지 않는다).
 */
type Outcome = 'answered' | 'cut' | 'empty' | 'failed' | 'notice' | 'replay'

/** 아무 글이나 들어갈 수 있는 칸은 컴파일되지 않는다. */
type Closed<T> = { [K in keyof T]: string extends T[K] ? never : T[K] }

export interface TurnMetrics {
  kind: 'destiny' | 'couple'
  variant: CounselorVariant
  lang: 'ko' | 'en'
  outcome: Outcome
  requestedModel: ModelName
  servedModel: ModelName
  /** 거절된 요청을 API 가 다른 모델로 답했는가. */
  fallback: 0 | 1
  /** 토큰과 값은 이 턴의 모든 호출을 더한 것. */
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** 생각에 쓴 토큰(outputTokens 안에 들어 있다) — API 가 알려 줄 때만. */
  thinkingTokens?: number
  usdMicro: number
  /** 보낸 요청의 수. 그 안에 다시 보낸 것과 이어쓰기가 들어 있다. */
  calls: number
  retries: number
  continuations: number
  /** 나온 토큰을 모르는 요청(거절됐거나 도중에 끊겼다) — 0 이 아니면 위의 토큰은 실제보다 적을 수 있다. */
  uncountedCalls: number
  /** 시각은 모두 요청이 라우트에 들어온 때부터, chartMs 만 표를 만드는 데 걸린 시간. */
  chartMs?: number
  modelStartMs?: number
  firstTextMs?: number
  totalMs: number
  /** 보이는 답의 글자 수(이어 물을 질문 목록은 뺀다). */
  answerChars: number
  crisisNotice: 0 | 1
  missingTables: number
}

const whole = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0
const modelName = (id: string): ModelName =>
  pricingFor(id) === HIGHEST_PRICING ? 'other' : (id as `claude-${string}`)

type Env = Record<string, string | undefined>
type Close = 'crisis' | 'refused' | 'replay' | 'failed'
const CLOSED_AS: Record<Close, Outcome> = {
  crisis: 'notice',
  refused: 'notice',
  replay: 'replay',
  failed: 'failed',
}

export interface TurnMeter {
  /** 검사를 지나 상담 한 번이 되었다 — 이 뒤에 끝난 것만 한 줄이 된다. */
  turn(lang: 'ko' | 'en'): void
  /** 표를 만들기 시작했다. 돌려받은 함수를 다 만든 때에 부른다. */
  chart(): () => void
  missing(tables: number): void
  /** 모델을 부르지 않고 끝났다. */
  close(as: Close): void
  /** streamClaudeAsSSE 에 그대로 펼쳐 넣는다. */
  stream: {
    observer: Required<ClaudeCallObserver>
    onFirstText: () => void
    onSettled: (end: StreamSettled) => void
  }
}

/** 요청이 들어오자마자 부른다. 꺼져 있으면 null. */
export function startTurnMeter(
  kind: TurnMetrics['kind'],
  env: Env = process.env,
  clock: () => number = () => performance.now()
): TurnMeter | null {
  if ((env.COUNSELOR_METRICS ?? '').trim().toLowerCase() !== 'on') return null
  const startedAt = clock()
  const since = () => whole(clock() - startedAt)
  const sum = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0 }
  const count = { calls: 0, retries: 0, continuations: 0, known: 0 }
  const at: Pick<TurnMetrics, 'chartMs' | 'modelStartMs' | 'firstTextMs'> = {}
  let lang: TurnMetrics['lang'] | undefined
  let models: Pick<TurnMetrics, 'requestedModel' | 'servedModel'> = {
    requestedModel: 'none',
    servedModel: 'none',
  }
  let fallback: 0 | 1 = 0
  let thinkingTokens: number | undefined
  let missingTables = 0
  let written = false

  const write = (outcome: Outcome, answerChars = 0, crisisNotice: 0 | 1 = 0) => {
    if (written || !lang) return
    written = true
    try {
      const line: Closed<TurnMetrics> = {
        kind,
        variant: counselorPlan(env).variant,
        lang,
        outcome,
        ...models,
        fallback,
        inputTokens: sum.input,
        outputTokens: sum.output,
        cacheReadTokens: sum.cacheRead,
        cacheWriteTokens: sum.cacheWrite,
        ...(thinkingTokens === undefined ? {} : { thinkingTokens }),
        usdMicro: whole(sum.usd * 1_000_000),
        calls: count.calls,
        retries: count.retries,
        continuations: count.continuations,
        uncountedCalls: count.calls - count.known,
        ...at,
        totalMs: since(),
        answerChars,
        crisisNotice,
        missingTables,
      }
      logger.info(TURN_METRICS_MESSAGE, line)
    } catch {
      /* 재는 일이 상담을 멈추지 않게 */
    }
  }

  const onFinished = (report: ClaudeStreamReport) => {
    models = {
      requestedModel: modelName(report.requestedModel),
      servedModel: modelName(report.servedModel),
    }
    if (report.fallback) fallback = 1
    const { usage } = report
    if (report.complete) count.known += 1
    sum.input += whole(usage.inputTokens)
    sum.output += whole(usage.outputTokens)
    sum.cacheRead += whole(usage.cacheReadTokens)
    sum.cacheWrite += whole(usage.cacheWriteTokens)
    sum.usd += typeof usage.usd === 'number' ? usage.usd : 0
    if (usage.thinkingTokens !== undefined)
      thinkingTokens = (thinkingTokens ?? 0) + whole(usage.thinkingTokens)
  }

  return {
    turn(as) {
      lang = as
    },
    chart() {
      const from = clock()
      return () => {
        at.chartMs = whole(clock() - from)
      }
    },
    missing(tables) {
      missingTables = whole(tables)
    },
    close(as) {
      write(CLOSED_AS[as], 0, as === 'crisis' ? 1 : 0)
    },
    stream: {
      observer: {
        onRequest(why, model) {
          count.calls += 1
          models = { ...models, requestedModel: modelName(model) }
          if (why === 'retry') count.retries += 1
          if (why === 'continuation') count.continuations += 1
          at.modelStartMs ??= since()
        },
        onFinished,
      },
      onFirstText() {
        at.firstTextMs ??= since()
      },
      onSettled({ text, end }) {
        const [answer, followUps] = text.split('||FOLLOWUP||')
        const chars = answer.trim().length
        if (!chars) return write(end === 'error' ? 'failed' : 'empty')
        // 이어 물을 질문 목록만 잘렸으면 답은 온전하다(counselorReplayCache 의 isCutOff 와 같은 뜻).
        write(end === 'complete' || followUps !== undefined ? 'answered' : 'cut', chars)
      },
    },
  }
}
