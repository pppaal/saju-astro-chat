/**
 * The mark and the reason of every single date for two. A reason names what the letters of that day do
 * for a birthday, and never says the opposite of the mark our calendar gives that person.
 */
import type { SajuElement } from '../facts/letters'
import type { Row } from './fill'

/** {A} is the one who has it better. A person whose mark isn't sure is left out. */
export const DAY_MARK = {
  goodBoth: ['Good for both', '둘 다 좋은 날'],
  fineBoth: ['Fine for both', '둘 다 괜찮은 날'],
  slowBoth: ['Take it easy, both of you', '둘 다 쉬어 가는 날'],
  goodAndFine: ['Good for {A}, fine for {B}', '{A}에게 좋고 {B}에게 괜찮은 날'],
  better: ['Better for {A} than for {B}', '{B}보다 {A}에게 나은 날'],
  goodOne: ['Good for {A}', '{A}에게 좋은 날'],
  fineOne: ['Fine for {A}', '{A}에게 괜찮은 날'],
  slowOne: ['A slow day for {A}', '{A}에게 쉬어 가는 날'],
} as const satisfies Record<string, Row>

export type KindFact =
  | 'partnerDay'
  | 'teamDay'
  | 'partnerYear'
  | 'teamYear'
  | 'helper'
  | 'feeds'
  | 'favors'
export type HardFact =
  | 'acrossDay'
  | 'acrossYear'
  | 'oddsDay'
  | 'oddsYear'
  | 'holds'
  | 'drains'
  | 'weighs'
export type DayFactKind = KindFact | HardFact

interface FactRows {
  one: Row
  /** The same is true of both. */
  both: Row
  /** The second day in one report with the same thing to say. {N} may be "both of you" here. */
  again: Row
}

/** Half of the fact of the second person, after the one of the first, on the same day. */
interface AlsoRows {
  /** The day has this animal or element as well: {z}. */
  also: Row
  /** The sentence before has named it already. {J} is 도 when it told the same tie, otherwise 는. */
  same: Row
}

