/**
 * The small line under every sentence, always "Why:" and always in everyday words, at most 27 of them
 * in English. The names of signs and planets, and whether the rule is an old one or ours, stand one
 * tap away under "How we know": the rows of HOW.
 *
 * Planets that stand 60 or 120 degrees apart "line up with" each other. Up to three degrees apart
 * they "sit close to" each other, and only within half a degree they "sit right on" each other.
 */
import type { SajuElement } from '../facts/letters'
import type { MoneyType } from '../facts/habits'
import type { SharedFact } from '../facts/rare'
import type { Sign } from '../facts/sky'
import type { DayPicture } from '../types'
import type { Row } from './fill'

/**
 * Under the headline. `short` is for the picture: at most 12 words, no number, no "Why:". The
 * picture travels alone, so it never says "saju". The first reason of a report that does gets the
 * plain words from write/explain.ts.
 */
export const WHY_SHARED: Readonly<Record<SharedFact, { why: Row; short: Row }>> = {
  'same-date': {
    why: [
      'Why: you were born on the same day of the same year.',
      '근거: 두 분은 같은 해 같은 날에 태어났어요.',
    ],
    short: [
      'Both were born on the same day of the same year.',
      '둘 다 같은 해 같은 날에 태어났어요.',
    ],
  },
  'same-birthday': {
    why: [
      'Why: your birthdays fall on the same day of the year.',
      '근거: 두 분은 생일이 같은 날이에요.',
    ],
    short: ['Both birthdays fall on the same day of the year.', '둘의 생일이 같은 날이에요.'],
  },
  'both-full-moon': {
    why: [
      'Why: the Moon was full, or within a day of it, at both births.',
      '근거: 두 분 다 보름달이 떴거나, 보름에서 하루 안쪽인 때에 태어났어요.',
    ],
    short: ['Both were born at a full Moon.', '둘 다 보름달이 뜬 때에 태어났어요.'],
  },
  'full-and-new-moon': {
    why: [
      'Why: {A} was born at a full Moon, {B} at a new one.',
      '근거: {A}은 보름달이 뜬 때에, {B}은 달이 안 보이는 때에 태어났어요.',
    ],
    short: [
      'One born at a full Moon, the other at a new one.',
      '한 사람은 보름달에, 한 사람은 달이 안 보이는 때에 태어났어요.',
    ],
  },
  'same-day-sign': {
    why: [
      'Why: in saju your two birth days carry the same pair of letters.',
      '근거: 사주에서 두 분의 태어난 날은 글자 두 개가 똑같아요.',
    ],
    short: [
      'In Korean birthday reading both days carry the same two letters.',
      '사주에서 태어난 날의 두 글자가 똑같아요.',
    ],
  },
  'double-match': {
    why: [
      'Why: each birth day has two letters in saju. Yours match twice, above and below.',
      '근거: 사주에서 태어난 날은 글자가 둘이에요. 두 분은 위아래 글자가 다 짝이에요.',
    ],
    short: [
      'In Korean birthday reading these days match twice, above and below.',
      '사주에서 태어난 날이 위아래로 다 짝이에요.',
    ],
  },
  'push-and-pull': {
    why: [
      'Why: each birth day has two letters in saju. Your upper ones push each other, your lower ones pull.',
      '근거: 사주에서 태어난 날은 글자가 둘이에요. 두 분은 윗글자끼리 밀고, 아랫글자끼리 끌어당겨요.',
    ],
    short: [
      'In Korean birthday reading one pair of letters pushes, one pulls.',
      '사주에서 윗글자끼리 밀고, 아랫글자끼리 끌어당겨요.',
    ],
  },
  'in-each-seat': {
    why: [
      'Why: in saju half of your birth day stands for the person closest to you. In both of yours it’s the other one’s letter.',
      '근거: 사주에서 태어난 날의 절반은 가장 가까운 사람의 자리예요. 두 분 다 그 자리에 서로의 글자가 있어요.',
    ],
    short: [
      'In Korean birthday reading each stands in the other’s closest place.',
      '사주에서 서로의 가장 가까운 자리에 있어요.',
    ],
  },
  'match-each-seat': {
    why: [
      'Why: in saju half of your birth day stands for the person closest to you. In both of yours it matches the other one.',
      '근거: 사주에서 태어난 날의 절반은 가장 가까운 사람의 자리예요. 두 분 다 그 자리가 서로의 글자와 짝이에요.',
    ],
    short: [
      'In Korean birthday reading each matches the other’s closest place.',
      '사주에서 서로의 가장 가까운 자리와 짝이에요.',
    ],
  },
  'helper-each': {
    why: [
      'Why: saju names a few animals that help you. {A}’s birth day brings one for {B}, and {B}’s one for {A}.',
      '근거: 사주에는 나를 돕는 동물이 있어요. 두 분은 서로를 돕는 동물의 날에 태어났어요.',
    ],
    short: [
      'In Korean birthday reading each brings the animal that helps the other.',
      '사주에서 서로를 돕는 동물의 날에 태어났어요.',
    ],
  },
  'most-helpful-each': {
    why: [
      'Why: in saju one element helps each chart most. Each of you has plenty of the other one’s.',
      '근거: 사주는 나무, 불, 흙, 쇠, 물로 봐요. 그중 나를 가장 돕는 하나를 두 분은 서로 넉넉히 갖고 있어요.',
    ],
    short: [
      'In Korean birthday reading each has plenty of what helps the other.',
      '사주에서 서로를 가장 돕는 것을 넉넉히 갖고 있어요.',
    ],
  },
  'helpful-day-each': {
    why: [
      'Why: in saju one element helps each chart most. Each of you was born on a day of the other one’s.',
      '근거: 사주는 나무, 불, 흙, 쇠, 물로 봐요. 두 분은 그중 서로를 가장 돕는 하나의 날에 태어났어요.',
    ],
    short: [
      'In Korean birthday reading each one’s day helps the other most.',
      '사주에서 서로에게 가장 도움이 되는 날에 태어났어요.',
    ],
  },
  'missing-each': {
    why: [
      'Why: saju sorts your letters into five elements. Each of you has plenty of one the other has none of.',
      '근거: 사주는 글자를 나무, 불, 흙, 쇠, 물로 나눠요. 두 분은 서로에게 하나도 없는 것을 넉넉히 갖고 있어요.',
    ],
    short: [
      'In Korean birthday reading each has the element the other lacks.',
      '사주에서 서로에게 없는 것을 갖고 있어요.',
    ],
  },
  'missing-sky-each': {
    why: [
      'Why: signs come in fire, earth, air and water. Each of you has plenty of one the other has none of.',
      '근거: 별자리는 불, 흙, 공기, 물로 나뉘어요. 두 분은 서로에게 하나도 없는 것을 넉넉히 갖고 있어요.',
    ],
    short: [
      'Each one has the kind of signs the other one lacks.',
      '서로에게 없는 별자리를 넉넉히 갖고 있어요.',
    ],
  },
  'sun-moon-signs': {
    why: [
      'Why: {A}’s Sun is in the sign of {B}’s Moon, and {B}’s Sun in the sign of {A}’s Moon.',
      '근거: {A}의 태양은 {B}의 달과, {B}의 태양은 {A}의 달과 같은 별자리에 있어요.',
    ],
    short: [
      'Sun and Moon share a sign, both ways round.',
      '태양과 달이 서로 같은 별자리에 있어요.',
    ],
  },
  'moon-venus-signs': {
    why: [
      'Why: {A}’s Moon is in the sign of {B}’s Venus, and {B}’s Moon in the sign of {A}’s Venus.',
      '근거: {A}의 달은 {B}의 금성과, {B}의 달은 {A}의 금성과 같은 별자리에 있어요.',
    ],
    short: [
      'Moon and Venus share a sign, both ways round.',
      '달과 금성이 서로 같은 별자리에 있어요.',
    ],
  },
  'venus-mars-signs': {
    why: [
      'Why: {A}’s Venus is in the sign of {B}’s Mars, and {B}’s Venus in the sign of {A}’s Mars.',
      '근거: {A}의 금성은 {B}의 화성과, {B}의 금성은 {A}의 화성과 같은 별자리에 있어요.',
    ],
    short: [
      'Venus and Mars share a sign, both ways round.',
      '금성과 화성이 서로 같은 별자리에 있어요.',
    ],
  },
  'sun-venus-signs': {
    why: [
      'Why: {A}’s Sun is in the sign of {B}’s Venus, and {B}’s Sun in the sign of {A}’s Venus.',
      '근거: {A}의 태양은 {B}의 금성과, {B}의 태양은 {A}의 금성과 같은 별자리에 있어요.',
    ],
    short: [
      'Sun and Venus share a sign, both ways round.',
      '태양과 금성이 서로 같은 별자리에 있어요.',
    ],
  },
  'three-signs': {
    why: [
      'Why: Sun, Moon, Mercury, Venus and Mars: at least three of these five stand in the same signs for both of you.',
      '근거: 태양, 달, 수성, 금성, 화성 가운데 셋 이상이 두 분 다 같은 별자리에 있어요.',
    ],
    short: [
      'Three of five planets stand in the same signs for both.',
      '다섯 별 가운데 셋이 같은 별자리에 있어요.',
    ],
  },
  'four-warm': {
    why: [
      'Why: two people’s planets can match in six good ways. You have at least four of them.',
      '근거: 두 사람의 별이 잘 맞는 방법이 여섯 가지 있어요. 두 분은 그중 네 가지 이상이 맞아요.',
    ],
    short: [
      'At least four of six good matches between the planets.',
      '별끼리 잘 맞는 여섯 가지 가운데 네 가지 이상이 맞아요.',
    ],
  },
  'three-warm': {
    why: [
      'Why: two people’s planets can match in six good ways. You have three of them.',
      '근거: 두 사람의 별이 잘 맞는 방법이 여섯 가지 있어요. 두 분은 그중 세 가지가 맞아요.',
    ],
    short: [
      'Three of six good matches between the planets.',
      '별끼리 잘 맞는 여섯 가지 가운데 세 가지가 맞아요.',
    ],
  },
}

