/**
 * The small line under every sentence, always "Why:" and always in everyday words, at most 27 of them
 * in English. It names what it counts: the planet with what it stands for, its sign, the element, the
 * animal. A sign is described with the same words wherever the same planet is read (the *_GLOSS
 * tables), and one kind of sign with the same words for the same planet (KIND_RULE in text/easy.ts).
 *
 * One tap away, in HOW, stands only what adds something: the list behind a number, what an animal's
 * hour is. That the scenes are ours is said once, at "Where this comes from" (OUR_RULES in
 * text/fixed.ts), not under every sentence.
 *
 * Planets that stand 60 or 120 degrees apart, give or take one, "line up with" each other. Planets
 * in one spot, give or take one degree, "sit close to" each other.
 */
import type { SajuElement } from '../facts/letters'
import type { MoneyType } from '../facts/habits'
import type { MeetingPair, SharedFact } from '../facts/rare'
import type { Sign } from '../facts/sky'
import type { DayPicture } from '../types'
import type { Row } from './fill'

/**
 * Under the headline. `short` is for the picture: at most 12 words, no number, no "Why:". The
 * picture travels alone, so it never says "saju". The first reason of a report that does gets the
 * plain words from write/explain.ts.
 *
 * {E} and {F} are elements: the one that helps {A} most, or that {A} has none of, and the same for
 * {B}. `alike` stands there when that is one element for both. {X} and {Y} are the animals of the
 * two birth days.
 */