/** {i} opens the sentence, see DAY_IS. {X} is the animal of the day, {Y} the one of the birthday. */
export const DAY_FACT: Readonly<Record<DayFactKind, FactRows>> = {
  partnerDay: {
    one: [
      '{i}. {X} and {Y} are old partners, and {N} was born on {y} day.',
      '{i}. {X|과} {Y|은} 오래된 짝이고, {N}은 {Y}의 날에 태어났어요.',
    ],
    both: [
      '{i}. {X} and {Y} are old partners, and you were both born on {y} day.',
      '{i}. {X|과} {Y|은} 오래된 짝이고, 두 분 다 {Y}의 날에 태어났어요.',
    ],
    again: ['{i}, and {X} and {Y} are old partners.', '{i}. {X|과} {Y|은} 오래된 짝이니까요.'],
  },
  teamDay: {
    one: [
      '{i}. {X} and {Y} are on the same team, and {N} was born on {y} day.',
      '{i}. {X|과} {Y|은} 한편이고, {N}은 {Y}의 날에 태어났어요.',
    ],
    both: [
      '{i}. {X} and {Y} are on the same team, and you were both born on {y} day.',
      '{i}. {X|과} {Y|은} 한편이고, 두 분 다 {Y}의 날에 태어났어요.',
    ],
    again: ['{i}, and {X} and {Y} are on the same team.', '{i}. {X|과} {Y|은} 한편이니까요.'],
  },
  partnerYear: {
    one: [
      '{i}. {X} and {Y} are old partners, and {N} was born in {y} year.',
      '{i}. {X|과} {Y|은} 오래된 짝이고, {N}은 {Y}띠예요.',
    ],
    both: [
      '{i}. {X} and {Y} are old partners, and you were both born in {y} year.',
      '{i}. {X|과} {Y|은} 오래된 짝이고, 두 분 다 {Y}띠예요.',
    ],
    again: ['{i}, the old partner of the {Y}.', '{i}. {Y}띠의 오래된 짝이에요.'],
  },
  teamYear: {
    one: [
      '{i}. {X} and {Y} are on the same team, and {N} was born in {y} year.',
      '{i}. {X|과} {Y|은} 한편이고, {N}은 {Y}띠예요.',
    ],
    both: [
      '{i}. {X} and {Y} are on the same team, and you were both born in {y} year.',
      '{i}. {X|과} {Y|은} 한편이고, 두 분 다 {Y}띠예요.',
    ],
    again: ['{i}, on the same team as the {Y}.', '{i}. {Y}띠와 한편이에요.'],
  },
  helper: {
    one: [
      '{i}, and the {X} is one of {N}’s two helper animals.',
      '{i}. {X|은} {N}을 돕는 두 동물 가운데 하나예요.',
    ],
    both: [
      '{i}, and the {X} is a helper animal for both of you.',
      '{i}. {X|은} 두 분을 모두 돕는 동물이에요.',
    ],
    again: ['{i}, a helper animal for {N} again.', '{i}. 이번에도 {N}을 돕는 동물이에요.'],
  },
  /** {F} from FEEDS_DAY, {w} is the element of the birthday with its article. */
  feeds: {
    one: ['{i}. {F}, and {N} was born on {w} day.', '{i}. {F}, {N}은 {W}의 날에 태어났어요.'],
    both: [
      '{i}. {F}, and you were both born on {w} day.',
      '{i}. {F}, 두 분 다 {W}의 날에 태어났어요.',
    ],
    again: ['{i}, and that helps {N} again.', '{i}. 이번에도 {N}에게 도움이 돼요.'],
  },
  /** An element our calendar counts for this chart, where no picture above explains it. */
  favors: {
    one: ['{i}, and {Z} counts in {N}’s favor.', '{i}. {Z|은} {N}에게 이로운 원소예요.'],
    both: [
      '{i}, and {Z} counts in favor of you both.',
      '{i}. {Z|은} 두 분 모두에게 이로운 원소예요.',
    ],
    again: ['{i}, and that’s good for {N} again.', '{i}. 이번에도 {N}에게 이로워요.'],
  },
  acrossDay: {
    one: [
      '{i}, the opposite of the {Y} day {N} was born on.',
      '{i}. {N}이 태어난 {Y}의 날과 정반대예요.',
    ],
    both: [
      '{i}, the opposite of the {Y} day you were both born on.',
      '{i}. 두 분이 태어난 {Y}의 날과 정반대예요.',
    ],
    again: ['{i}, still the opposite of the {Y}.', '{i}. {Y|과}는 여전히 정반대예요.'],
  },
  acrossYear: {
    one: ['{i}, the opposite of the {Y} year {N} was born in.', '{i}. {N}의 {Y}띠와 정반대예요.'],
    both: [
      '{i}, the opposite of the {Y} year you were both born in.',
      '{i}. 두 분의 {Y}띠와 정반대예요.',
    ],
    again: ['{i}, still the opposite of a {Y} year.', '{i}. {Y}띠와는 여전히 정반대예요.'],
  },
  /** Two animals that don't get along. Never told when the other one of the two has that animal. */
  oddsDay: {
    one: [
      '{i}. {X} and {Y} don’t get along, and {N} was born on {y} day.',
      '{i}. {X|과} {Y|은} 사이가 나쁘고, {N}은 {Y}의 날에 태어났어요.',
    ],
    both: [
      '{i}. {X} and {Y} don’t get along, and you were both born on {y} day.',
      '{i}. {X|과} {Y|은} 사이가 나쁘고, 두 분 다 {Y}의 날에 태어났어요.',
    ],
    again: ['{i}, and {X} and {Y} don’t get along.', '{i}. {X|과} {Y|은} 사이가 나쁘니까요.'],
  },
  oddsYear: {
    one: [
      '{i}. {X} and {Y} don’t get along, and {N} was born in {y} year.',
      '{i}. {X|과} {Y|은} 사이가 나쁘고, {N}은 {Y}띠예요.',
    ],
    both: [
      '{i}. {X} and {Y} don’t get along, and you were both born in {y} year.',
      '{i}. {X|과} {Y|은} 사이가 나쁘고, 두 분 다 {Y}띠예요.',
    ],
    again: ['{i}, no friend of the {Y}.', '{i}. {Y}띠와는 사이가 나빠요.'],
  },
  /** {F} from HOLDS_DAY. */
  holds: {
    one: ['{i}. {F}, and {N} was born on {w} day.', '{i}. {F}, {N}은 {W}의 날에 태어났어요.'],
    both: [
      '{i}. {F}, and you were both born on {w} day.',
      '{i}. {F}, 두 분 다 {W}의 날에 태어났어요.',
    ],
    again: ['{i}, hard on {N} again.', '{i}. 이번에도 {N}에게 힘든 날이에요.'],
  },
  /** {F} from DRAINS_DAY. */
  drains: {
    one: ['{i}. {F}, and {N} was born on {w} day.', '{i}. {F}, {N}은 {W}의 날에 태어났어요.'],
    both: [
      '{i}. {F}, and you were both born on {w} day.',
      '{i}. {F}, 두 분 다 {W}의 날에 태어났어요.',
    ],
    again: ['{i}, and that takes a lot out of {N}.', '{i}. 이번에도 {N}은 힘이 빠지는 날이에요.'],
  },
  /** An element our calendar counts against this chart. */
  weighs: {
    one: ['{i}, and {Z} counts against {N}.', '{i}. {Z|은} {N}에게 버거운 원소예요.'],
    both: ['{i}, and {Z} counts against you both.', '{i}. {Z|은} 두 분 모두에게 버거운 원소예요.'],
    again: ['{i}, against {N} again.', '{i}. 이번에도 {N}에게 버거워요.'],
  },
}

