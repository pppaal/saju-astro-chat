/** The ten pictures of a birth day. */
import type { DayPicture } from '../types'
import type { Row } from './fill'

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
    'There are ten, so 1 in 50 pairs of birthdays gets these two.',
    '그림은 열 가지라서, 생일 50쌍 가운데 1쌍이 이 두 그림이에요.',
  ],
  same: [
    'There are ten, so 1 in 100 pairs of birthdays gets this one twice.',
    '그림은 열 가지라서, 생일 100쌍 가운데 1쌍이 이 그림을 둘 다 받아요.',
  ],
} as const satisfies Record<string, Row>

/** In the fold "Where this comes from". {P} and {Q} are the pictures. */
export const PICTURES_FROM = {
  named: [
    'The name above the headline comes from saju, too: every birth day has a picture. {A}’s is {P}, {B}’s is {Q}.',
    '제목 위의 이름도 사주에서 왔어요. 태어난 날마다 그림이 하나씩 있어요. {A}은 {P}, {B}은 {Q|이에요}.',
  ],
  same: [
    'The name above the headline comes from saju, too: every birth day has a picture, and you two have the same one.',
    '제목 위의 이름도 사주에서 왔어요. 태어난 날마다 그림이 하나씩 있는데, 두 분은 그림이 같아요.',
  ],
  unnamed: [
    'The name above the headline comes from saju, too: every birth day has a picture.',
    '제목 위의 이름도 사주에서 왔어요. 태어난 날마다 그림이 하나씩 있어요.',
  ],
} as const satisfies Record<string, Row>
