/**
 * 상담 자료의 낱말표 — 오행, 글자, 별자리, 행성, 시각을 한국어와 영어로 나란히 둔다(따로 두면 갈라진다). 순수: 계산도
 * 시계도 없다. 표에 없는 말이 오면 SheetWordError 를 던지고, 줄을 만드는 쪽이 그 줄만 빼고 기록한다(sheetLine).
 */
import {
  BRANCH_ELEMENT_KO,
  BRANCH_NAMES,
  ELEMENT_KO_TO_KEY,
  STEM_ELEMENT_KO,
  STEM_NAMES,
} from '@/lib/saju/constants'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'

export type SheetLang = 'ko' | 'en'
export type SheetSex = 'female' | 'male' | null
type Pair = Readonly<Record<SheetLang, string>>
const p = (en: string, ko: string): Pair => ({ en, ko })

/** 누구의 자료인가 — 싣는 것이 달라지는 두 가지. */
export interface SheetWho {
  /** 오늘 만 18세 미만 — 연애와 결혼의 신살을 싣지 않는다. */
  young: boolean
  /** 짝으로 읽어도 되는가 — 친구, 가족, 동업이면 false. young 이면 늘 false. */
  love: boolean
}

/** 표에 없는 말 — 그 줄은 싣지 않는다. */
export class SheetWordError extends Error {
  constructor(table: string, key: string) {
    super(`sheet word missing: ${table} ${key}`)
    this.name = 'SheetWordError'
  }
}
export function wordOf<T>(table: Readonly<Record<string, T>>, key: string, name: string): T {
  const hit = Object.hasOwn(table, key) ? table[key] : undefined
  if (hit === undefined) throw new SheetWordError(name, key)
  return hit
}

// ─── 글자 ─────────────────────────────────────────────────────────────────────────────

export const SHEET_ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'] as const
export type SheetElement = (typeof SHEET_ELEMENTS)[number]
const ELEMENT: Readonly<Record<SheetElement, Pair>> = {
  wood: p('wood', '나무'),
  fire: p('fire', '불'),
  earth: p('earth', '흙'),
  metal: p('metal', '쇠'),
  water: p('water', '물'),
}
const elementWords = (e: SheetElement, lang: SheetLang) => ELEMENT[e][lang]
/** '목' → 'wood'. */
export const elementOfKo = (ko: string): SheetElement => wordOf(ELEMENT_KO_TO_KEY, ko, 'element')

const STEM_KO = [...'갑을병정무기경신임계']
const BRANCH_KO = [...'자축인묘진사오미신유술해']
const ANIMAL: readonly Pair[] = [
  p('Rat', '쥐'),
  p('Ox', '소'),
  p('Tiger', '호랑이'),
  p('Rabbit', '토끼'),
  p('Dragon', '용'),
  p('Snake', '뱀'),
  p('Horse', '말'),
  // '양의 불'의 양과 헷갈리지 않게.
  p('Goat', '양(미)'),
  p('Monkey', '원숭이'),
  p('Rooster', '닭'),
  p('Dog', '개'),
  p('Pig', '돼지'),
]
const at = (names: readonly string[], char: string, table: string) => {
  const i = names.indexOf(char)
  if (i < 0) throw new SheetWordError(table, char)
  return i
}
export const isStem = (char: string) => STEM_NAMES.includes(char)
/** 글자의 오행 — 지지는 본기의 오행. */
export const elementOf = (char: string): SheetElement =>
  elementOfKo(wordOf(isStem(char) ? STEM_ELEMENT_KO : BRANCH_ELEMENT_KO, char, 'letter'))
/** 지지가 이 사람에게 무엇인지는 본기로 본다. */
export const mainStem = (char: string): string =>
  isStem(char) ? char : wordOf(BRANCH_MAIN_QI, char, 'branch')

/** 'yang water' / '양의 물', full 이면 한국어에 글자 이름까지 '양의 물(임)'. */
export function stemWords(stem: string, lang: SheetLang, full = false): string {
  const i = at(STEM_NAMES, stem, 'stem')
  const el = elementWords(elementOf(stem), lang)
  if (lang === 'en') return `${i % 2 ? 'yin' : 'yang'} ${el}`
  return `${i % 2 ? '음' : '양'}의 ${el}${full ? `(${STEM_KO[i]})` : ''}`
}
/** 'Goat' / '양(미)' · with 'element': 'Goat (earth)' / '양(미, 흙)' · 'full': 'Goat (yin earth)' / '양(미, 음의 흙)'. */
export function branchWords(
  branch: string,
  lang: SheetLang,
  withWhat: 'name' | 'element' | 'full' = 'name'
): string {
  const i = at(BRANCH_NAMES, branch, 'branch')
  const name = ANIMAL[i][lang]
  if (withWhat === 'name') return name
  const what =
    withWhat === 'full' ? stemWords(mainStem(branch), lang) : elementWords(elementOf(branch), lang)
  if (lang === 'en') return `${name} (${what})`
  const bare = name.replace('(미)', '')
  return withWhat === 'full' || bare !== name
    ? `${bare}(${BRANCH_KO[i]}, ${what})`
    : `${name}(${what})`
}

// ─── 기둥 ─────────────────────────────────────────────────────────────────────────────

export const SHEET_PILLARS = ['year', 'month', 'day', 'time'] as const
export type SheetPillar = (typeof SHEET_PILLARS)[number]

// ─── 별자리 ───────────────────────────────────────────────────────────────────────────

const SIGN: Readonly<Record<string, string>> = {
  Aries: '양자리',
  Taurus: '황소자리',
  Gemini: '쌍둥이자리',
  Cancer: '게자리',
  Leo: '사자자리',
  Virgo: '처녀자리',
  Libra: '천칭자리',
  Scorpio: '전갈자리',
  Sagittarius: '사수자리',
  Capricorn: '염소자리',
  Aquarius: '물병자리',
  Pisces: '물고기자리',
}
export const signWords = (sign: string, lang: SheetLang) => {
  const ko = wordOf(SIGN, sign, 'sign')
  return lang === 'ko' ? ko : sign
}
const BODY: Readonly<Record<string, Pair>> = {
  Sun: p('Sun', '태양'),
  Moon: p('Moon', '달'),
  Mercury: p('Mercury', '수성'),
  Venus: p('Venus', '금성'),
  Mars: p('Mars', '화성'),
  Jupiter: p('Jupiter', '목성'),
  Saturn: p('Saturn', '토성'),
  Uranus: p('Uranus', '천왕성'),
  Neptune: p('Neptune', '해왕성'),
  Pluto: p('Pluto', '명왕성'),
  Ascendant: p('rising point', '상승점'),
  MC: p('midheaven', '중천점'),
}
export const isSheetBody = (body: string) => Object.hasOwn(BODY, body)
export const bodyWords = (body: string, lang: SheetLang) => wordOf(BODY, body, 'body')[lang]
/** '22:32' → '10:32 PM' / '오후 10시 32분'. */
export function clockWords(hm: string, lang: SheetLang): string {
  const [h, m] = hm.split(':').map(Number)
  const h12 = ((h + 11) % 12) + 1
  if (lang === 'en') return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  return `${h < 12 ? '오전' : '오후'} ${h12}시${m ? ` ${m}분` : ''}`
}
export const upperFirst = (s: string) => (s ? `${s[0].toUpperCase()}${s.slice(1)}` : s)