/** The other person's own fact about the same day, short enough to stand behind the first one. */
export const DAY_FACT_TOO: Readonly<Record<DayFactKind, AlsoRows>> = {
  partnerDay: {
    also: [
      'It’s also {z} day, the old partner of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과 오래된 짝이에요.',
    ],
    same: [
      '{N} was born on {y} day, the {X}’s old partner.',
      '{N}이 태어난 {Y}의 날과{J} 오래된 짝이에요.',
    ],
  },
  teamDay: {
    also: [
      'It’s also {z} day, on the team of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과 한편이에요.',
    ],
    same: ['{N} was born on {y} day, on the {X}’s team.', '{N}이 태어난 {Y}의 날과{J} 한편이에요.'],
  },
  partnerYear: {
    also: [
      'It’s also {z} day, the old partner of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와 오래된 짝이에요.',
    ],
    same: ['{N} was born in {y} year, the {X}’s old partner.', '{N}의 {Y}띠와{J} 오래된 짝이에요.'],
  },
  teamYear: {
    also: [
      'It’s also {z} day, on the team of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와 한편이에요.',
    ],
    same: ['{N} was born in {y} year, on the {X}’s team.', '{N}의 {Y}띠와{J} 한편이에요.'],
  },
  helper: {
    also: [
      'It’s also {z} day, one of {N}’s two helper animals.',
      '{Z}의 날이기도 해요. {N}을 돕는 동물이에요.',
    ],
    same: ['And the {X} is one of {N}’s two helper animals.', '{N}에게는 돕는 동물이에요.'],
  },
  feeds: {
    also: [
      'It’s also {z} day, which helps {N}’s {W} day.',
      '{Z}의 날이기도 해서, {W}의 날에 태어난 {N}에게 도움이 돼요.',
    ],
    same: ['{F}, and {N} was born on {w} day.', '{F}, {N}은 {W}의 날에 태어났어요.'],
  },
  favors: {
    also: [
      'It’s also {z} day, which counts in {N}’s favor.',
      '{Z}의 날이기도 해요. {N}에게 이로운 원소예요.',
    ],
    same: ['{Z} counts in {N}’s favor.', '{Z|은} {N}에게 이로운 원소예요.'],
  },
  acrossDay: {
    also: [
      'It’s also {z} day, the opposite of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과 정반대예요.',
    ],
    same: [
      '{N} was born on {y} day, the {X}’s opposite.',
      '{N}이 태어난 {Y}의 날과{J} 정반대예요.',
    ],
  },
  acrossYear: {
    also: [
      'It’s also {z} day, the opposite of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와 정반대예요.',
    ],
    same: ['{N} was born in {y} year, the {X}’s opposite.', '{N}의 {Y}띠와{J} 정반대예요.'],
  },
  oddsDay: {
    also: [
      'It’s also {z} day, no friend of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과는 사이가 나빠요.',
    ],
    same: ['It doesn’t get along with {N}’s {Y} day.', '{N}이 태어난 {Y}의 날과{J} 사이가 나빠요.'],
  },
  oddsYear: {
    also: [
      'It’s also {z} day, no friend of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와는 사이가 나빠요.',
    ],
    same: ['It doesn’t get along with {N}’s {Y} year.', '{N}의 {Y}띠와{J} 사이가 나빠요.'],
  },
  holds: {
    also: [
      'It’s also {z} day, which is hard on {N}’s {W} day.',
      '{Z}의 날이기도 해서, {W}의 날에 태어난 {N}에게는 힘들어요.',
    ],
    same: ['{F}, and {N} was born on {w} day.', '{F}, {N}은 {W}의 날에 태어났어요.'],
  },
  drains: {
    also: [
      'It’s also {z} day, which is tiring for {N}’s {W} day.',
      '{Z}의 날이기도 해서, {W}의 날에 태어난 {N}은 힘이 빠져요.',
    ],
    same: ['{F}, and {N} was born on {w} day.', '{F}, {N}은 {W}의 날에 태어났어요.'],
  },
  weighs: {
    also: [
      'It’s also {z} day, which counts against {N}.',
      '{Z}의 날이기도 해요. {N}에게 버거운 원소예요.',
    ],
    same: ['{Z} counts against {N}.', '{Z|은} {N}에게 버거운 원소예요.'],
  },
}

