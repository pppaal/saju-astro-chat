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
  | 'sameElement'
export type HardFact = 'acrossDay' | 'acrossYear' | 'oddsDay' | 'oddsYear' | 'holds' | 'drains'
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
  /** The sentence before has named it already. */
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
    again: ['{i}, the helper animal again.', '{i}. 이번에도 돕는 동물이에요.'],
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
  sameElement: {
    one: ['{i}, and {N} was born on one.', '{i}. {N}도 {W}의 날에 태어났어요.'],
    both: ['{i}, and you were both born on one.', '{i}. 두 분 다 {W}의 날에 태어났어요.'],
    again: ['{i}, and that helps {N} again.', '{i}. 이번에도 {N}에게 도움이 돼요.'],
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
      '{N}이 태어난 {Y}의 날과는 오래된 짝이에요.',
    ],
  },
  teamDay: {
    also: [
      'It’s also {z} day, on the team of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과 한편이에요.',
    ],
    same: ['{N} was born on {y} day, on the {X}’s team.', '{N}이 태어난 {Y}의 날과는 한편이에요.'],
  },
  partnerYear: {
    also: [
      'It’s also {z} day, the old partner of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와 오래된 짝이에요.',
    ],
    same: ['{N} was born in {y} year, the {X}’s old partner.', '{N}의 {Y}띠와는 오래된 짝이에요.'],
  },
  teamYear: {
    also: [
      'It’s also {z} day, on the team of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와 한편이에요.',
    ],
    same: ['{N} was born in {y} year, on the {X}’s team.', '{N}의 {Y}띠와는 한편이에요.'],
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
  sameElement: {
    also: [
      'It’s also {z} day, and {N} was born on one.',
      '{Z}의 날이기도 하고, {N}도 {W}의 날에 태어났어요.',
    ],
    same: ['And {N} was born on {w} day like this one.', '{N}도 이런 {W}의 날에 태어났어요.'],
  },
  acrossDay: {
    also: [
      'It’s also {z} day, the opposite of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과 정반대예요.',
    ],
    same: ['{N} was born on {y} day, the {X}’s opposite.', '{N}이 태어난 {Y}의 날과는 정반대예요.'],
  },
  acrossYear: {
    also: [
      'It’s also {z} day, the opposite of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와 정반대예요.',
    ],
    same: ['{N} was born in {y} year, the {X}’s opposite.', '{N}의 {Y}띠와는 정반대예요.'],
  },
  oddsDay: {
    also: [
      'It’s also {z} day, no friend of {N}’s {Y} day.',
      '{Z}의 날이기도 해요. {N}이 태어난 {Y}의 날과는 사이가 나빠요.',
    ],
    same: ['It doesn’t get along with {N}’s {Y} day.', '{N}이 태어난 {Y}의 날과는 사이가 나빠요.'],
  },
  oddsYear: {
    also: [
      'It’s also {z} day, no friend of {N}’s {Y} year.',
      '{Z}의 날이기도 해요. {N}의 {Y}띠와는 사이가 나빠요.',
    ],
    same: ['It doesn’t get along with {N}’s {Y} year.', '{N}의 {Y}띠와는 사이가 나빠요.'],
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
}

/** {N} for the two of them together, in the rows of `again`. */
export const YOU_BOTH: Row = ['both of you', '두 분']

/** {z} is the animal or the element of the day with its article, {Z} without, {D} a weekday. */
export const DAY_IS = {
  first: ['it’s {z} day', '{Z}의 날이에요'],
  again: ['it’s another {Z} day', '또 {Z}의 날이에요'],
  firstOf: ['{D} is {z} day', '{D}은 {Z}의 날이에요'],
  againOf: ['{D} is another {Z} day', '{D}은 또 {Z}의 날이에요'],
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

/**
 * What our calendar marks for the one the reason didn't name, in the words of the calendar itself:
 * good, take it easy. `open` is for a day that is not good, but uneven in one of the two readings.
 * `too` follows a reason that points the same way, `but` stands alone or after the opposite.
 */
export const CALENDAR_SAYS = {
  good: {
    too: [
      ['Our calendar marks it good for {N}, too.', '저희 달력에는 {N}에게도 좋은 날이에요.'],
      ['{N}’s calendar says good, too.', '{N}의 달력에도 좋은 날로 나와요.'],
      ['It’s marked good for {N} as well.', '{N}에게도 좋은 날이라고 달력에 나와요.'],
    ],
    but: [
      ['For {N} our calendar marks it good.', '{N}에게는 달력에 좋은 날로 나와요.'],
      ['{N}’s calendar says good.', '{N}의 달력에는 좋은 날이에요.'],
    ],
  },
  fine: {
    too: [
      ['{N}’s calendar has nothing against it.', '{N}의 달력에도 걸리는 게 없어요.'],
      ['Nothing on {N}’s calendar gets in the way.', '{N}의 달력에도 막는 게 없는 날이에요.'],
      ['It’s a fine day on {N}’s calendar, too.', '{N}의 달력으로도 괜찮은 날이에요.'],
    ],
    but: [
      ['For {N} our calendar has nothing against it.', '{N}의 달력에는 걸리는 게 없어요.'],
      ['It’s a fine day on {N}’s calendar.', '{N}의 달력으로는 괜찮은 날이에요.'],
    ],
  },
  easy: {
    too: [
      ['Our calendar says take it easy for {N}, too.', '저희 달력에는 {N}도 쉬어 갈 날이에요.'],
      ['{N}’s calendar says take it easy, too.', '{N}의 달력에도 쉬어 가기로 나와요.'],
    ],
    but: [
      ['For {N} our calendar says take it easy.', '{N}에게는 달력에 쉬어 갈 날로 나와요.'],
      ['{N}’s calendar says take it easy.', '{N}의 달력에는 쉬어 가기로 나와요.'],
    ],
  },
  open: {
    too: [
      [
        'Our calendar doesn’t mark it good for {N}, either.',
        '저희 달력에는 {N}에게도 좋은 날이 아니에요.',
      ],
      ['It isn’t marked good for {N}, either.', '{N}의 달력에도 좋은 날로 나오지 않아요.'],
    ],
    but: [
      ['For {N} our calendar doesn’t mark it good.', '{N}에게는 달력에 좋은 날로 나오지 않아요.'],
      ['{N}’s calendar doesn’t say good.', '{N}의 달력에는 좋은 날이 아니에요.'],
    ],
  },
} as const satisfies Record<string, Readonly<Record<'too' | 'but', readonly Row[]>>>

/**
 * Says more than the mark: nothing in the letters of the day is hard on this birthday, or, on a slow
 * day, nothing in them helps it. Only where that is true of the day and the year of the birthday.
 */
export const NOTHING_THERE = {
  hard: [
    ['Nothing in it goes against {N}’s birthday.', '{N}의 생일과 부딪히는 건 없는 날이에요.'],
    ['{N}’s birthday has nothing against it.', '{N}의 생일에도 걸리는 게 없어요.'],
  ],
  kind: [
    ['Nothing in it helps {N}’s birthday.', '{N}의 생일을 돕는 건 없는 날이에요.'],
    ['It brings no help for {N}’s birthday.', '{N}의 생일에 도움이 되는 것도 없어요.'],
  ],
} as const satisfies Record<'hard' | 'kind', readonly Row[]>

/** The same about one of them, as the first sentence. {z} is the animal of the day. */
export const NOTHING_FIRST = {
  hard: [
    'it’s {z} day, and nothing in it goes against {N}’s birthday.',
    '{Z}의 날이에요. {N}의 생일과 부딪히는 건 없어요.',
  ],
  kind: [
    'it’s {z} day, and nothing in it helps {N}’s birthday.',
    '{Z}의 날이에요. {N}의 생일을 돕는 건 없어요.',
  ],
} as const satisfies Record<'hard' | 'kind', Row>

/** The same for both of them. {z} is the animal of the day. */
export const NOTHING_FOR_BOTH = {
  hard: [
    [
      'it’s {z} day, and nothing in it goes against either of your birthdays.',
      '{Z}의 날이에요. 두 분 생일과 부딪히는 건 없어요.',
    ],
    [
      'it’s {z} day, and neither of your birthdays has anything against it.',
      '{Z}의 날이에요. 두 분 생일 어느 쪽에도 걸리는 게 없어요.',
    ],
  ],
  kind: [
    [
      'it’s {z} day, and nothing in it helps either of your birthdays.',
      '{Z}의 날이에요. 두 분 생일을 돕는 건 없어요.',
    ],
    [
      'it’s {z} day, with no helper and no old partner for either of you.',
      '{Z}의 날이에요. 두 분을 돕는 동물도, 오래된 짝도 아니에요.',
    ],
  ],
  /** A few days in a row. */
  kindOf: [
    [
      'nothing in these days helps either of your birthdays.',
      '이 며칠에는 두 분 생일을 돕는 게 없어요.',
    ],
  ],
} as const satisfies Record<string, readonly Row[]>

/** The calendar gives a man and a woman two different marks that day, and we never ask. */
export const CALENDAR_OPEN: readonly Row[] = [
  ['For {N} it could go either way.', '{N}에게는 좋을 수도, 아닐 수도 있어요.'],
  ['For {N} our calendar leaves it open.', '{N}에게는 달력이 확실히 말하지 않는 날이에요.'],
]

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
  'In the old Korean calendar every day has an animal and one of five elements, and so does your birthday. Which animals get along and which don’t is an old rule. The marks are those of our own calendar.',
  '옛 한국 달력에는 날마다 동물 하나와 다섯 원소 가운데 하나가 있어요. 태어난 날도 마찬가지예요. 어떤 동물끼리 사이가 좋고 나쁜지는 오래된 규칙이에요. 좋은 날인지는 저희 달력에 나온 그대로예요.',
]

export const WHY_DAY: Row = ['Why: {s}', '근거: {s}']
