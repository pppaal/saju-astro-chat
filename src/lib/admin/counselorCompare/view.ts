// What the page may know. Which letter is which version stays here until every talk has its choice (see allChosen).
import { allChosen, nextCall, readAnswers, readBook, spentUsd, stateOf } from './book'
import type { Answer, CallState, Choice } from './book'
import { CALLS, COMMIT, LETTERS, MAX_USD, TALKS } from './questions'
import type { Letter, Talk, Version } from './questions'

export interface TalkView extends Talk {
  answers: Record<Letter, CallState>
  choice?: Choice
  /** Only at the very end. */
  versions?: Record<Letter, Version>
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
  const byLetter = <T>(talk: string, read: (c: (typeof states)[number]) => T) =>
    Object.fromEntries(
      LETTERS.map((l) => [l, read(states.find((s) => s.talk === talk && s.letter === l)!)])
    ) as Record<Letter, T>
  const over = allChosen(book)
  return {
    talks: TALKS.map((t) => ({
      ...t,
      answers: byLetter(t.id, (c) => c.state),
      choice: book.choices[t.id],
      ...(over ? { versions: byLetter(t.id, (c) => c.version) } : {}),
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
    commit: COMMIT,
    maxUsd: MAX_USD,
    spentUsd: spentUsd(book),
    choices: book.choices,
    answers: Object.fromEntries(
      CALLS.flatMap((c, i): Array<[string, Answer]> => (answers[i] ? [[c.id, answers[i]]] : []))
    ),
  }
}
