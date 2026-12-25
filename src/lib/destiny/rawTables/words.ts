/**
 * 계산 원본 표(raw tables)의 낱말 — 한국어와 영어를 나란히 둔다(따로 두면 갈라진다). 순수: 계산도 시계도 없다.
 *
 * 여기는 전통의 이름 그대로 적는다: 간지 글자, 십신, 십이운성, 십이신살,
 * 별자리 도수. 영어 이름은 화면이 쓰는 정본 표(SIBSIN_EN, SHINSAL_NAME_EN, 십이운성 라벨)를 읽어 한 용어에 이름이
 * 하나다. 뜻풀이나 좋고 나쁨은 어디에도 없다. 표에 없는 이름이 오면 SheetWordError — 그 줄만 빠지고 기록된다.
 */
import { formatLongitude } from '@/lib/astrology/foundation/utils'
import { translateSignalLabel, shinsalNameEn } from '@/lib/calendar-engine/derivers/signalI18n'
import {
  bodyWords,
  branchWords,
  elementOfKo,
  isSheetBody,
  isStem,
  SheetWordError,
  signWords,
  stemWords,
  upperFirst,
  wordOf,
  type SheetLang,
  type SheetPillar,
} from '@/lib/destiny/sheetWords'
import { BRANCH_HANGUL, BRANCH_NAMES, STEM_HANGUL, STEM_NAMES } from '@/lib/saju/constants'
import { geokgukNameEn } from '@/lib/saju/geokgukNameEn'
import { SIBSIN_EN } from '@/lib/saju/sibsinLabels'

type Pair = Readonly<Record<SheetLang, string>>
const p = (en: string, ko: string): Pair => ({ en, ko })
/** 두 언어를 한자리에서 — 줄을 만드는 곳이 모두 이 꼴로 적는다. */
export const L = (lang: SheetLang, en: string, ko: string): string => (lang === 'ko' ? ko : en)
/** 값이 없는 칸. */
export const NONE = '-'
const titled = (words: string) => words.split(' ').map(upperFirst).join(' ')

// ─── 간지 ─────────────────────────────────────────────────────────────────────────────

const readKo = (stem: string, branch: string) =>
  `${STEM_HANGUL[STEM_NAMES.indexOf(stem)]}${BRANCH_HANGUL[BRANCH_NAMES.indexOf(branch)]}`

/** 'Yang Earth' / '양의 흙' · 'Monkey' / '원숭이'. */
export const letterName = (char: string, lang: SheetLang): string =>
  isStem(char) ? titled(stemWords(char, lang)) : branchWords(char, lang)

/**
 * 간지 하나 — 한국어는 늘 읽는 소리까지('戊申(무신)'), 영어는 full 일 때 이름까지('戊申 Yang Earth Monkey'),
 * 긴 표에서는 글자만('戊申' — 맨 위의 글자 풀이가 읽어 준다).
 */
export function pairName(stem: string, branch: string, lang: SheetLang, full = false): string {
  const names = `${letterName(stem, lang)} ${letterName(branch, lang)}`
  if (lang === 'ko') return `${stem}${branch}(${readKo(stem, branch)})`
  return full ? `${stem}${branch} ${names}` : `${stem}${branch}`
}

/** 'Wood' / '목'. */
const ELEMENT: Readonly<Record<string, Pair>> = {
  wood: p('Wood', '목'),
  fire: p('Fire', '화'),
  earth: p('Earth', '토'),
  metal: p('Metal', '금'),
  water: p('Water', '수'),
}
export const elementName = (key: string, lang: SheetLang) => wordOf(ELEMENT, key, 'element')[lang]
export const elementNameOfKo = (ko: string, lang: SheetLang) => elementName(elementOfKo(ko), lang)

const PILLAR: Readonly<Record<SheetPillar, Pair>> = {
  year: p('year', '연'),
  month: p('month', '월'),
  day: p('day', '일'),
  time: p('hour', '시'),
}
export const pillarName = (k: SheetPillar, lang: SheetLang) => PILLAR[k][lang]

export const tenGodName = (ko: string, lang: SheetLang) =>
  lang === 'ko' ? ko : wordOf(SIBSIN_EN, ko, 'ten god')

const STAGES = [
  ['장생', '長生'],
  ['목욕', '沐浴'],
  ['관대', '冠帶'],
  ['임관', '臨官'],
  ['왕지', '帝旺'],
  ['쇠', '衰'],
  ['병', '病'],
  ['사', '死'],
  ['묘', '墓'],
  ['절', '絶'],
  ['태', '胎'],
  ['양', '養'],
] as const
const STAGE_NAMES: ReadonlySet<string> = new Set(STAGES.map(([ko]) => ko))
export function stageName(ko: string, lang: SheetLang): string {
  if (!STAGE_NAMES.has(ko)) throw new SheetWordError('stage', ko)
  return translateSignalLabel(ko, lang)
}

const SPIRITS = [
  ['장성', '將星'],
  ['반안', '攀鞍'],
  ['역마', '驛馬'],
  ['육해', '六害'],
  ['화개', '華蓋'],
  ['겁살', '劫煞'],
  ['재살', '災煞'],
  ['천살', '天煞'],
  ['지살', '地煞'],
  ['년살', '年煞'],
  ['월살', '月煞'],
  ['망신', '亡身'],
] as const
/** 십이신살의 도화 — 신살 이름은 도화, 십이신살 이름은 년살이다. */
export const PEACH_BLOSSOM = '년살'
/** 십이신살이나 신살 하나의 이름. */
export function starName(ko: string, lang: SheetLang): string {
  if (lang === 'ko') return ko
  const en = shinsalNameEn(ko)
  if (!en) throw new SheetWordError('star', ko)
  return en
}