export interface SharedReason {
  why: Row
  short: Row
  alike?: { why: Row; short: Row }
}
export const WHY_SHARED: Readonly<Record<SharedFact, SharedReason>> = {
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
      'Why: saju gives everybody two helper animals. {A}’s day, the {X}, is one of {B}’s, and {B}’s day, the {Y}, is one of {A}’s.',
      '근거: 사주에는 누구에게나 나를 돕는 동물이 둘 있어요. {A}의 날 {X|은} {B}을, {B}의 날 {Y|은} {A}을 도와요.',
    ],
    short: [
      'In Korean birthday reading each brings the animal that helps the other.',
      '사주에서 서로를 돕는 동물의 날에 태어났어요.',
    ],
    alike: {
      why: [
        'Why: saju gives everybody two helper animals. You were both born on {x} day, and the {X} helps each of you.',
        '근거: 사주에는 누구에게나 나를 돕는 동물이 둘 있어요. 두 분 다 {X}의 날에 태어났고, {X|이} 두 분을 도와요.',
      ],
      short: [
        'In Korean birthday reading each brings the animal that helps the other.',
        '사주에서 서로를 돕는 동물의 날에 태어났어요.',
      ],
    },
  },
  'most-helpful-each': {
    why: [
      'Why: in saju {A}’s chart needs {E} most, and {B} has plenty of it. {B}’s chart needs {F}, and {A} has plenty.',
      '근거: 사주에서 {A}에게는 {E|이} 가장 필요한데, {B}에게 넉넉해요. {B}에게 필요한 {F|은} {A}에게 넉넉하고요.',
    ],
    short: [
      'In Korean birthday reading, one needs {E}, one {F}. Each brings plenty.',
      '사주에서 한 사람은 {E|이}, 한 사람은 {F|이} 필요한데, 서로 넉넉히 갖고 있어요.',
    ],
    alike: {
      why: [
        'Why: in saju both your charts need {E} most, and each of you brings plenty of it for the other.',
        '근거: 사주에서 두 분 다 {E|이} 가장 필요한데, 서로에게 넉넉히 있어요.',
      ],
      short: [
        'In Korean birthday reading both need {E}. Each brings plenty.',
        '사주에서 둘 다 {E|이} 필요한데, 서로 넉넉히 갖고 있어요.',
      ],
    },
  },
  'helpful-day-each': {
    why: [
      'Why: in saju {A}’s chart needs {E} most, and {B} was born on {e} day. {B}’s needs {F}, and {A} was born on {f} day.',
      '근거: 사주에서 {A}에게는 {E|이} 가장 필요한데, {B}이 {E}의 날에 태어났어요. {B}에게는 {F|이} 필요한데, {A}이 {F}의 날에 태어났고요.',
    ],
    short: [
      'In Korean birthday reading, one needs {E}, one {F}. Each brings it.',
      '사주에서 한 사람은 {E|이}, 한 사람은 {F|이} 필요한데, 서로 그 날에 태어났어요.',
    ],
    alike: {
      why: [
        'Why: in saju both your charts need {E} most, and you were both born on {e} day.',
        '근거: 사주에서 두 분 다 {E|이} 가장 필요한데, 둘 다 {E}의 날에 태어났어요.',
      ],
      short: [
        'In Korean birthday reading both need {E}, and each brings it.',
        '사주에서 둘 다 {E|이} 필요한데, 서로 그 날에 태어났어요.',
      ],
    },
  },
  'missing-each': {
    why: [
      'Why: saju sorts your letters into five elements. {A} has no {E}, and {B} has plenty. {B} has no {F}, and {A} has plenty.',
      '근거: 사주는 글자를 나무, 불, 흙, 쇠, 물로 나눠요. {A}에게 없는 {E|은} {B}에게, {B}에게 없는 {F|은} {A}에게 넉넉해요.',
    ],
    short: [
      'In Korean birthday reading, one has no {E}, one no {F}.',
      '사주에서 한 사람에게 없는 {E|과} 다른 사람에게 없는 {F|이} 서로에게 있어요.',
    ],
  },
  'missing-sky-each': {
    why: [
      'Why: of Sun, Moon, Mercury, Venus and Mars, {A} has none in {E} signs, and {B} has plenty. With {F} signs it’s the other way around.',
      '근거: 태양, 달, 수성, 금성, 화성을 보면 {A}에게는 {E}의 별자리가 없고 {B}에게는 많아요. {F}의 별자리는 그 반대고요.',
    ],
    short: [
      'One has no {E} signs, the other no {F} signs. Together, both.',
      '한 사람에게는 {E}의 별자리가, 한 사람에게는 {F}의 별자리가 없어요.',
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
 * Two planets of two people that meet, as one sentence that explains the headline: what the second
 * planet stands for, and how {B}'s stands to {A}'s first one. How the two are measured is one tap
 * away. {x} is what the first planet stands for, where the headline needs it.
 */
export const MEETING_IS: Readonly<Record<MeetingPair, { is: Row; x?: Row }>> = {
  'Sun-Moon': { is: ['the Moon is how you calm down', '달은 마음이 쉬는 방식인데'] },
  'Moon-Venus': {
    is: ['Venus is how you show you care', '금성은 마음을 보여 주는 방식인데'],
    x: [', which stands for mood', '기분을 뜻하는 '],
  },
  'Venus-Mars': {
    is: ['Mars is what gets you moving', '화성은 몸을 움직이게 하는 별인데'],
    x: [', the planet of attraction', '끌리는 마음을 뜻하는 '],
  },
  'Sun-Venus': {
    is: ['Venus is what you like in people', '금성은 어떤 사람을 좋아하는지 말해 주는데'],
  },
  'Venus-Venus': { is: ['Venus is what you like', '금성은 뭘 좋아하는지 말해 주는데'] },
  'Moon-Moon': { is: ['the Moon is your mood', '달은 기분을 말해 주는데'] },
  'Mercury-Mercury': { is: ['Mercury is how you talk', '수성은 말하는 방식인데'] },
  'Moon-Mercury': {
    is: ['Mercury is how you find words', '수성은 말로 옮기는 방식인데'],
    x: [', which stands for mood', '기분을 뜻하는 '],
  },
  'Sun-Mercury': { is: ['Mercury is how you find words', '수성은 말로 옮기는 방식인데'] },
  'Mercury-Venus': {
    is: ['Venus is what you like', '금성은 뭘 좋아하는지 말해 주는데'],
    x: [', which is how {A} talks', '말하는 방식인 '],
  },
  'Sun-Mars': { is: ['Mars is how you get things done', '화성은 일을 해내는 방식인데'] },
  'Mars-Mars': { is: ['Mars is how you get things done', '화성은 일을 해내는 방식인데'] },
  'Venus-Jupiter': {
    is: ['Jupiter is what makes you generous', '목성은 손이 커지게 하는 별인데'],
    x: [', which is what {A} likes', '좋아하는 것을 뜻하는 '],
  },
  'Moon-Jupiter': {
    is: ['Jupiter is how you cheer people up', '목성은 남을 웃게 하는 방식인데'],
    x: [', which stands for mood', '기분을 뜻하는 '],
  },
  'Sun-Jupiter': { is: ['Jupiter is how you cheer people on', '목성은 남을 응원하는 방식인데'] },
}

export const WHY_MEETING = {
  easy: [
    'Why: {is}, and {B}’s lines up with {A}’s {X}{x}.',
    '근거: {is}, {B}의 {Y|은} {x}{A}의 {X|과} 잘 맞아요.',
  ],
  same: [
    'Why: {is}, and {B}’s sits close to {A}’s {X}{x}.',
    '근거: {is}, {B}의 {Y|은} {x}{A}의 {X|과} 가까이 있어요.',
  ],
  /** The same planet twice. */
  easyTwin: ['Why: {is}, and yours pull the same way.', '근거: {is}, 두 분은 그게 서로 잘 맞아요.'],
  sameTwin: ['Why: {is}, and yours nearly match.', '근거: {is}, 두 분은 그게 거의 똑같아요.'],
} as const satisfies Record<string, Row>

/** For the picture: no "Why:", at most 12 words, so {y} is empty when the names are long. */
export const SHORT_MEETING = {
  easy: [
    '{A}’s {X} lines up with {B}’s {Y}{y}.',
    '{A}의 {X}과 {B}의 {Y}{y}이 좋은 각도로 이어져요.',
  ],
  same: ['{A}’s {X} sits close to {B}’s {Y}{y}.', '{A}의 {X}과 {B}의 {Y}{y}이 가까이 있어요.'],
  easyTwin: ['{is}. Both pull the same way.', '{is}, 둘이 서로 잘 맞아요.'],
  sameTwin: ['{is}. Both nearly match.', '{is}, 둘이 거의 똑같아요.'],
} as const satisfies Record<string, Row>

/** For the picture, when the headline is what the two do in opposite ways. */
export const SHORT_CONTRAST: Row = [
  '{X}, {x}, is in {S} and in {T}.',
  '{x} {X|이} {A}은 {S}, {B}은 {T}에 있어요.',
]

/** Only for "Married", when both argue the same way. {E} is fire, earth, air or water. */
export const WHY_ARGUE_ALIKE = {
  two: [
    'Why: {A}’s Mars, the planet of temper, is in {S}, {B}’s in {T}. {E} signs {r}.',
    '근거: 욱하는 마음의 별 화성이 {A}은 {S}, {B}은 {T}에 있어요. {E}의 별자리는 {r}.',
  ],
  same: [
    'Why: Mars, the planet of temper, is in {S} for both of you. {E} signs {r}.',
    '근거: 욱하는 마음의 별 화성이 두 분 다 {S}에 있어요. {E}의 별자리는 {r}.',
  ],
  short: [
    'Mars, the planet of temper, is in {E} signs for both.',
    '욱하는 마음의 별 화성이 둘 다 {E}의 별자리에 있어요.',
  ],
} as const satisfies Record<string, Row>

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

/**
 * What a sign is like, after "is in Virgo, which ...", for Venus: it fits every line of that sign in
 * text/pull.ts. Mercury and Mars have their own tables below. Each says the same thing in the words
 * of its part, so that no sign is stubborn in one place and calm in another. The Korean stands before
 * the name of the sign.
 */
export const SIGN_GLOSS: Readonly<Record<Sign, Row>> = {
  Aries: ['hates to wait', '기다리기 싫어하는'],
  Taurus: ['likes things slow and cozy', '느긋하고 편한 걸 좋아하는'],
  Gemini: ['loves to talk', '수다를 좋아하는'],
  Cancer: ['takes things to heart', '작은 일도 마음에 담는'],
  Leo: ['likes to be noticed', '알아봐 주는 걸 좋아하는'],
  Virgo: ['sees every detail', '작은 것까지 보는'],
  Libra: ['likes things nice and fair', '보기 좋고 공평한 걸 좋아하는'],
  Scorpio: ['wants the whole truth', '끝까지 알고 싶어 하는'],
  Sagittarius: ['likes its freedom', '매이는 걸 싫어하는'],
  Capricorn: ['does what it says', '말한 건 지키는'],
  Aquarius: ['does things its own way', '자기 방식대로 하는'],
  Pisces: ['goes by feeling', '느낌을 따라가는'],
}

/** The same for messages. It fits every line about a phone in text/phones.ts. */
export const MERCURY_GLOSS: Readonly<Record<Sign, Row>> = {
  Aries: ['gets straight to the point', '바로 본론으로 들어가는'],
  Taurus: ['takes its time to answer', '답이 느긋한'],
  Gemini: ['always has three things to say', '할 말이 늘 세 개쯤 있는'],
  Cancer: ['takes every message to heart', '메시지 하나도 마음에 담는'],
  Leo: ['tells it with a show', '뭐든 재밌게 들려주는'],
  Virgo: ['gets the details right', '작은 것까지 챙기는'],
  Libra: ['thinks of the other side, too', '상대 생각까지 하는'],
  Scorpio: ['weighs every word', '한 마디도 그냥 안 넘기는'],
  Sagittarius: ['is always on the go', '늘 어딘가 가는 중인'],
  Capricorn: ['keeps it short and gets it done', '짧게 말하고 바로 해 놓는'],
  Aquarius: ['never gives the expected answer', '뻔한 답은 안 하는'],
  Pisces: ['goes by feeling', '느낌을 따라가는'],
}

/**
 * And for an argument: why a scene of text/argue.ts sets this sign off. A scene for which these words
 * are no reason brings its own.
 */
export const MARS_GLOSS: Readonly<Record<Sign, Row>> = {
  Aries: ['hates to wait', '기다리는 걸 싫어하는'],
  Taurus: ['hates to be rushed', '재촉을 싫어하는'],
  Gemini: ['wants to be listened to', '말을 들어 주길 바라는'],
  Cancer: ['takes small things to heart', '작은 일도 마음에 담는'],
  Leo: ['wants to be noticed', '알아봐 주길 바라는'],
  Virgo: ['wants it done right', '제대로 해야 마음이 편한'],
  Libra: ['wants it to be fair', '공평해야 하는'],
  Scorpio: ['wants the whole truth', '끝까지 알고 싶어 하는'],
  Sagittarius: ['hates being told what to do', '이래라저래라를 싫어하는'],
  Capricorn: ['takes a plan seriously', '정한 건 지켜야 하는'],
  Aquarius: ['does things its own way', '자기 방식대로 하는'],
  Pisces: ['doesn’t say when it hurts', '서운해도 말을 안 하는'],
}

/**
 * {g} and {h}: what the sign of the first and of the second one is like, from write/signs.ts. For
 * two people with one sign it comes straight from SIGN_GLOSS.
 */
export const WHY_PHONES = {
  /** The other one was born on a day on which Mercury changed signs. */
  one: [
    'Why: {N}’s Mercury, the planet of messages, is in {S}{g}.',
    '근거: 연락의 별 수성이 {N}은 {g} {S}에 있어요.',
  ],
  two: [
    'Why: {A}’s Mercury, the planet of messages, is in {S}{g}. {B}’s is in {T}{h}.',
    '근거: 연락의 별 수성이 {A}은 {g} {S}, {B}은 {h} {T}에 있어요.',
  ],
  same: [
    'Why: Mercury, the planet of messages, is in {S} for both of you, the sign that {g}.',
    '근거: 연락의 별 수성이 두 분 다 {g} {S}에 있어요.',
  ],
} as const satisfies Record<string, Row>

export const WHY_HOURS = {
  two: [
    'Why: {A} was born on {x} day and {B} on {y} day. The {X}’s time is {H}, the {Y}’s {I}.',
    '근거: {A}은 {X}의 날, {B}은 {Y}의 날에 태어났어요. {X}의 시간은 {H}, {Y}의 시간은 {I}예요.',
  ],
  same: [
    'Why: you were both born on {x} day, and {H} is the {X}’s time.',
    '근거: 두 분 다 {X}의 날에 태어났고, {H}가 {X}의 시간이에요.',
  ],
} as const satisfies Record<string, Row>

/**
 * Who goes first: the reason names what decided it. {G} goes, {W} waits, {S} goes sometimes. {L} is
 * the pair of birth days, from BOTH_DAYS.
 */
export const WHY_START = {
  goBoth: [
    'Why: Mars is in a quick sign for both of you. In saju both birth days are outgoing ones, {L}.',
    '근거: 화성이 두 분 다 빠른 별자리에 있어요. 사주로 봐도 둘 다 나서는 날에 태어났어요({L}).',
  ],
  waitBoth: [
    'Why: Mars is in a slow sign for both of you. In saju both birth days are quiet ones, {L}.',
    '근거: 화성이 두 분 다 느린 별자리에 있어요. 사주로 봐도 둘 다 조용한 날에 태어났어요({L}).',
  ],
  goWait: [
    'Why: Mars is in a quick sign for {G} and in a slow one for {W}. In saju {G}’s birth day is outgoing, {W}’s quiet.',
    '근거: 화성이 {G}은 빠른 별자리, {W}은 느린 별자리에 있어요. 사주로 봐도 {G}은 나서는 날, {W}은 조용한 날에 태어났어요.',
  ],
  /** {S} has the quick sign, but a quiet day. */
  goSometimesQuick: [
    'Why: Mars is in a quick sign for both of you. But in saju {G}’s birth day is outgoing, {S}’s quiet.',
    '근거: 화성은 두 분 다 빠른 별자리에 있어요. 그런데 사주로 보면 {G}은 나서는 날, {S}은 조용한 날에 태어났어요.',
  ],
  /** {S} has an outgoing day, but a slow sign. */
  goSometimesBig: [
    'Why: in saju both birth days are outgoing ones. But Mars is in a quick sign for {G} and in a slow one for {S}.',
    '근거: 사주로 보면 둘 다 나서는 날에 태어났어요. 그런데 화성이 {G}은 빠른 별자리, {S}은 느린 별자리에 있어요.',
  ],
  waitSometimesQuick: [
    'Why: Mars is in a quick sign for {S} and in a slow one for {W}.',
    '근거: 화성이 {S}은 빠른 별자리, {W}은 느린 별자리에 있어요.',
  ],
  waitSometimesBig: [
    'Why: in saju {S}’s birth day, {P}, is an outgoing one. {W}’s, {Q}, is a quiet one.',
    '근거: 사주에서 {S}은 나서는 날({P}), {W}은 조용한 날({Q})에 태어났어요.',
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
    'Why: in saju {A}’s chart has {x}. {B}’s has {y}.',
    '근거: 사주로 보면 {A}에게는 {x}, {B}에게는 {y}.',
  ],
  same: ['Why: in saju both your charts have {x}.', '근거: 사주로 보면 두 분 다 {x}.'],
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
      en: 'only money that comes every month',
      mid: '매달 들어오는 돈의 글자만 있고',
      end: '매달 들어오는 돈의 글자만 있어요',
    },
    mostly: {
      en: 'mostly money that comes every month',
      mid: '매달 들어오는 돈의 글자가 더 많고',
      end: '매달 들어오는 돈의 글자가 더 많아요',
    },
  },
  quick: {
    sure: {
      en: 'only money that comes in bursts',
      mid: '한꺼번에 들어오는 돈의 글자만 있고',
      end: '한꺼번에 들어오는 돈의 글자만 있어요',
    },
    mostly: {
      en: 'mostly money that comes in bursts',
      mid: '한꺼번에 들어오는 돈의 글자가 더 많고',
      end: '한꺼번에 들어오는 돈의 글자가 더 많아요',
    },
  },
  mixed: {
    sure: {
      en: 'monthly money and money in bursts',
      mid: '매달 들어오는 돈과 한꺼번에 들어오는 돈의 글자가 다 있고',
      end: '매달 들어오는 돈과 한꺼번에 들어오는 돈의 글자가 다 있어요',
    },
    mostly: {
      en: 'monthly money and money in bursts',
      mid: '매달 들어오는 돈과 한꺼번에 들어오는 돈의 글자가 다 있고',
      end: '매달 들어오는 돈과 한꺼번에 들어오는 돈의 글자가 다 있어요',
    },
  },
  shares: {
    sure: {
      en: 'more for friends than for money',
      mid: '돈보다 친구를 뜻하는 글자가 더 많고',
      end: '돈보다 친구를 뜻하는 글자가 더 많아요',
    },
    mostly: {
      en: 'more for friends than for money',
      mid: '돈보다 친구를 뜻하는 글자가 더 많고',
      end: '돈보다 친구를 뜻하는 글자가 더 많아요',
    },
  },
  none: {
    sure: { en: 'no letter for money', mid: '돈의 글자가 없고', end: '돈의 글자가 없어요' },
    mostly: {
      en: 'hardly a letter for money',
      mid: '돈의 글자가 조금뿐이고',
      end: '돈의 글자가 조금뿐이에요',
    },
  },
}

