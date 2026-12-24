/** The ten pictures of a birth day, each with one proud half sentence. */
import type { DayPicture } from '../types'
import type { Row } from './fill'

/** After "In saju Maya's birth day is ...". In Korean after "마야 님은 ...". */
export const PICTURE_LINE: Readonly<Record<DayPicture, Row>> = {
  tree: ['a tall tree, the one everybody meets under.', '큰 나무예요. 다들 그 아래에서 만나요.'],
  flower: [
    'a flower, the kind that comes up through the sidewalk.',
    '꽃이에요. 보도블록 틈에서도 피는 꽃이요.',
  ],
  sun: ['the sun, and the room knows when it’s in.', '해예요. 들어오면 방이 알아요.'],
  candle: [
    'a candle, the reason people move closer.',
    '촛불이에요. 사람들이 가까이 모이는 이유예요.',
  ],
  mountain: [
    'a mountain, still there when the plan falls apart.',
    '산이에요. 계획이 틀어져도 그 자리에 있어요.',
  ],
  garden: ['a garden, and nobody leaves hungry.', '밭이에요. 아무도 배고픈 채로 안 가요.'],
  steel: ['steel. It says it straight.', '쇠예요. 돌려 말하지 않아요.'],
  jewel: ['a jewel, the one with the good eye.', '보석이에요. 보는 눈이 있어요.'],
  river: ['a river, always one more idea.', '강이에요. 생각이 늘 하나 더 있어요.'],
  rain: ['rain, the one who notices first.', '비예요. 제일 먼저 알아채요.'],
}

/** The letter in the middle of a sentence: "holds rain". */
export const PICTURE_THING: Readonly<Record<DayPicture, Row>> = {
  tree: ['a tree', '큰 나무'],
  flower: ['a flower', '꽃'],
  sun: ['the sun', '해'],
  candle: ['a candle', '촛불'],
  mountain: ['a mountain', '산'],
  garden: ['a garden', '밭'],
  steel: ['steel', '쇠'],
  jewel: ['a jewel', '보석'],
  river: ['a river', '강'],
  rain: ['rain', '비'],
}

/** In a message to the person: "It says you're ... True?" In Korean after "너는". */
export const PICTURE_YOU: Readonly<Record<DayPicture, Row>> = {
  tree: ['a tall tree, the one everybody meets under', '큰 나무래. 다들 그 아래에서 만나는 나무'],
  flower: [
    'a flower, the kind that comes up through the sidewalk',
    '꽃이래. 보도블록 틈에서도 피는 꽃',
  ],
  sun: ['the sun, and the room knows when you’re in', '해래. 네가 들어오면 방이 안대'],
  candle: ['a candle, the reason people move closer', '촛불이래. 사람들이 가까이 모이는 이유'],
  mountain: [
    'a mountain, still there when the plan falls apart',
    '산이래. 계획이 틀어져도 그 자리에 있는 산',
  ],
  garden: ['a garden, and nobody leaves hungry', '밭이래. 아무도 배고픈 채로 안 보낸대'],
  steel: ['steel, the one who says it straight', '쇠래. 돌려 말하지 않는대'],
  jewel: ['a jewel, the one with the good eye', '보석이래. 보는 눈이 있대'],
  river: ['a river, always one more idea', '강이래. 생각이 늘 하나 더 있대'],
  rain: ['rain, the one who notices first', '비래. 제일 먼저 알아챈대'],
}

/** Whose picture it is, by whether the person typed a name. {P} is a row of PICTURE_LINE. */
export const WHO_LINE = {
  firstNamed: ['In saju {N}’s birth day is {P}', '사주에서 {N}의 태어난 날은 {P}'],
  firstUnnamed: ['In saju one birth day is {P}', '사주에서 한 분의 태어난 날은 {P}'],
  secondNamed: ['{N}’s is {P}', '{N}은 {P}'],
  secondUnnamed: ['The other one is {P}', '다른 한 분은 {P}'],
  sameNamed: ['So is {N}’s.', '{N}도 그래요.'],
  sameUnnamed: ['So is the other one.', '다른 한 분도 그래요.'],
} as const satisfies Record<string, Row>

export const PAIR_NAME: Row = ['{A} and {B}', '{A|과} {B}']

/** One of ten pairs has the same picture twice. */
export const TWIN_NAME: Readonly<Record<DayPicture, Row>> = {
  tree: ['Two Trees', '큰 나무 두 그루'],
  flower: ['Two Flowers', '꽃 두 송이'],
  sun: ['Two Suns', '해 둘'],
  candle: ['Two Candles', '촛불 둘'],
  mountain: ['Two Mountains', '산 둘'],
  garden: ['Two Gardens', '밭 둘'],
  steel: ['Steel and Steel', '쇠와 쇠'],
  jewel: ['Two Jewels', '보석 둘'],
  river: ['Two Rivers', '강 둘'],
  rain: ['Rain and Rain', '비와 비'],
}

/** Exact: ten pictures, all equally common. */
export const PAIR_ODDS = {
  different: [
    'There are ten pictures, so 1 in 50 pairs of birthdays gets these two.',
    '그림은 열 가지라서, 생일 50쌍 가운데 1쌍이 이 두 그림이에요.',
  ],
  same: [
    '1 in 100 pairs of birthdays gets this one twice.',
    '생일 100쌍 가운데 1쌍이 이 그림을 둘 다 받아요.',
  ],
} as const satisfies Record<string, Row>
