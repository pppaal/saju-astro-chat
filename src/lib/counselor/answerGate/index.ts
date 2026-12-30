/**
 * 상담 라우트가 부르는 한 곳 — 스위치(COUNSELOR_CHECK)와 답의 언어를 보고 문을 만든다.
 *
 * 문은 모델을 부른 뒤에 만들어진다(claudeSSE 의 `gate`). 자료도 그때 읽기 시작하므로 모델에게 보내는 요청은 늦어지지
 * 않고, 모델이 생각하는 동안 준비가 끝난다. 로그에는 수와 종류만 남는다.
 */
import { counselorCheck, type CounselorCheck } from '@/lib/config/counselorCheck'
import { answerChecker, oneFacts } from '@/lib/counselor/answerCheck'
import type { AnswerFacts, AnswerLang } from '@/lib/counselor/answerCheck'
import { loadRawPerson } from '@/lib/destiny/rawTables/load'
import { logger } from '@/lib/logger'
import { answerGate, type AnswerTally, type Rewrite } from './gate'
import { REWRITE_LIMIT_MS, rewriteBy } from './rewrite'

export type { AnswerTally } from './gate'

/** 한 사람 상담의 자료 — 표를 만든 것과 같은 사람, 같은 때. 두 사람은 coupleSheetStore 의 coupleAnswerFacts. */
export const oneAnswerFacts = async (
  ...args: Parameters<typeof loadRawPerson>
): Promise<AnswerFacts> => oneFacts(await loadRawPerson(...args))

export interface AnswerCheckInput {
  counselor: 'one' | 'couple'
  /** 답이 실제로 쓰일 언어. 한국어도 영어도 아니면 null — 맞춰 보지 않는다. */
  lang: AnswerLang | null
  /** 앞의 대화와 이번 물음(마지막). */
  talk: readonly string[]
  /** 답을 멈추는 시각(streamLimits 의 deadlineAt). */
  deadlineAt?: number
  facts: () => Promise<AnswerFacts | null>
  mode?: CounselorCheck
  rewrite?: Rewrite
}

export const logTally = (counselor: 'one' | 'couple', tally: AnswerTally) =>
  logger.info('[counselor-check]', { counselor, ...tally })

/** 답의 흐름에 끼울 문. undefined = 맞춰 보지 않는다. */
export function answerCheckGate({
  counselor,
  lang,
  talk,
  deadlineAt,
  facts,
  mode = counselorCheck(),
  rewrite,
}: AnswerCheckInput): ((source: ReadableStream<string>) => ReadableStream<string>) | undefined {
  if (mode === 'off' || !lang) return undefined
  return (source) =>
    answerGate(source, {
      mode,
      check: (async () => {
        const known = await facts()
        return known && answerChecker(lang, known, talk)
      })(),
      rewrite: rewrite ?? rewriteBy(lang),
      rewriteUntil: deadlineAt === undefined ? undefined : deadlineAt - REWRITE_LIMIT_MS,
      onDone: (tally) => logTally(counselor, tally),
    })
}