/**
 * Two planets of two people. {X} and {Y} are the planets, {x} and {y} what they stand for, with the
 * commas or the brackets already on. The Sun needs no word of explanation.
 */
export const WHY_MEETING = {
  easy: [
    'Why: {A}’s {X}{x} lines up with {B}’s {Y}{y}.',
    '근거: {A}의 {X}{x}과 {B}의 {Y}{y}이 좋은 각도로 이어져요.',
  ],
  easyExact: [
    'Why: {A}’s {X}{x} lines up with {B}’s {Y}{y}, almost to the exact degree.',
    '근거: {A}의 {X}{x}과 {B}의 {Y}{y}이 거의 정확하게 좋은 각도로 이어져요.',
  ],
  same: [
    'Why: {A}’s {X}{x} sits close to {B}’s {Y}{y}.',
    '근거: {A}의 {X}{x}과 {B}의 {Y}{y}이 가까이 있어요.',
  ],
  sameExact: [
    'Why: {A}’s {X}{x} sits right on {B}’s {Y}{y}, almost to the exact degree.',
    '근거: {A}의 {X}{x}과 {B}의 {Y}{y}이 거의 정확하게 같은 자리에 있어요.',
  ],
} as const satisfies Record<string, Row>

/** The same planet twice: Venus and Venus. {X} is "Venus" or "the Moon". */
export const WHY_TWIN_MEETING = {
  easy: ['Why: {X}{y}. {A}’s lines up with {B}’s.', '근거: 두 분의 {X}{y}이 좋은 각도로 이어져요.'],
  easyExact: [
    'Why: {X}{y}. {A}’s lines up with {B}’s, almost to the exact degree.',
    '근거: 두 분의 {X}{y}이 거의 정확하게 좋은 각도로 이어져요.',
  ],
  same: ['Why: {X}{y}. {A}’s sits close to {B}’s.', '근거: 두 분의 {X}{y}이 가까이 있어요.'],
  sameExact: [
    'Why: {X}{y}. {A}’s sits right on {B}’s, almost to the exact degree.',
    '근거: 두 분의 {X}{y}이 거의 정확하게 같은 자리에 있어요.',
  ],
} as const satisfies Record<string, Row>

