// The first comparison of the counselor with its two successors: eight questions of made-up people, each put to three
// versions. The requests were prepared in advance and are sent as they are, so this page needs none of the new code.
import first from './first.json'

export type Letter = '가' | '나' | '다'
export type Version = 'a' | 'e0' | 'e1'

export interface Talk {
  id: string
  who: string
  askedOn: string
  say: string
  /** What was said earlier in this talk, the same for all three. */
  before?: Array<{ say: string; answer: string }>
}

export interface Call {
  /** "<version> <talk>.t<turn>", the name the comparison tool knows. */
  id: string
  talk: string
  /** Stands for the version while somebody reads. Shuffled for every talk. */
  letter: Letter
  version: Version
  /** The most this call can cost, in dollars. */
  worst: number
  beta: string
  body: { model: string; max_tokens: number }
}

export const COMMIT: string = first.commit
export const MAX_USD: number = first.maxUsd
export const TALKS = first.talks as Talk[]
export const LETTERS: readonly Letter[] = ['가', '나', '다']
const prepared = first.calls as unknown as Call[]
/** Talk by talk, and inside a talk by letter: so the order in which the answers come in gives no version away. */
export const CALLS: Call[] = [...new Set(prepared.map((c) => c.talk))].flatMap((talk) =>
  LETTERS.map((letter) => prepared.find((c) => c.talk === talk && c.letter === letter)!)
)
