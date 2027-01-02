// The second round of the counselor questions: five questions of made-up people, each put once to the joined version.
// The requests were prepared in advance and are sent as they are, so this page needs none of the new code. Their text is
// what the site itself would send, word for word. Two settings are tighter, so that five calls fit under the small limit
// although each is booked at its worst first: the longest an answer may get, and no second model for a refused answer.
import second from './second.json'

/** Names the book too: a new round neither sees nor touches the one before. */
export const ROUND = 'second'

export type Letter = '가'
export type Version = 'next'

export interface Talk {
  id: string
  who: string
  askedOn: string
  say: string
  /** What was said earlier in this talk. */
  before?: Array<{ say: string; answer: string }>
}

export interface Call {
  /** "<version> <talk>.t<turn>", the name the comparison tool knows. */
  id: string
  talk: string
  letter: Letter
  version: Version
  /** The most this call can cost, in dollars. */
  worst: number
  beta: string
  body: { model: string; max_tokens: number }
}

export const COMMIT: string = second.commit
export const MAX_USD: number = second.maxUsd
export const TALKS = second.talks as Talk[]
export const LETTERS: readonly Letter[] = ['가']
/** In the order they are asked, the dearest first: so the least has to be left for the last one. */
export const CALLS = second.calls as unknown as Call[]