/** The element of the day counts for the first one and against the second one, or the other way round. */
export const OPPOSITE_TOO = {
  favors: ['It counts in {N}’s favor.', '{N}에게는 이로운 원소고요.'],
  weighs: ['It counts against {N}.', '{N}에게는 버거운 원소고요.'],
} as const satisfies Partial<Record<DayFactKind, Row>>

/** The other person's own fact, on the second day with the same thing to say. */
export const AGAIN_TOO = {
  kind: {
    also: [
      'It’s also another {Z} day, and that helps {N} again.',
      '{Z}의 날이기도 해요. {N}에게는 이번에도 도움이 돼요.',
    ],
    same: ['It helps {N} again.', '{N}에게는 이번에도 도움이 돼요.'],
  },
  hard: {
    also: [
      'It’s also another {Z} day, and that’s hard on {N} again.',
      '{Z}의 날이기도 해요. {N}에게는 이번에도 힘들어요.',
    ],
    same: ['It’s hard on {N} again.', '{N}에게는 이번에도 힘들어요.'],
  },
} as const satisfies Record<'kind' | 'hard', AlsoRows>

/** {N} for the two of them together, in the rows of `again`. */
export const YOU_BOTH: Row = ['both of you', '두 분']

/** {z} is the animal or the element of the day with its article, {Z} without. */
export const DAY_IS = {
  first: ['it’s {z} day', '{Z}의 날이에요'],
  again: ['it’s another {Z} day', '또 {Z}의 날이에요'],
} as const satisfies Record<string, Row>

/** By the element of the day, which feeds the element of the birthday. */
export const FEEDS_DAY: Readonly<Record<SajuElement, Row>> = {
  목: ['Wood feeds fire', '나무는 불을 키우고'],
  화: ['Fire warms the earth', '불은 흙을 데우고'],
  토: ['Metal comes out of the earth', '쇠는 흙에서 나오고'],
  금: ['Water beads on cold metal', '차가운 쇠에는 물이 맺히고'],
  수: ['Water feeds wood', '물은 나무를 키우고'],
}

/** By the element of the day, which is hard on the element of the birthday. */
export const HOLDS_DAY: Readonly<Record<SajuElement, Row>> = {
  목: ['Roots push through the earth', '나무뿌리는 흙을 파고들고'],
  화: ['Fire melts metal', '불은 쇠를 녹이고'],
  토: ['Earth soaks up water', '흙은 물을 빨아들이고'],
  금: ['Metal cuts wood', '쇠는 나무를 자르고'],
  수: ['Water puts out fire', '물은 불을 끄고'],
}

/** By the element of the day, which the element of the birthday goes into. */
export const DRAINS_DAY: Readonly<Record<SajuElement, Row>> = {
  목: ['Trees use up water', '나무는 물을 다 써 버리고'],
  화: ['Fire burns up wood', '불은 나무를 태우고'],
  토: ['Earth smothers fire', '흙은 불을 덮고'],
  금: ['Metal is dug out of the earth', '쇠는 흙을 파내야 나오고'],
  수: ['Water makes metal rust', '물은 쇠를 녹슬게 하고'],
}