/** For the picture: no "Why:", at most 12 words, so {y} is empty when the names are long. */
export const SHORT_MEETING = {
  easy: [
    '{A}’s {X} lines up with {B}’s {Y}{y}.',
    '{A}의 {X}과 {B}의 {Y}{y}이 좋은 각도로 이어져요.',
  ],
  same: ['{A}’s {X} sits close to {B}’s {Y}{y}.', '{A}의 {X}과 {B}의 {Y}{y}이 가까이 있어요.'],
  sameExact: [
    '{A}’s {X} sits right on {B}’s {Y}{y}.',
    '{A}의 {X}과 {B}의 {Y}{y}이 같은 자리에 있어요.',
  ],
} as const satisfies Record<string, Row>

/** Only for "Married", when both argue the same way. {E} is fire, earth, air or water. */
export const WHY_ARGUE_ALIKE: { why: Row; short: Row } = {
  why: [
    'Why: Mars, the planet of temper, was in {E} signs for both of you.',
    '근거: 욱하는 마음의 별 화성이 두 분 다 {E}의 별자리에 있었어요.',
  ],
  short: [
    'Mars, the planet of temper, is in {E} signs for both.',
    '욱하는 마음의 별 화성이 둘 다 {E}의 별자리에 있어요.',
  ],
}

