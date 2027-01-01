// What the page and the readers get to see.
import { nextCall, readAnswers, readBook, spentUsd, stateOf } from './book'
import type { Answer, CallState, Choice } from './book'
import { CALLS, COMMIT, LETTERS, MAX_USD, ROUND, TALKS } from './questions'
import type { Letter, Talk } from './questions'

export interface TalkView extends Talk {
  answers: Record<Letter, CallState>
  choice?: Choice
}
export interface CompareView {
  talks: TalkView[]
  done: number
  running: number
  all: number
  /** Without the calls that are still running. */
  spentUsd: number
  maxUsd: number
  /** Why it stands still: 'limit', 'lost' or what the service said. */
  stop?: string
  /** Something can go now. */
  more: boolean
}

export async function readView(now = Date.now()): Promise<CompareView> {
  const book = await readBook()
  const states = CALLS.map((c) => ({ ...c, state: stateOf(book.attempts[c.id], now) }))
  const count = (state: CallState) => states.filter((s) => s.state === state).length
  const answers = (talk: string) =>
    Object.fromEntries(
      LETTERS.map((l) => [l, states.find((s) => s.talk === talk && s.letter === l)!.state])
    ) as Record<Letter, CallState>
  return {
    talks: TALKS.map((t) => ({
      ...t,
      answers: answers(t.id),
      choice: book.choices[t.id],
    })),
    done: count('done'),
    running: count('running'),
    all: CALLS.length,
    spentUsd:
      spentUsd(book) - states.reduce((sum, s) => sum + (s.state === 'running' ? s.worst : 0), 0),
    maxUsd: MAX_USD,
    stop: book.stop,
    more: nextCall(book, now) !== undefined,
  }
}

const NEXT = '||FOLLOWUP||'

export interface ReadAnswer {
  text: string
  /** The questions the counselor offers below the answer. */
  next: string[]
}

export async function readTalk(talk: string): Promise<Partial<Record<Letter, ReadAnswer>>> {
  const calls = CALLS.filter((c) => c.talk === talk)
  if (!calls.length) return {}
  const answers = await readAnswers(calls.map((c) => c.id))
  return Object.fromEntries(
    calls.flatMap(({ letter }, i) => {
      const a = answers[i]
      return a?.complete ? [[letter, split(a.text)]] : []
    })
  )
}

function split(raw: string): ReadAnswer {
  const [text, rest] = raw.split(NEXT)
  let next: unknown
  try {
    next = JSON.parse(rest ?? '[]')
  } catch {
    next = []
  }
  return {
    text: text.trim(),
    next: Array.isArray(next) ? next.filter((n) => typeof n === 'string') : [],
  }
}

/** Everything unchanged, in the form the comparison tool reads. */
export async function readFile() {
  const [book, answers] = await Promise.all([readBook(), readAnswers(CALLS.map((c) => c.id))])
  return {
    round: ROUND,
    commit: COMMIT,
    maxUsd: MAX_USD,
    spentUsd: spentUsd(book),
    choices: book.choices,
    answers: Object.fromEntries(
      CALLS.flatMap((c, i): Array<[string, Answer]> => (answers[i] ? [[c.id, answers[i]]] : []))
    ),
  }
}