/** {B}'s family, {A}'s birth day. */
export const WHY_FAMILY = {
  partner: [
    'Why: in saju your birth year stands for your family. {B}’s is the {Y}, and {A}’s birth day is its old partner, the {X}.',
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

/**
 * The page has already said in which signs the two have this planet. Then only what the signs are
 * like is left to say: every placement stands there once.
 */
export const WHY_SIGNS_AGAIN = {
  two: ['Why: {S} {g}, {T} {h}.', '근거: {S|은} {g} 별자리, {T|은} {h} 별자리예요.'],
  same: ['Why: {S} {g}.', '근거: {S|은} {g} 별자리예요.'],
} as const satisfies Record<string, Row>

/** {g} and {h} as for the phones. */
export const WHY_ARGUMENT = {
  two: [
    'Why: {A}’s Mars, the planet of temper, is in {S}, which {g}. {B}’s is in {T}, {h}.',
    '근거: 욱하는 마음의 별 화성이 {A}은 {g} {S}, {B}은 {h} {T}에 있어요.',
  ],
  /** The page has already said where Mars is. */
  again: ['Why: {S} {g}. {T} is {h}.', '근거: {S|은} {g} 별자리, {T|은} {h} 별자리예요.'],
  same: [
    'Why: Mars, the planet of temper, is in {S} for both of you, the sign that {g}.',
    '근거: 욱하는 마음의 별 화성이 두 분 다 {g} {S}에 있어요.',
  ],
} as const satisfies Record<string, Row>

/** What the code reads from the Mars of the one who answers: a quick sign or a slow one. */
export const ANSWERS_BY: Readonly<Record<'quick' | 'slow', Row>> = {
  quick: ['a quick sign that talks right back', '바로 맞받아치는'],
  slow: ['a slow sign that would rather not fight', '한발 물러서는'],
}

/* ------------------------------------------------------------ one text each -- */

export const WHY_NOTES = {
  two: [
    'Why: Venus, the planet of what we like, is in {S} for {A} and in {T} for {B}.',
    '근거: 좋아하는 것의 별 금성이 {A}은 {S}, {B}은 {T}에 있어요.',
  ],
  same: [
    'Why: Venus, the planet of what we like, is in {S} for both of you.',
    '근거: 좋아하는 것의 별 금성이 두 분 다 {S}에 있어요.',
  ],
  one: [
    'Why: {N}’s Venus, the planet of what we like, is in {S}.',
    '근거: 좋아하는 것의 별 금성이 {N}은 {S}에 있어요.',
  ],
  /** Venus changed signs on both birthdays, and both times are missing. */
  none: [
    'Why: we pick a text by Venus, and Venus changed signs on both of these days.',
    '근거: 보낼 한 통은 금성으로 고르는데, 두 날 모두 금성이 별자리를 옮겼어요.',
  ],
} as const satisfies Record<string, Row>

/* ----------------------------------------------------------- how we know -- */

/** One tap away: what adds something to the reason above it. */
/** How near two planets are to their angle, for the two rows below. */
export const HOW_CLOSE = {
  exact: ['almost to the exact degree', '거의 정확히'],
  near: ['give or take one degree', '거의'],
} as const satisfies Record<string, Row>

export const HOW = {
  /** {d} from HOW_CLOSE. */
  easy: [
    '{A}’s {X} and {B}’s {Y} stand 60 or 120 degrees apart, {d}. Astrology calls both a good angle.',
    '{A}의 {X|과} {B}의 {Y|은} {d} 60도나 120도 떨어져 있어요. 점성술에서는 둘 다 좋은 각도예요.',
  ],
  same: [
    '{A}’s {X} and {B}’s {Y} stand in the same spot, {d}.',
    '{A}의 {X|과} {B}의 {Y|은} {d} 같은 자리에 있어요.',
  ],
  decides: [
    'In saju every birth day has one of ten pictures. {A}’s is {P}, {B}’s is {Q}. How two of them meet is an old rule.',
    '사주에서 태어난 날은 열 가지 그림 가운데 하나예요. {A}은 {P}, {B}은 {Q|이에요}. 두 그림이 어떻게 만나는지는 오래된 규칙이에요.',
  ],
  decidesSame: [
    'In saju every birth day has one of ten pictures. Yours is {P} both times.',
    '사주에서 태어난 날은 열 가지 그림 가운데 하나예요. 두 분은 둘 다 {P|이에요}.',
  ],
  mostHelpful: [
    'Saju counts eight letters in wood, fire, earth, metal and water. The one that brings them into balance helps most. {B} has {C} in {E}, {A} has {D} in {F}.',
    '사주는 여덟 글자를 나무, 불, 흙, 쇠, 물로 세요. 그 균형을 맞춰 주는 게 가장 필요한 글자예요. {B}에게는 {E|이} {C}개, {A}에게는 {F|이} {D}개 있어요.',
  ],
  hours: [
    'In the old Korean day every animal has two hours. We take the animal of the birth day, not of the birth year.',
    '옛날 시간으로는 동물마다 자기 시간이 두 시간씩 있어요. 저희는 띠가 아니라 태어난 날의 동물로 봐요.',
  ],
  start: [
    'Mars is in {S} for {A} and in {T} for {B}. Quick signs are fire and air. Outgoing birth days are the Tree, the Sun, the Mountain, the Steel and the River.',
    '화성은 {A}은 {S}, {B}은 {T}에 있어요. 빠른 별자리는 불과 공기예요. 나서는 날은 큰 나무, 해, 산, 쇠, 강이에요.',
  ],
  warm: [
    'The six: Sun and Moon, Venus and Mars, Moon and Venus, Sun and Venus, Venus and Venus, Moon and Moon.',
    '여섯 가지는 태양과 달, 금성과 화성, 달과 금성, 태양과 금성, 금성과 금성, 달과 달이에요.',
  ],
} as const satisfies Record<string, Row>