/* ------------------------------------------------------------ who decides -- */

/** "Wood feeds fire", by the element that feeds. */
export const FEEDS_LINE: Readonly<Record<SajuElement, Row>> = {
  목: ['Wood feeds fire.', '나무는 불을 키워요.'],
  화: ['Fire feeds earth.', '불은 흙을 키워요.'],
  토: ['Metal comes out of the earth.', '쇠는 흙에서 나와요.'],
  금: ['Metal brings water.', '쇠는 물을 불러요.'],
  수: ['Water feeds wood.', '물은 나무를 키워요.'],
}

/** By the element that holds the other one. */
export const HOLDS_LINE: Readonly<Record<SajuElement, Row>> = {
  목: ['Roots hold the earth.', '나무뿌리는 흙을 붙잡아요.'],
  화: ['Fire shapes metal.', '불은 쇠의 모양을 잡아요.'],
  토: ['Earth gives water its banks.', '흙은 물길을 잡아 줘요.'],
  금: ['Metal trims wood.', '쇠는 나무를 다듬어요.'],
  수: ['Water keeps fire in check.', '물은 불을 다스려요.'],
}

/** {s} is the ending of the row itself (`so` in text/decides.ts). */
export const WHY_DECIDES = {
  /** {G} feeds or holds {R}. */
  oneWay: [
    'Why: in saju {G}’s birth day is {E} and {R}’s is {F}. {L} {s}',
    '근거: 사주에서 {G}의 태어난 날은 {E}, {R}은 {F|이에요}. {L} {s}',
  ],
  match: [
    'Why: in saju {P} and {Q} are one of the five classic matches. {s}',
    '근거: 두 분의 그림({P}, {Q})은 사주에서 말하는 다섯 짝 가운데 하나예요. {s}',
  ],
  push: [
    'Why: in saju {P} and {Q} push each other. {s}',
    '근거: 두 분의 그림({P}, {Q})은 사주에서 서로 미는 사이예요. {s}',
  ],
  family: [
    'Why: in saju both your birth days are {E}, one big, one small. {s}',
    '근거: 사주에서 두 분의 태어난 날은 둘 다 {E|이에요}. 하나는 크고 하나는 작아요. {s}',
  ],
  same: [
    'Why: in saju you were both born on a {P} day. {s}',
    '근거: 사주에서 두 분 다 {P}의 날에 태어났어요. {s}',
  ],
} as const satisfies Record<string, Row>

export const SHORT_DECIDES = {
  oneWay: [
    'In Korean birthday reading {G} is {E}, {R} is {F}.',
    '사주에서 {G}은 {E}, {R}은 {F|이에요}.',
  ],
  match: [
    'In Korean birthday reading this is one of five classic matches.',
    '사주에서 말하는 다섯 짝 가운데 하나예요.',
  ],
  push: ['In Korean birthday reading these two push each other.', '사주에서 서로 미는 사이예요.'],
  family: [
    'In Korean birthday reading both are {E}, one big, one small.',
    '사주에서 둘 다 {E|이에요}. 하나는 크고 하나는 작아요.',
  ],
  same: [
    'In Korean birthday reading both were born on a {P} day.',
    '사주에서 둘 다 {P}의 날에 태어났어요.',
  ],
} as const satisfies Record<string, Row>

/** "on a tree day" */
export const PICTURE_DAY: Readonly<Record<DayPicture, Row>> = {
  tree: ['tree', '큰 나무'],
  flower: ['flower', '꽃'],
  sun: ['sun', '해'],
  candle: ['candle', '촛불'],
  mountain: ['mountain', '산'],
  garden: ['garden', '밭'],
  steel: ['steel', '쇠'],
  jewel: ['jewel', '보석'],
  river: ['river', '강'],
  rain: ['rain', '비'],
}

/* --------------------------------------------------------- a normal week -- */

/** {g} and {h}: what the sign of the first and of the second one is like, from PHONE_GLOSS. */
export const WHY_PHONES = {
  /** The other one was born on a day on which Mercury changed signs. */
  one: [
    'Why: the planet of messages was in {S} for {N}, the sign that {g}.',
    '근거: 연락의 별이 {N}은 {g} {S}에 있었어요.',
  ],
  two: [
    'Why: the planet of messages was in {S} for {A}, the sign that {g}. For {B} it was in {T}, the one that {h}.',
    '근거: 연락의 별이 {A}은 {g} {S}, {B}은 {h} {T}에 있었어요.',
  ],
  same: [
    'Why: the planet of messages was in {S} for both of you, the sign that {g}.',
    '근거: 연락의 별이 두 분 다 {g} {S}에 있었어요.',
  ],
  again: [
    'Why: it’s the planet of messages again, as with your phones.',
    '근거: 연락할 때처럼 이것도 연락의 별로 봤어요.',
  ],
} as const satisfies Record<string, Row>

