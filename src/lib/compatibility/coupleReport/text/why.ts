/**
 * The small line under every sentence. "Why:" when an old book says so, "Our rule:" when the reading
 * is ours; fill() copies that into the report. At most 25 English words, hours a little more.
 *
 * Planets that stand 60 or 120 degrees apart "line up with" each other. Up to three degrees apart
 * they "sit close to" each other, and only within half a degree they "sit right on" each other.
 */
import type { SajuElement } from '../facts/letters'
import type { MoneyType } from '../facts/habits'
import type { SharedFact } from '../facts/rare'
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
      '근거: 사주에는 사람마다 가장 도움이 되는 기운이 있어요. 두 분은 서로에게 그 기운이 넉넉해요.',
    ],
    short: [
      'In Korean birthday reading each has plenty of what helps the other.',
      '사주에서 서로에게 도움이 되는 기운이 넉넉해요.',
    ],
  },
  'helpful-day-each': {
    why: [
      'Why: in saju one element helps each chart most. Each of you was born on a day of the other one’s.',
      '근거: 사주에는 사람마다 가장 도움이 되는 기운이 있어요. 두 분은 서로에게 그 기운의 날에 태어났어요.',
    ],
    short: [
      'In Korean birthday reading each one’s day helps the other most.',
      '사주에서 서로에게 가장 도움이 되는 날에 태어났어요.',
    ],
  },
  'missing-each': {
    why: [
      'Why: saju sorts your letters into five elements. Each of you has plenty of one the other has none of.',
      '근거: 사주는 글자를 다섯 기운으로 나눠요. 두 분은 서로에게 하나도 없는 기운을 넉넉히 갖고 있어요.',
    ],
    short: [
      'In Korean birthday reading each has the element the other lacks.',
      '사주에서 서로에게 없는 기운을 갖고 있어요.',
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
      'Our rule: we look for six kind meetings between your planets. You have four or more of them.',
      '저희 규칙: 두 분의 별 사이에서 다정한 만남 여섯 가지를 찾아요. 그중 네 가지 이상이 있어요.',
    ],
    short: [
      'Our rule: four of six kind meetings between the planets.',
      '저희 규칙: 별들의 다정한 만남 여섯 가운데 넷이 있어요.',
    ],
  },
  'three-warm': {
    why: [
      'Our rule: we look for six kind meetings between your planets. You have three of them.',
      '저희 규칙: 두 분의 별 사이에서 다정한 만남 여섯 가지를 찾아요. 그중 세 가지가 있어요.',
    ],
    short: [
      'Our rule: three of six kind meetings between the planets.',
      '저희 규칙: 별들의 다정한 만남 여섯 가운데 셋이 있어요.',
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
    'Our rule: how you argue, read from Mars, the planet of temper. Yours are both in {E} signs.',
    '저희 규칙: 다투는 모습은 욱하는 마음의 별 화성으로 봐요. 두 분 다 {E}의 별자리에 있어요.',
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
  화: ['Fire warms the earth.', '불은 흙을 데워요.'],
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

export const WHY_DECIDES = {
  /** {G} feeds or holds {R}. */
  oneWay: [
    'Why: in saju {G}’s birth day is {E} and {R}’s is {F}. {L}',
    '근거: 사주에서 {G}의 태어난 날은 {E}, {R}의 태어난 날은 {F|이에요}. {L}',
  ],
  match: [
    'Why: in saju {P} and {Q} are one of the five classic matches.',
    '근거: 두 분의 그림({P}, {Q})은 사주에서 말하는 다섯 짝 가운데 하나예요.',
  ],
  push: [
    'Why: in saju {P} and {Q} push each other.',
    '근거: 두 분의 그림({P}, {Q})은 사주에서 서로 미는 글자예요.',
  ],
  family: [
    'Why: in saju both your birth days are {E}, one big, one small.',
    '근거: 사주에서 두 분의 태어난 날은 둘 다 {E|이에요}. 하나는 크고 하나는 작아요.',
  ],
  same: [
    'Why: in saju you were both born on a {P} day. It comes around every ten days.',
    '근거: 사주에서 두 분 다 {P}의 날에 태어났어요. 이 날은 열흘마다 돌아와요.',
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
  push: ['In Korean birthday reading these two push each other.', '사주에서 서로 미는 글자예요.'],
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

export const WHY_PHONES = {
  /** The other one was born on a day on which Mercury changed signs. */
  one: [
    'Why: {N}’s Mercury, the planet of messages, is in {S}.',
    '근거: 연락의 별 수성이 {N}은 {S}에 있어요.',
  ],
  two: [
    'Why: Mercury, the planet of messages, is in {S} for {A} and in {T} for {B}.',
    '근거: 연락의 별 수성이 {A}은 {S}, {B}은 {T}에 있어요.',
  ],
  same: [
    'Why: Mercury, the planet of messages, is in {S} for both of you.',
    '근거: 연락의 별 수성이 두 분 다 {S}에 있어요.',
  ],
  again: [
    'Our rule: Mercury again, as with your phones.',
    '저희 규칙: 연락처럼 이것도 수성으로 봐요.',
  ],
} as const satisfies Record<string, Row>

export const WHY_HOURS = {
  two: [
    'Our rule: best hours by your birth day’s animal, not the year’s. {A}’s {X} has {H}, {B}’s {Y} {I}.',
    '저희 규칙: 기운 나는 시간은 띠가 아니라 태어난 날의 동물로 봐요. {A}은 {X}, {H}. {B}은 {Y}, {I}.',
  ],
  same: [
    'Our rule: best hours by your birth day’s animal, not the year’s. You both have the {X}: {H}.',
    '저희 규칙: 기운 나는 시간은 띠가 아니라 태어난 날의 동물로 봐요. 두 분 다 {X}, {H}예요.',
  ],
  between: [
    'Our rule: halfway between {A}’s best hours and {B}’s.',
    '저희 규칙: {A}의 기운 나는 시간과 {B}의 시간 사이예요.',
  ],
  inside: [
    'Our rule: one of the hours you both like best.',
    '저희 규칙: 두 분 다 기운이 나는 시간이에요.',
  ],
  near: [
    'Our rule: as close to your best hours as a normal day allows.',
    '저희 규칙: 두 분의 기운 나는 시간에 제일 가까운 낮 시간이에요.',
  ],
} as const satisfies Record<string, Row>

const GO_FIRST: Row = [
  'Our rule: a quick Mars, the planet of temper, goes first, and so does a big picture like a tree.',
  '저희 규칙: 욱하는 마음의 별 화성이 빠른 별자리에 있고 태어난 날의 그림이 크면 먼저 나서요.',
]
const goFirst = (en: string, ko: string): Row => [`${GO_FIRST[0]} ${en}`, `${GO_FIRST[1]} ${ko}`]

export const WHY_START = {
  goBoth: goFirst('Each of you has both.', '두 분 다 둘 다 맞아요.'),
  waitBoth: goFirst('Neither of you has either.', '두 분 다 하나도 안 맞아요.'),
  goWait: goFirst('{G} has both, {W} neither.', '{G}은 둘 다 맞고, {W}은 하나도 안 맞아요.'),
  goSometimes: goFirst('{G} has both, {S} only one.', '{G}은 둘 다 맞고, {S}은 하나만 맞아요.'),
  waitSometimes: goFirst(
    '{S} has only one, {W} neither.',
    '{S}은 하나만 맞고, {W}은 하나도 안 맞아요.'
  ),
} as const satisfies Record<string, Row>

/**
 * One sentence with the names in it, so that no half of it is the same in every report. {x} and {y}
 * come from MONEY_CLAUSE.
 */
export const WHY_MONEY = {
  two: [
    'Our rule: saju finds {x} in {A}’s chart and {y} in {B}’s.',
    '저희 규칙: 사주로 보면 {A}에게는 {x}, {B}에게는 {y}.',
  ],
  same: [
    'Our rule: saju finds {x} in each of your charts.',
    '저희 규칙: 사주로 보면 두 분 다 {x}.',
  ],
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

export const WHY_ARGUMENT = {
  two: [
    'Our rule: how you argue, read from Mars, the planet of temper, in {S} for {A} and in {T} for {B}.',
    '저희 규칙: 다투는 모습은 욱하는 마음의 별 화성으로 보는데, {A}은 {S}, {B}은 {T}예요.',
  ],
  same: [
    'Our rule: how you argue, read from Mars, the planet of temper, in {S} for both of you.',
    '저희 규칙: 다투는 모습은 욱하는 마음의 별 화성으로 보는데, 두 분 다 {S}예요.',
  ],
  /** When Mars opened the report. */
  againTwo: [
    'Our rule: Mars again, in {S} for {A} and in {T} for {B}.',
    '저희 규칙: 이번에도 화성인데, {A}은 {S}, {B}은 {T}예요.',
  ],
  againSame: [
    'Our rule: Mars again, in {S} for both of you.',
    '저희 규칙: 이번에도 화성인데, 두 분 다 {S}예요.',
  ],
} as const satisfies Record<string, Row>

/* -------------------------------------------------- what each one gives -- */

export const WHY_GIVES = {
  lackSky: [
    'Why: Sun, Moon, Mercury, Venus and Mars: {A} has {C} of these five in {E} signs, {g}. {B} has none.',
    '근거: 태양, 달, 수성, 금성, 화성 가운데 {A}은 {C}개가 {g} {E}의 별자리에 있어요. {B}은 하나도 없고요.',
  ],
  lackSaju: [
    'Why: saju sorts your letters into five elements. {A} has {C} in {E}, {B} has none.',
    '근거: 사주는 글자를 다섯 기운으로 나눠요. {A}은 {E}의 글자가 {C}개, {B}은 하나도 없어요.',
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
    '근거: 사주에서 {B}에게 가장 도움이 되는 기운은 {E|이고}, {A}은 바로 그 기운의 날에 태어났어요.',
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