/** "…and Ana was born in a Rat year. Ben was born on a Rat day." */
export const SAME_ANIMAL_TOO = {
  day: ['{N} was born on {y} day.', '{N}은 {Y}의 날에 태어났고요.'],
  year: ['{N} was born in {y} year.', '{N}은 {Y}띠고요.'],
} as const satisfies Record<'day' | 'year', Row>

/**
 * The animal of the day doesn't rub this birthday, or, on a slow day, doesn't help it. {X} is that
 * animal, {Y} the one of {N}'s birth day.
 */
export const NOTHING_FIRST = {
  hard: [
    'it’s {x} day, and the {X} has nothing against {N}’s {Y} day.',
    '{X}의 날이에요. {N}이 태어난 {Y}의 날과 부딪히지 않아요.',
  ],
  kind: [
    'it’s {x} day, and the {X} is no help to {N}’s {Y} day.',
    '{X}의 날이에요. {N}이 태어난 {Y}의 날에 도움이 안 돼요.',
  ],
} as const satisfies Record<'hard' | 'kind', Row>

/** The same for both. {A} was born on the day of the {Y}, {B} on the one of the {Z}. */
export const NOTHING_FOR_BOTH = {
  hard: {
    two: [
      'it’s {x} day, and the {X} has nothing against {A}’s {Y} day or {B}’s {Z} day.',
      '{X}의 날이에요. {A}이 태어난 {Y}의 날과도, {B}이 태어난 {Z}의 날과도 부딪히지 않아요.',
    ],
    same: [
      'it’s {x} day, and the {X} has nothing against the {Y} day you were both born on.',
      '{X}의 날이에요. 두 분이 태어난 {Y}의 날과 부딪히지 않아요.',
    ],
  },
  kind: {
    two: [
      'it’s {x} day, and the {X} is no help to {A}’s {Y} day or {B}’s {Z} day.',
      '{X}의 날이에요. {A}이 태어난 {Y}의 날에도, {B}이 태어난 {Z}의 날에도 도움이 안 돼요.',
    ],
    same: [
      'it’s {x} day, and the {X} is no help to the {Y} day you were both born on.',
      '{X}의 날이에요. 두 분이 태어난 {Y}의 날에 도움이 안 돼요.',
    ],
  },
} as const satisfies Record<'hard' | 'kind', Record<'two' | 'same', Row>>

/** About the second person, behind a fact about the first. `also` when that one was an element. */
export const NOTHING_TOO = {
  hard: {
    same: [
      'The {X} has nothing against {N}’s {Y} day.',
      '{N}이 태어난 {Y}의 날과도 부딪히지 않아요.',
    ],
    also: [
      'It’s also {x} day, which is fine with {N}’s {Y} day.',
      '{X}의 날이기도 해요. {N}이 태어난 {Y}의 날과 부딪히지 않아요.',
    ],
  },
  kind: {
    same: ['The {X} is no help to {N}’s {Y} day.', '{N}이 태어난 {Y}의 날에도 도움이 안 돼요.'],
    also: [
      'It’s also {x} day, which is no help to {N}’s {Y} day.',
      '{X}의 날이기도 해요. {N}이 태어난 {Y}의 날에 도움이 안 돼요.',
    ],
  },
} as const satisfies Record<'hard' | 'kind', Record<'same' | 'also', Row>>

/** No mark in the calendar: something speaks for the day and something against it. */
export const CALENDAR_OPEN: readonly Row[] = [
  ['For {N} it could go either way.', '{N}에게는 좋을 수도, 아닐 수도 있어요.'],
  ['For {N} our calendar leaves it open.', '{N}에게는 달력이 확실히 말하지 않는 날이에요.'],
]

/** The letters of the day say one thing and the calendar as a whole another, for one of the two. */
export const CALENDAR_ONE = {
  good: [
    ['For {N} our calendar simply says good.', '{N}에게는 저희 달력에 좋은 날로 나와요.'],
    ['It’s a good day on {N}’s own calendar.', '{N}의 달력에도 좋은 날이에요.'],
  ],
  fine: [
    ['For {N} our calendar simply says fine.', '{N}에게는 저희 달력에 괜찮은 날로 나와요.'],
    ['It’s a fine day on {N}’s own calendar.', '{N}의 달력에도 괜찮은 날이에요.'],
  ],
  slow: [
    ['For {N} our calendar says take it easy.', '{N}에게는 저희 달력에 쉬어 가는 날로 나와요.'],
  ],
} as const satisfies Record<'good' | 'fine' | 'slow', readonly Row[]>