/** Fits both lines and the shared line of that sign in text/phones.ts. */
export const PHONE_GLOSS: Readonly<Record<Sign, Row>> = {
  Aries: ['keeps it quick', '뭐든 빨리 끝내는'],
  Taurus: ['takes its time', '서두르지 않는'],
  Gemini: ['loves to talk', '수다를 좋아하는'],
  Cancer: ['remembers every word', '한마디도 안 잊는'],
  Leo: ['tells good stories', '얘기를 재밌게 하는'],
  Virgo: ['gets it right', '꼼꼼한'],
  Libra: ['weighs both sides', '양쪽을 다 보는'],
  Scorpio: ['digs deeper', '끝까지 캐묻는'],
  Sagittarius: ['can’t sit still', '가만히 못 있는'],
  Capricorn: ['gets things done', '할 일부터 끝내는'],
  Aquarius: ['is always curious', '궁금한 게 많은'],
  Pisces: ['goes by feeling', '느낌으로 말하는'],
}

export const WHY_HOURS = {
  two: [
    'Why: {A} was born on {x} day and {B} on {y} day. The {X}’s time is {H}, the {Y}’s {I}.',
    '근거: {A}은 {X}의 날, {B}은 {Y}의 날에 태어났어요. {X}의 시간은 {H}, {Y}의 시간은 {I}예요.',
  ],
  same: [
    'Why: you were both born on {x} day, and {H} is the {X}’s time.',
    '근거: 두 분 다 {X}의 날에 태어났고, {H}가 {X}의 시간이에요.',
  ],
  between: [
    'Why: it’s halfway between {A}’s best hours and {B}’s.',
    '근거: {A}의 좋은 시간과 {B}의 좋은 시간 사이예요.',
  ],
  inside: [
    'Why: it’s one of the hours you both like best.',
    '근거: 두 분 다 제일 좋은 시간이에요.',
  ],
  near: [
    'Why: it’s as close to your best hours as a normal day allows.',
    '근거: 두 분의 좋은 시간에 제일 가까운 낮 시간이에요.',
  ],
} as const satisfies Record<string, Row>

/**
 * Who goes first: the reason names what decided it. {G} goes, {W} waits, {S} goes sometimes. {L} is
 * the pair of birth days, from BOTH_DAYS.
 */
export const WHY_START = {
  goBoth: [
    'Why: the planet of drive was in a quick sign for both of you. In saju both birth days are big ones, {L}.',
    '근거: 밀고 나가는 별이 두 분 다 빠른 별자리에 있었어요. 사주에서 태어난 날도 둘 다 커요({L}).',
  ],
  waitBoth: [
    'Why: the planet of drive was in a slow sign for both of you. In saju both birth days are small ones, {L}.',
    '근거: 밀고 나가는 별이 두 분 다 느린 별자리에 있었어요. 사주에서 태어난 날도 둘 다 작아요({L}).',
  ],
  goWait: [
    'Why: the planet of drive was in a quick sign for {G} and in a slow one for {W}. In saju {G}’s birth day is big, {W}’s small.',
    '근거: 밀고 나가는 별이 {G}은 빠른 별자리, {W}은 느린 별자리에 있었어요. 사주에서 태어난 날도 {G}은 크고 {W}은 작아요.',
  ],
  /** {S} has the quick sign, but a small day. */
  goSometimesQuick: [
    'Why: the planet of drive was in a quick sign for both of you. But in saju {G}’s birth day is big, {S}’s small.',
    '근거: 밀고 나가는 별은 두 분 다 빠른 별자리에 있었어요. 그런데 사주에서 태어난 날이 {G}은 크고 {S}은 작아요.',
  ],
  /** {S} has a big day, but a slow sign. */
  goSometimesBig: [
    'Why: in saju both birth days are big ones. But the planet of drive was in a quick sign for {G} and in a slow one for {S}.',
    '근거: 사주에서 태어난 날은 둘 다 커요. 그런데 밀고 나가는 별이 {G}은 빠른 별자리, {S}은 느린 별자리에 있었어요.',
  ],
  waitSometimesQuick: [
    'Why: the planet of drive was in a quick sign for {S} and in a slow one for {W}.',
    '근거: 밀고 나가는 별이 {S}은 빠른 별자리, {W}은 느린 별자리에 있었어요.',
  ],
  waitSometimesBig: [
    'Why: in saju {S}’s birth day is a big one, {P}. {W}’s is a small one, {Q}.',
    '근거: 사주에서 {S}의 태어난 날은 큰 날, {P|이에요}. {W}은 작은 날, {Q|이에요}.',
  ],
} as const satisfies Record<string, Row>

