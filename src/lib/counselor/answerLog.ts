/**
 * 상담 답 하나에 서버 로그 한 줄('[counselor-answer]') — 무엇을 가지고 썼고, 어긋난 말이 몇이었고, 얼마나 걸렸나.
 *
 * 수와 정해진 이름뿐이다: 물음과 답의 글 · 이름 · 태어난 값 · 날짜 · 계정이나 대화의 번호는 싣지 않는다. 두 상담이 같은
 * 줄을 쓴다. 세는 일이 실패해도 답은 그대로 나간다(claudeSSE 의 onEnd, answerGate 의 onDone 이 삼킨다).
 */
import type { CounselorForm } from '@/lib/config/counselorForm'
import type { AnswerTally } from '@/lib/counselor/answerGate'
import type { MissingTable } from '@/lib/destiny/counselorSheet'
import { MENU_HEAD } from '@/lib/destiny/mustTell/text'
import { TITLES } from '@/lib/destiny/rawTables/manifest'
import type { AnswerEnd } from '@/lib/llm/claudeSSE'
import { logger } from '@/lib/logger'

export interface AnswerParts {
  counselor: 'one' | 'couple'
  form: CounselorForm
  /** 자료와 지시의 언어. */
  lang: 'ko' | 'en'
  /** 이 대화의 몇 번째 물음인가. */
  question: number
  /** 모델에게 보낸 자료의 글 — 어떤 표가 들었는지만 본다. */
  data: string
  /** 켰지만 계산하지 못한 쪽. */
  unavailable?: readonly string[]
  missing: readonly MissingTable[]
  /** 함께 실은 전의 대화 수(talkMemory). */
  memory: number
  /** 요청이 들어온 시각(ms). */
  startedAt: number
}

/** 이 이름의 표가 몇 사람 몫 들어 있나. */
const chartsOf = (data: string, table: 'natal' | 'chart' | 'ziwei birth', lang: 'ko' | 'en') =>
  data.split('\n').filter((line) => line.startsWith('[') && line.includes(TITLES[table][lang]))
    .length
const nameOf = ({ table, rows, asked }: MissingTable) =>
  `${table}${rows ? ` (${rows.length} rows)` : ''}${asked ? ' (asked)' : ''}`

export function answerLog(parts: AnswerParts) {
  const { counselor, form, lang, question, data, unavailable = [], missing, memory } = parts
  let check: AnswerTally | null = null
  return {
    onChecked: (tally: AnswerTally) => {
      check = tally
    },
    onEnd: ({ end, chars, firstMs, calls, tokens }: AnswerEnd) =>
      logger.info('[counselor-answer]', {
        counselor,
        form,
        lang,
        question,
        charts: {
          saju: chartsOf(data, 'natal', lang),
          western: chartsOf(data, 'chart', lang),
          ziwei: chartsOf(data, 'ziwei birth', lang),
        },
        unavailable: [...unavailable],
        missing: missing.map(nameOf),
        menu: data.includes(MENU_HEAD[lang]),
        memory,
        check,
        end,
        chars,
        calls,
        tokens,
        firstMs,
        ms: Date.now() - parts.startedAt,
      }),
  }
}