/** When nothing in the letters of the day explains the mark. {A} is the one who has it better. */
export const CALENDAR_BOTH = {
  goodBoth: [
    ['our calendar marks it good for you both.', '저희 달력에서 두 분 모두에게 좋은 날이에요.'],
    ['it’s good on both your calendars.', '두 분 달력에 모두 좋은 날로 나와요.'],
    ['two calendars, and both say good.', '달력이 둘인데 둘 다 좋은 날이라고 해요.'],
    ['good for one, good for the other.', '한 분에게도, 다른 분에게도 좋은 날이에요.'],
  ],
  fineBoth: [
    [
      'our calendar has nothing against it for either of you.',
      '저희 달력에서 두 분 모두에게 걸리는 게 없는 날이에요.',
    ],
    ['nothing on either of your calendars gets in the way.', '두 분 달력 어디에도 막는 게 없어요.'],
    ['it’s a fine day on both your calendars.', '두 분 달력으로 모두 괜찮은 날이에요.'],
    ['fine for one, fine for the other.', '한 분에게도, 다른 분에게도 괜찮은 날이에요.'],
  ],
  slowBoth: [
    [
      'our calendar marks it good for neither of you.',
      '저희 달력에서 두 분 누구에게도 좋은 날이 아니에요.',
    ],
    ['neither of your calendars says good.', '두 분 달력 어디에도 좋은 날로 나오지 않아요.'],
  ],
  goodAndFine: [
    [
      'our calendar marks it good for {A} and has nothing against it for {B}.',
      '저희 달력에서 {A}에게 좋은 날이고, {B}에게도 걸리는 게 없어요.',
    ],
    [
      '{A}’s calendar says good, and {B}’s doesn’t say no.',
      '{A}의 달력에는 좋은 날이고, {B}의 달력도 안 된다고는 안 해요.',
    ],
    [
      'it’s one of {A}’s good days, and {B} is free of trouble.',
      '{A}에게 좋은 날 가운데 하나이고, {B}에게도 별일 없는 날이에요.',
    ],
    [
      'good on {A}’s calendar, and nothing in the way on {B}’s.',
      '{A}의 달력에 좋은 날이고, {B}의 달력에도 막는 게 없어요.',
    ],
  ],
  better: [
    [
      'our calendar marks it harder for {B} than for {A}.',
      '저희 달력에서 {A}보다 {B}에게 힘든 날이에요.',
    ],
    [
      'it’s a harder day on {B}’s calendar than on {A}’s.',
      '{A}의 달력보다 {B}의 달력에서 더 힘든 날이에요.',
    ],
  ],
  goodOne: [['our calendar marks it good for {A}.', '저희 달력에서 {A}에게 좋은 날이에요.']],
  fineOne: [
    [
      'our calendar has nothing against it for {A}.',
      '저희 달력에서 {A}에게 걸리는 게 없는 날이에요.',
    ],
  ],
  slowOne: [
    ['our calendar doesn’t mark it good for {A}.', '저희 달력에서 {A}에게 좋은 날이 아니에요.'],
  ],
} as const satisfies Record<keyof typeof DAY_MARK, readonly Row[]>

/** One tap away, under the first date that names an animal or an element. */
export const DAY_HOW: Row = [
  'In the old Korean calendar every day has an animal and one of five elements, and so does your birthday. Which animals get along is an old rule. Which element is good for whom depends on the whole birthday, the hour included. The marks are those of our own calendar.',
  '옛 한국 달력에는 날마다 동물 하나와 다섯 원소 가운데 하나가 있어요. 태어난 날도 마찬가지예요. 어떤 동물끼리 사이가 좋은지는 오래된 규칙이에요. 어떤 원소가 이로운지는 태어난 시각까지 다 보고 정해요. 좋은 날인지는 저희 달력에 나온 그대로예요.',
]

export const WHY_DAY: Row = ['Why: {s}', '근거: {s}']