export const BOTH_DAYS = {
  two: ['{P} and {Q}', '{P|과} {Q}'],
  same: ['{P} both times', '둘 다 {P}'],
} as const satisfies Record<string, Row>

/**
 * One sentence with the names in it, so that no half of it is the same in every report. {x} and {y}
 * come from MONEY_CLAUSE.
 */
export const WHY_MONEY = {
  two: [
    'Why: saju finds {x} in {A}’s chart and {y} in {B}’s.',
    '근거: 사주로 보면 {A}에게는 {x}, {B}에게는 {y}.',
  ],
  same: ['Why: saju finds {x} in each of your charts.', '근거: 사주로 보면 두 분 다 {x}.'],
} as const satisfies Record<string, Row>

/**
 * What a chart says about money. "only" and "no" just when every letter agrees, the hidden ones
 * included. mid and end are the Korean endings in the middle and at the end of the sentence.
 */
export const MONEY_CLAUSE: Readonly<
  Record<MoneyType, Readonly<Record<'sure' | 'mostly', { en: string; mid: string; end: string }>>>
> = {
  steady: {
    sure: {
      en: 'only steady money',
      mid: '꾸준한 돈의 글자만 있고',
      end: '꾸준한 돈의 글자만 있어요',
    },
    mostly: {
      en: 'mostly steady money',
      mid: '꾸준한 돈의 글자가 더 많고',
      end: '꾸준한 돈의 글자가 더 많아요',
    },
  },
  quick: {
    sure: {
      en: 'only quick money',
      mid: '빠른 돈의 글자만 있고',
      end: '빠른 돈의 글자만 있어요',
    },
    mostly: {
      en: 'mostly quick money',
      mid: '빠른 돈의 글자가 더 많고',
      end: '빠른 돈의 글자가 더 많아요',
    },
  },
  mixed: {
    sure: {
      en: 'both steady and quick money',
      mid: '꾸준한 돈과 빠른 돈의 글자가 다 있고',
      end: '꾸준한 돈과 빠른 돈의 글자가 다 있어요',
    },
    mostly: {
      en: 'both steady and quick money',
      mid: '꾸준한 돈과 빠른 돈의 글자가 다 있고',
      end: '꾸준한 돈과 빠른 돈의 글자가 다 있어요',
    },
  },
  shares: {
    sure: {
      en: 'more letters for friends than for money',
      mid: '돈보다 친구를 뜻하는 글자가 더 많고',
      end: '돈보다 친구를 뜻하는 글자가 더 많아요',
    },
    mostly: {
      en: 'more letters for friends than for money',
      mid: '돈보다 친구를 뜻하는 글자가 더 많고',
      end: '돈보다 친구를 뜻하는 글자가 더 많아요',
    },
  },
  none: {
    sure: { en: 'no letter for money', mid: '돈의 글자가 없고', end: '돈의 글자가 없어요' },
    mostly: {
      en: 'only a trace of money',
      mid: '돈의 글자가 조금뿐이고',
      end: '돈의 글자가 조금뿐이에요',
    },
  },
}

/** {B}'s family, {A}'s birth day. */
export const WHY_FAMILY = {
  partner: [
    'Why: in saju your birth year stands for your family. {B}’s is the {Y}, and {A}’s birth day is its classic partner, the {X}.',
    '근거: 사주에서 태어난 해는 가족의 자리예요. {B}은 {Y}띠이고, {A}은 {Y}의 짝인 {X}의 날에 태어났어요.',
  ],
  team: [
    'Why: in saju your birth year stands for your family. {B}’s is the {Y}, and {A}’s birth day is from its team, the {X}.',
    '근거: 사주에서 태어난 해는 가족의 자리예요. {B}은 {Y}띠이고, {A}은 같은 편인 {X}의 날에 태어났어요.',
  ],
  same: [
    'Why: in saju your birth year stands for your family. {B}’s is the {Y}, and so is {A}’s birth day.',
    '근거: 사주에서 태어난 해는 가족의 자리예요. {B}은 {Y}띠이고, {A}도 {Y}의 날에 태어났어요.',
  ],
} as const satisfies Record<string, Row>

/* ----------------------------------------------------------- the argument -- */

