/**
 * The answer in one breath, right under the headline: is there a pull, what is easy, what is hard.
 * Every word of it comes from the same three findings as "You two, in short".
 */
import type { Attraction, Everyday } from '../facts/easy'
import type { LetterTie } from '../facts/letterTies'
import type { WorkByStart } from './easy'
import type { Row } from './fill'

/** Couples only. {e} is the easy half. */
export const VERDICT_PULL: Readonly<Record<Attraction, Row>> = {
  both: ['There’s a spark on both sides, and {e}.', '서로 끌리고, {e}.'],
  one: ['There’s a spark, and {e}.', '끌림도 있고, {e}.'],
  slow: ['The spark takes a while, but {e}.', '끌림은 시간이 걸리지만, {e}.'],
}
/** Friends, and couples without four sure signs. */
export const VERDICT_NO_PULL: Row = ['{e}.', '{e}.']

/** {G} looks after {R}. */
export const VERDICT_EASY: Readonly<Record<Everyday | LetterTie['kind'], Row>> = {
  Mercury: ['talking is easy', '대화는 쉬워요'],
  Venus: ['showing you care is easy', '마음 표현은 쉬워요'],
  Mars: ['making up is easy', '화해는 쉬워요'],
  feeds: ['{G} looks after {R}', '{G}이 {R}을 잘 챙겨요'],
  holds: ['you two get things done', '둘이 하면 일이 잘 끝나요'],
  match: ['being together is easy', '같이 있는 건 쉬워요'],
  same: ['you two think alike', '생각하는 게 비슷해요'],
  family: ['you two want the same things', '원하는 게 같아요'],
  push: ['you two are never bored', '심심할 틈이 없어요'],
}

/** The same in the visitor's own words, for the question to the counselor. */
export const HARD_PART: Readonly<Record<Everyday | WorkByStart, Row>> = {
  Mercury: ['talking', '대화'],
  Venus: ['showing we care', '마음 표현'],
  Mars: ['arguing', '다투는 거'],
  bothGo: ['waiting', '기다리는 거'],
  nobodyMoves: ['getting off the couch', '소파에서 일어나는 거'],
  nobodyAsks: ['going first', '먼저 나서는 거'],
  oneGoes: ['getting out the door on time', '제때 나가는 거'],
}

export const VERDICT_WORK: Readonly<Record<Everyday | WorkByStart, Row>> = {
  Mercury: ['Talking is the hard part.', '어려운 건 대화예요.'],
  Venus: ['Showing you care is the hard part.', '어려운 건 마음 표현이에요.'],
  Mars: ['Arguing is the hard part.', '어려운 건 다툴 때예요.'],
  bothGo: ['Waiting is the hard part.', '어려운 건 기다리는 거예요.'],
  nobodyMoves: ['Getting off the couch is the hard part.', '어려운 건 소파에서 일어나는 거예요.'],
  nobodyAsks: ['Going first is the hard part.', '어려운 건 먼저 나서는 거예요.'],
  oneGoes: ['Getting out the door is the hard part.', '어려운 건 제때 나가는 거예요.'],
}