/** 격국 — 영어는 화면이 쓰는 이름 그대로('Siksin (Eating-god)'). */
export function structureName(ko: string, lang: SheetLang): string {
  const name = lang === 'ko' ? ko : geokgukNameEn(ko)
  if (!name) throw new SheetWordError('structure', ko)
  return name
}

const STRENGTH: Readonly<Record<string, Pair>> = {
  극신강: p('very strong', '극신강'),
  신강: p('strong', '신강'),
  중화: p('balanced', '중화'),
  신약: p('weak', '신약'),
  극신약: p('very weak', '극신약'),
}
export const strengthName = (ko: string, lang: SheetLang) => wordOf(STRENGTH, ko, 'strength')[lang]

/** 용신을 고른 방법. */
const METHOD: Readonly<Record<string, Pair>> = {
  억부용신: p('by strength', '억부'),
  조후용신: p('by season', '조후'),
  통관용신: p('bridging two elements that clash', '통관'),
  병약용신: p('by remedy', '병약'),
}
export const methodName = (ko: string, lang: SheetLang) => wordOf(METHOD, ko, 'method')[lang]

/** 글자끼리의 관계 — 상담 데이터가 써 온 영어 이름 그대로(relationTokens). */
const RELATION: Readonly<Record<string, Pair>> = {
  천간합: p('combine', '합'),
  천간충: p('clash', '충'),
  지지충: p('clash', '충'),
  지지육합: p('union', '육합'),
  지지형: p('punishment', '형'),
  지지파: p('break', '파'),
  지지해: p('harm', '해'),
  원진: p('resentment', '원진'),
  반합: p('half-trine', '반합'),
  지지삼합: p('trine', '삼합'),
  지지방합: p('season trine', '방합'),
  공망: p('void', '공망'),
}
export const relationName = (kind: string, lang: SheetLang) =>
  wordOf(RELATION, kind, 'relation')[lang]

/**
 * 영어 표의 글자 풀이 — 긴 표에는 글자만 있으므로 맨 위에 한 번. 한국어 표는 글자 옆에 소리가 있다. 도화(년살)는
 * 만 18세 미만의 표에 없다.
 */
export function letterLegend(lang: SheetLang, young: boolean): string[] {
  if (lang === 'ko') return []
  const names = (chars: readonly string[]) =>
    chars.map((c) => `${c} ${letterName(c, lang)}`).join(', ')
  const both = (rows: ReadonlyArray<readonly [string, string]>, name: (ko: string) => string) =>
    rows.map(([ko, han]) => `${name(ko)} ${han}`).join(', ')
  return [
    `Letters: ${names(STEM_NAMES)}; ${names(BRANCH_NAMES)}. A pair is the stem, then the branch.`,
    `Stages: ${both(STAGES, (ko) => stageName(ko, lang))}.`,
    `Twelve spirits: ${both(
      SPIRITS.filter(([ko]) => !(young && ko === PEACH_BLOSSOM)),
      (ko) => starName(ko, lang)
    )}.`,
  ]
}

// ─── 하늘 ─────────────────────────────────────────────────────────────────────────────

/** 표에 싣는 점 — 행성의 이름은 sheetWords 와 같다. */
const POINT: Readonly<Record<string, Pair>> = {
  Ascendant: p('Ascendant', '상승점'),
  MC: p('Midheaven', '중천점'),
  'True Node': p('North Node', '북교점'),
}
/** 표에 이름이 있는 점인가 — 카이런이나 릴리스는 싣지 않는다. */
export const isRawBody = (body: string) => Object.hasOwn(POINT, body) || isSheetBody(body)
export function bodyName(body: string, lang: SheetLang): string {
  if (Object.hasOwn(POINT, body)) return POINT[body][lang]
  if (!isSheetBody(body)) throw new SheetWordError('body', body)
  return bodyWords(body, lang)
}

const ASPECT: Readonly<Record<string, Pair>> = {
  conjunction: p('conjunction', '합(0°)'),
  sextile: p('sextile', '육분(60°)'),
  square: p('square', '사각(90°)'),
  trine: p('trine', '삼각(120°)'),
  opposition: p('opposition', '대립(180°)'),
}
/** 다섯 가지 큰 각만 싣는다 — 엔진이 주는 작은 각(150도 등)은 false. */
export const isRawAspect = (aspect: string) => Object.hasOwn(ASPECT, aspect)
export const aspectName = (aspect: string, lang: SheetLang) =>
  wordOf(ASPECT, aspect, 'aspect')[lang]

const DIGNITY: Readonly<Record<string, Pair>> = {
  domicile: p('domicile', '본궁'),
  exaltation: p('exaltation', '고양'),
  detriment: p('detriment', '손상'),
  fall: p('fall', '추락'),
  peregrine: p('', ''),
}
export const dignityName = (dignity: string, lang: SheetLang) =>
  wordOf(DIGNITY, dignity, 'dignity')[lang]

/** 하우스를 나눈 방법 — 극지방에서는 엔진이 홀사인으로 바꾼다. */
const HOUSES: Readonly<Record<string, Pair>> = {
  Placidus: p('Placidus', '플라시두스'),
  WholeSign: p('whole sign', '홀사인'),
}
export const houseSystemName = (system: string, lang: SheetLang) =>
  wordOf(HOUSES, system, 'house system')[lang]

/** 'Leo 27°53′' / '사자자리 27°53′' — 엔진의 도수 나누기 그대로. */
export function placeName(longitude: number, lang: SheetLang): string {
  const { sign, degree, minute } = formatLongitude(longitude)
  return `${signWords(sign, lang)} ${degree}°${String(minute).padStart(2, '0')}′`
}
export const houseName = (house: number, lang: SheetLang) =>
  L(lang, `house ${house}`, `${house}하우스`)