/** {g} and {h}: what the sign of the first and of the second one is like, from TEMPER_GLOSS. */
export const WHY_ARGUMENT = {
  two: [
    'Why: the planet of temper was in {S} for {A}, the sign that {g}. For {B} it was in {T}, the one that {h}.',
    '근거: 욱하는 마음의 별이 {A}은 {g} {S}, {B}은 {h} {T}에 있었어요.',
  ],
  same: [
    'Why: the planet of temper was in {S} for both of you, the sign that {g}.',
    '근거: 욱하는 마음의 별이 두 분 다 {g} {S}에 있었어요.',
  ],
} as const satisfies Record<string, Row>

/** Explains every beginning of that sign in text/argue.ts. */
export const TEMPER_GLOSS: Readonly<Record<Sign, Row>> = {
  Aries: ['hates to wait', '기다리기 싫어하는'],
  Taurus: ['won’t be pushed', '떠밀리기 싫어하는'],
  Gemini: ['wants to be heard', '들어 주길 바라는'],
  Cancer: ['notices every slight', '작은 일에도 서운해하는'],
  Leo: ['likes to look good', '멋져 보이고 싶은'],
  Virgo: ['sees every detail', '작은 것까지 보는'],
  Libra: ['wants it fair', '공평한 걸 좋아하는'],
  Scorpio: ['can’t stand secrets', '비밀을 못 참는'],
  Sagittarius: ['hates being told what to do', '간섭을 싫어하는'],
  Capricorn: ['does its share', '맡은 일을 다 하는'],
  Aquarius: ['does it its own way', '자기 방식대로 하는'],
  Pisces: ['hopes you’ll notice', '알아채 주길 바라는'],
}

/* -------------------------------------------------- what each one gives -- */

export const WHY_GIVES = {
  lackSky: [
    'Why: Sun, Moon, Mercury, Venus and Mars: {A} has {C} of these five in {E} signs, {g}. {B} has none.',
    '근거: 태양, 달, 수성, 금성, 화성 가운데 {A}은 {C}개가 {g} {E}의 별자리에 있어요. {B}은 하나도 없고요.',
  ],
  lackSaju: [
    'Why: saju sorts your letters into five elements. {A} has {C} in {E}, {B} has none.',
    '근거: 사주는 글자를 나무, 불, 흙, 쇠, 물로 나눠요. {A}은 {E}의 글자가 {C}개, {B}은 하나도 없어요.',
  ],
  helper: [
    'Why: saju names two animals that help {B} most. One is the {X}, and {A} was born on its day.',
    '근거: 사주에는 {B}을 가장 잘 돕는 동물이 둘 있어요. 그중 하나가 {X|이고}, {A}이 그날 태어났어요.',
  ],
  seat: [
    'Why: in saju half of your birth day stands for the person closest to you. {B}’s half holds {P}, and {A} is {Q}.',
    '근거: 사주에서 태어난 날의 절반은 가장 가까운 사람의 자리예요. {B}의 그 자리에는 {P|이} 있고, {A}이 바로 {P|이에요}.',
  ],
  /** The giver has no name, so the sentences call that person "the Rain" already. */
  seatUnnamed: [
    'Why: in saju half of your birth day stands for the person closest to you. {B}’s half holds {P}, and that’s {A}.',
    '근거: 사주에서 태어난 날의 절반은 가장 가까운 사람의 자리예요. {B}의 그 자리에는 {P|이} 있어요. 바로 {A}이에요.',
  ],
  helpful: [
    'Why: in saju one element helps {B} most. It’s {E}, and {A} was born on its day.',
    '근거: 사주에서 {B}에게 가장 도움이 되는 건 {E|이고}, {A}은 바로 {E}의 날에 태어났어요.',
  ],
  day: [
    'Why: in saju {A} was born on the day of {P} and {X}, {k}.',
    '근거: 사주에서 {A}의 태어난 날은 {P|과} {X}의 날, {k}이에요.',
  ],
  sameDay: ['Why: the same day in saju, for both of you.', '근거: 사주에서 두 분은 같은 날이에요.'],
} as const satisfies Record<string, Row>

/* ------------------------------------------------------------ one text each -- */

