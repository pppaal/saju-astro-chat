/** Twelve palaces and the five-element bureaus. Rules: docs/doctrine/ziwei.md §2. */
import { mod12 } from '../cycle'
import type { ZiweiBureau, ZiweiPalaceName } from '../types'

function palace<const I extends string>(
  id: I,
  hanja: string,
  ko: string,
  pinyin: string,
  en: string
): ZiweiPalaceName<I> {
  return Object.freeze({ id, ko, en, hanja, pinyin })
}

/** In counting order: each one sits one branch behind the last, starting at life. */
export const PALACES = Object.freeze([
  palace('life', '命宮', '명궁', 'Ming', 'Life'),
  palace('siblings', '兄弟宮', '형제궁', 'Xiong Di', 'Siblings'),
  palace('spouse', '夫妻宮', '부처궁', 'Fu Qi', 'Spouse'),
  palace('children', '子女宮', '자녀궁', 'Zi Nu', 'Children'),
  palace('wealth', '財帛宮', '재백궁', 'Cai Bo', 'Wealth'),
  palace('health', '疾厄宮', '질액궁', 'Ji E', 'Health'),
  palace('travel', '遷移宮', '천이궁', 'Qian Yi', 'Travel'),
  palace('friends', '奴僕宮', '노복궁', 'Nu Pu', 'Friends'),
  palace('career', '官祿宮', '관록궁', 'Guan Lu', 'Career'),
  palace('property', '田宅宮', '전택궁', 'Tian Zhai', 'Property'),
  palace('fortune', '福德宮', '복덕궁', 'Fu De', 'Well-being'),
  palace('parents', '父母宮', '부모궁', 'Fu Mu', 'Parents'),
] as const)

export type PalaceId = (typeof PALACES)[number]['id']

/** Name of the palace on `branch` when the life palace is on `lifeBranch`. */
export const palaceNameAt = (lifeBranch: number, branch: number): ZiweiPalaceName<PalaceId> =>
  PALACES[mod12(lifeBranch - branch)]

/** Branch of the palace `id` when the life palace is on `lifeBranch`. */
export const branchOfPalace = (lifeBranch: number, id: PalaceId): number =>
  mod12(lifeBranch - PALACES.findIndex((p) => p.id === id))

const bureau = (
  number: ZiweiBureau['number'],
  id: string,
  hanja: string,
  ko: string,
  pinyin: string,
  en: string
): ZiweiBureau => Object.freeze({ id, ko, en, hanja, pinyin, number })

/** Order of the 納音 sum in `bureauOf`: wood, metal, water, fire, earth. */
const BUREAUS_BY_NAYIN = Object.freeze([
  bureau(3, 'bureau_wood3', '木三局', '목삼국', 'Mu San', 'Wood, 3'),
  bureau(4, 'bureau_metal4', '金四局', '금사국', 'Jin Si', 'Metal, 4'),
  bureau(2, 'bureau_water2', '水二局', '수이국', 'Shui Er', 'Water, 2'),
  bureau(6, 'bureau_fire6', '火六局', '화육국', 'Huo Liu', 'Fire, 6'),
  bureau(5, 'bureau_earth5', '土五局', '토오국', 'Tu Wu', 'Earth, 5'),
])

/**
 * Bureau = 納音 element of the life palace's stem and branch. Counting form of the 納音 list: stem
 * pairs count 1-5, branch pairs 子丑·寅卯·辰巳 count 1-3 and repeat, and the sum over 5 drops 5.
 */
export function bureauOf(stem: number, branch: number): ZiweiBureau {
  const sum = Math.floor(stem / 2) + 1 + (Math.floor(branch / 2) % 3) + 1
  return BUREAUS_BY_NAYIN[(sum - 1) % 5]
}
