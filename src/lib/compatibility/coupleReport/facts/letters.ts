/**
 * The ten day letters and the twelve animals as visitors meet them: pictures, names, best hours.
 * Tables only. The letters themselves always come from the saju engine.
 */
import {
  BRANCH_CHUNG,
  BRANCH_HAE,
  BRANCH_HAP,
  BRANCH_PA,
  BRANCH_WONJIN,
  EL_CONTROLS,
  STEM_EL,
} from '../../sajuSynastryData'
import { isHyeong } from '@/lib/saju/hyeong'
import { halfHarmonyOf } from '@/lib/saju/relationTables'
import type { Bi, DayPicture } from '../types'

/** The ten traditional pictures of a birth day, in the order of the ten letters. */
export const PICTURE_OF_STEM: Readonly<Record<string, DayPicture>> = {
  甲: 'tree',
  乙: 'flower',
  丙: 'sun',
  丁: 'candle',
  戊: 'mountain',
  己: 'garden',
  庚: 'steel',
  辛: 'jewel',
  壬: 'river',
  癸: 'rain',
}

/** With a small "the", so a sentence can go on. Capital letters at the start come from fill(). */
export const PICTURE_NAME: Readonly<Record<DayPicture, Bi>> = {
  tree: { en: 'the Tree', ko: '큰 나무' },
  flower: { en: 'the Flower', ko: '꽃' },
  sun: { en: 'the Sun', ko: '해' },
  candle: { en: 'the Candle', ko: '촛불' },
  mountain: { en: 'the Mountain', ko: '산' },
  garden: { en: 'the Garden', ko: '밭' },
  steel: { en: 'the Steel', ko: '쇠' },
  jewel: { en: 'the Jewel', ko: '보석' },
  river: { en: 'the River', ko: '강' },
  rain: { en: 'the Rain', ko: '비' },
}

/** Fixed order for tables with one row per pair of pictures. */
export const PICTURES = Object.keys(PICTURE_NAME) as DayPicture[]

export type Animal =
  | 'rat'
  | 'ox'
  | 'tiger'
  | 'rabbit'
  | 'dragon'
  | 'snake'
  | 'horse'
  | 'goat'
  | 'monkey'
  | 'rooster'
  | 'dog'
  | 'pig'

export const ANIMAL_OF_BRANCH: Readonly<Record<string, Animal>> = {
  子: 'rat',
  丑: 'ox',
  寅: 'tiger',
  卯: 'rabbit',
  辰: 'dragon',
  巳: 'snake',
  午: 'horse',
  未: 'goat',
  申: 'monkey',
  酉: 'rooster',
  戌: 'dog',
  亥: 'pig',
}

export const ANIMAL_NAME: Readonly<Record<Animal, Bi>> = {
  rat: { en: 'Rat', ko: '쥐' },
  ox: { en: 'Ox', ko: '소' },
  tiger: { en: 'Tiger', ko: '호랑이' },
  rabbit: { en: 'Rabbit', ko: '토끼' },
  dragon: { en: 'Dragon', ko: '용' },
  snake: { en: 'Snake', ko: '뱀' },
  horse: { en: 'Horse', ko: '말' },
  goat: { en: 'Goat', ko: '양' },
  monkey: { en: 'Monkey', ko: '원숭이' },
  rooster: { en: 'Rooster', ko: '닭' },
  dog: { en: 'Dog', ko: '개' },
  pig: { en: 'Pig', ko: '돼지' },
}

export const ANIMALS = Object.keys(ANIMAL_NAME) as Animal[]

/** First of the two hours every animal stands for in the old Korean day. The Rat's begin at 11 pm. */
export const FIRST_HOUR: Readonly<Record<Animal, number>> = {
  rat: 23,
  ox: 1,
  tiger: 3,
  rabbit: 5,
  dragon: 7,
  snake: 9,
  horse: 11,
  goat: 13,
  monkey: 15,
  rooster: 17,
  dog: 19,
  pig: 21,
}

/** The engine writes the five elements in Korean. */
export type SajuElement = '목' | '화' | '토' | '금' | '수'
export const SAJU_ELEMENTS: readonly SajuElement[] = ['목', '화', '토', '금', '수']

export const ELEMENT_NAME: Readonly<Record<SajuElement, Bi>> = {
  목: { en: 'wood', ko: '나무' },
  화: { en: 'fire', ko: '불' },
  토: { en: 'earth', ko: '흙' },
  금: { en: 'metal', ko: '쇠' },
  수: { en: 'water', ko: '물' },
}

/** Wood feeds fire, fire feeds earth, and so on around the circle. */
export const FEEDS: Readonly<Record<SajuElement, SajuElement>> = {
  목: '화',
  화: '토',
  토: '금',
  금: '수',
  수: '목',
}

export const elementOfStem = (stem: string) => STEM_EL[stem] as SajuElement
/** Wood holds earth, earth holds water, water holds fire, fire holds metal, metal holds wood. */
export const holds = (a: SajuElement, b: SajuElement) => EL_CONTROLS[a] === b

/** How two animals stand to each other, only what the report speaks of. */
export type AnimalTie = 'partner' | 'team' | 'same' | 'across' | null

/**
 * partner: one of the six classic pairs. team: two of the three animals that work together, one of
 * them the strong middle one. across: on the other side of the circle.
 */
export function animalTie(a: string, b: string): AnimalTie {
  if (a === b) return 'same'
  if (BRANCH_HAP[a]?.other === b) return 'partner'
  if (halfHarmonyOf(a, b)) return 'team'
  if (BRANCH_CHUNG[a] === b) return 'across'
  return null
}

/**
 * Two animals that don't get along in the old books (刑 and 怨嗔), such as Rat and Rabbit. Our calendar
 * counts both against a day, the same two tables.
 */
export const atOdds = (a: string, b: string) =>
  a !== b && (isHyeong(a, b) || BRANCH_WONJIN[a] === b)

/** Two animals that rub each other in any of the ways our calendar counts, two Horses included. */
export const rubs = (a: string, b: string) =>
  animalTie(a, b) === 'across' ||
  atOdds(a, b) ||
  (a === b && isHyeong(a, a)) ||
  BRANCH_HAE[a] === b ||
  BRANCH_PA[a] === b

const CIRCLE = '子丑寅卯辰巳午未申酉戌亥'
/** One animal, or two of one team of three even without the strong middle one. */
export const sameTeamOfThree = (a: string, b: string) =>
  (CIRCLE.indexOf(a) - CIRCLE.indexOf(b)) % 4 === 0