export const WHY_NOTES = {
  two: [
    'Why: each text follows the other one’s Venus, the planet of affection, {S} for {A} and {T} for {B}.',
    '근거: 받는 사람의 금성, 애정의 별로 골랐는데, {A}은 {S}, {B}은 {T}예요.',
  ],
  same: [
    'Why: Venus, the planet of affection, is in {S} for both of you.',
    '근거: 애정의 별 금성이 두 분 다 {S}에 있어요.',
  ],
  /** Venus changed signs on both birthdays, and both times are missing. */
  none: [
    'Why: we pick a text by Venus, and Venus changed signs on both of these days.',
    '근거: 보낼 한 통은 금성으로 고르는데, 두 날 모두 금성이 별자리를 옮겼어요.',
  ],
  one: [
    'Why: {N}’s Venus, the planet of affection, is in {S}.',
    '근거: 애정의 별 금성이 {N}은 {S}에 있어요.',
  ],
  friendsTwo: [
    'Why: each text follows the other one’s Venus, the planet of what we like, {S} for {A} and {T} for {B}.',
    '근거: 받는 사람의 금성, 좋아하는 것의 별로 골랐는데, {A}은 {S}, {B}은 {T}예요.',
  ],
  friendsSame: [
    'Why: Venus, the planet of what we like, is in {S} for both of you.',
    '근거: 좋아하는 것의 별 금성이 두 분 다 {S}에 있어요.',
  ],
  friendsOne: [
    'Why: {N}’s Venus, the planet of what we like, is in {S}.',
    '근거: 좋아하는 것의 별 금성이 {N}은 {S}에 있어요.',
  ],
} as const satisfies Record<string, Row>

/* ----------------------------------------------------------- how we know -- */

/** Ends every "How we know" of a reading that is ours and in no old book. */
export const OWN_RULE: Row = [
  'This part is our own rule, not an old one.',
  '이 부분은 옛 책이 아니라 저희가 만든 규칙이에요.',
]

/** One tap away: the real names behind the everyday words of a reason. */
export const HOW = {
  decides: [
    'In saju {A}’s birth day is {P} and {B}’s is {Q}. How two days meet is an old rule. The scene is ours.',
    '사주에서 {A}의 태어난 날은 {P}, {B}은 {Q|이에요}. 두 날이 어떻게 만나는지는 오래된 규칙이고, 장면은 저희가 썼어요.',
  ],
  decidesSame: [
    'In saju both birth days are {P}. How two days meet is an old rule. The scene is ours.',
    '사주에서 두 분의 태어난 날은 둘 다 {P|이에요}. 두 날이 어떻게 만나는지는 오래된 규칙이고, 장면은 저희가 썼어요.',
  ],
  phones: [
    'That planet is Mercury. Reading how somebody talks from it is old. The scenes are ours.',
    '그 별은 수성이에요. 수성으로 말하는 모습을 보는 건 오래된 방법이고, 장면은 저희가 썼어요.',
  ],
  phonesAgain: ['That planet is Mercury.', '그 별은 수성이에요.'],
  hours: [
    'In the old Korean day every animal has two hours. We take the animal of the birth day, not of the birth year.',
    '옛날 시간으로는 동물마다 자기 시간이 두 시간씩 있어요. 저희는 띠가 아니라 태어난 날의 동물로 봐요.',
  ],
  start: [
    'That planet is Mars, in {S} for {A} and in {T} for {B}. Quick signs are fire and air. Big days are the Tree, the Sun, the Mountain, the Steel and the River.',
    '그 별은 화성이고, {A}은 {S}, {B}은 {T}에 있었어요. 빠른 별자리는 불과 공기예요. 큰 날은 큰 나무, 해, 산, 쇠, 강이에요.',
  ],
  money: [
    'Saju has letters for money that comes every month and for money that comes in a rush. We count them.',
    '사주에는 다달이 들어오는 돈의 글자와 한꺼번에 들어오는 돈의 글자가 있어요. 저희는 그 수를 세요.',
  ],
  argument: [
    'That planet is Mars. We read from it what sets somebody off, what they say and what they hear.',
    '그 별은 화성이에요. 무엇에 욱하는지, 뭐라고 말하고 어떻게 듣는지를 화성으로 봐요.',
  ],
  warm: [
    'The six: Sun and Moon, Venus and Mars, Moon and Venus, Sun and Venus, Venus and Venus, Moon and Moon.',
    '여섯 가지는 태양과 달, 금성과 화성, 달과 금성, 태양과 금성, 금성과 금성, 달과 달이에요.',
  ],
  alike: [
    'Mars was in {S} for {A} and in {T} for {B}. We read from it how somebody argues.',
    '화성이 {A}은 {S}, {B}은 {T}에 있었어요. 저희는 다투는 모습을 화성으로 봐요.',
  ],
  months: [
    'In saju every month has two letters. We add up what they help and what they press on in your two charts.',
    '사주에서는 달마다 글자가 두 개 있어요. 두 분의 사주에서 그 글자가 돕는 것과 누르는 것을 더해요.',
  ],
} as const satisfies Record<string, Row>
