// The answers of a paid run as plain Markdown, two files per talk: one to read without knowing the versions, one with
// the versions and every number. The answers stand there exactly as they came, also the bad ones.
import { calculateCallUsd } from '../../src/lib/llm/claude'
import type { TurnMetrics } from '../../src/lib/counselor/turnMetrics'
import { letterOf } from './blind'
import { datesNotInRequest, givenText } from './dates'
import type { TurnRecord } from './job'
import type { Answer } from './page'
import { table } from './report'
import type { ApiBody } from './tokens'

const NEXT = '||FOLLOWUP||'

/** A record of the free run with the numbers of the real answer that the sending page brought back. */
export function takenRecord(free: TurnRecord, a: Answer, body: ApiBody): TurnRecord {
  const usage = (a.usage ?? {}) as Parameters<typeof calculateCallUsd>[0] & object
  type Attempt = NonNullable<typeof usage.iterations>[number]
  const attempts: Attempt[] = usage.iterations?.length ? usage.iterations : [usage]
  const sum = (read: (u: Attempt) => number | undefined) =>
    attempts.reduce((all, u) => all + (read(u) ?? 0), 0)
  const visible = a.text.split(NEXT)[0].trim()
  const usd = a.usage ? calculateCallUsd(usage, a.model, body.model) : a.usd
  const metrics: TurnMetrics = {
    ...free.metrics,
    outcome: a.complete && a.stop === 'end_turn' ? 'answered' : a.text ? 'cut' : 'failed',
    servedModel: (attempts.at(-1)?.model ?? a.model ?? 'none') as TurnMetrics['servedModel'],
    fallback: attempts.length > 1 ? 1 : 0,
    inputTokens: sum((u) => u.input_tokens),
    outputTokens: sum((u) => u.output_tokens),
    cacheReadTokens: sum((u) => u.cache_read_input_tokens),
    cacheWriteTokens: sum((u) => u.cache_creation_input_tokens),
    thinkingTokens: usage.output_tokens_details?.thinking_tokens,
    usdMicro: Math.round((usd ?? 0) * 1_000_000),
    calls: 1 + (a.retries ?? 0),
    retries: a.retries ?? 0,
    firstTextMs: a.firstMs,
    totalMs: a.totalMs ?? 0,
    answerChars: visible.length,
  }
  const { model, stop, complete, status = 0 } = a
  return {
    ...free,
    paid: true,
    metrics,
    cutOff: metrics.outcome === 'cut',
    datesNotInRequest: datesNotInRequest(visible, givenText(body)),
    calls: [{ status, model, usage: a.usage, stop, complete, usd }],
  }
}

export interface SheetTurn {
  say: string
  /** An earlier answer that was given to every version alike. */
  given?: string
  /** Per version: the raw answer and its numbers. */
  got: Record<string, { answer: string; record: TurnRecord } | undefined>
}
export interface SheetTalk {
  id: string
  who: string
  turns: SheetTurn[]
}

const quote = (s: string) => s.replace(/^/gm, '> ')
/** What the visitor sees: the answer, and the questions the site offers below it. */
const seen = (raw: string) => {
  const [answer, next] = raw.split(NEXT)
  return next?.trim()
    ? `${answer.trim()}\n\n*이어서 물어보라고 내놓은 말:* ${next.trim()}`
    : answer.trim()
}
const NONE = '(답이 오지 않았어요)'

function talkText(t: SheetTalk, version: string, show: (raw: string) => string): string {
  return t.turns
    .map((turn) => {
      const answer = turn.given ?? turn.got[version]?.answer
      const note = turn.given ? '*(모든 버전에 똑같이 준 앞의 답이에요.)*\n\n' : ''
      return `${quote(turn.say)}\n\n${note}${answer ? show(answer) : NONE}`
    })
    .join('\n\n')
}

export function blindSheet(t: SheetTalk, versions: string[], seed: string): string {
  const byLetter = versions
    .map((v) => ({ v, letter: letterOf(t.id, v, versions, seed) }))
    .sort((a, b) => a.letter.localeCompare(b.letter))
  return [
    `# ${t.id}`,
    t.who,
    ...byLetter.map(({ v, letter }) => `---\n\n# 답 ${letter}\n\n${talkText(t, v, seen)}`),
    `---\n\n# 읽고 나서\n\n- 가장 좋은 답:\n- 만족스러운 답 (여럿이어도 되고, 없으면 "없음"):\n- 돈을 내고 다시 묻고 싶은 답:\n- 까닭:`,
  ].join('\n\n')
}

const seconds = (ms?: number) => (ms === undefined ? '-' : (ms / 1000).toFixed(1))

export function technicalSheet(t: SheetTalk, versions: string[], seed: string): string {
  const rows = t.turns.flatMap((turn, i) =>
    versions.flatMap((v) => {
      const r = turn.got[v]?.record
      if (!r) return []
      const m = r.metrics
      return [
        [
          `${v} (${letterOf(t.id, v, versions, seed)})`,
          i + 1,
          m.servedModel + (m.fallback ? ' (대체)' : ''),
          m.inputTokens,
          m.cacheReadTokens,
          m.cacheWriteTokens,
          m.outputTokens,
          m.thinkingTokens ?? '-',
          seconds(m.firstTextMs),
          seconds(m.totalMs),
          (m.usdMicro / 1_000_000).toFixed(4),
          m.retries,
          m.continuations,
          r.calls[0]?.stop ?? '-',
          r.datesNotInRequest.join(', ') || '없음',
        ],
      ]
    })
  )
  const head =
    '버전|질문|답한 모델|입력|캐시 읽기|캐시 쓰기|출력|그중 생각|첫 글자(초)|전체(초)|비용(달러)|다시 보냄|이어쓰기|끝난 까닭|자료에 글자로 없는 날짜'
  return [
    `# ${t.id}: 버전과 숫자`,
    t.who,
    table(head.split('|'), rows),
    ...versions.map((v) => `---\n\n# ${v}\n\n${talkText(t, v, (raw) => raw)}`),
  ].join('\n\n')
}
