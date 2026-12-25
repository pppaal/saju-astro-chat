/**
 * Plain names for what stands in a birth chart. Words only, no signs and no emoji: a page decides
 * for itself how it draws things.
 */

import {
  getAspectMeaning,
  getAstroDignity,
  getHanjaRich,
  getHouseRich,
  getPlanetCore,
  type DignityStatus,
  type HouseNumber,
} from '@/lib/chart-dictionary'
import {
  getElementInterpretation,
  getSibsinInterpretation,
  getTwelveStageInterpretation,
} from '@/lib/saju/interpretations'
import { canonicalTwelveStage } from '@/lib/saju/shinsal'
import { SIBSIN_SHORT } from '@/components/report/atoms/interpretations'
import {
  BRANCH_INFO,
  ELEMENTS,
  SIGN_ABBR,
  SIGN_META,
  STEM_INFO,
} from '@/components/report/integrated/reportTypes'

export type Lang = 'ko' | 'en'
export type Bilingual = Record<Lang, string>
export type ElementKey = 'wood' | 'fire' | 'earth' | 'metal' | 'water'

export const ELEMENT_KEYS: readonly ElementKey[] = ['wood', 'fire', 'earth', 'metal', 'water']

export const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export function elementName(key: string, lang: Lang): string {
  if (!ELEMENTS[key]) return key
  return lang === 'en' ? capital(key) : ELEMENTS[key].ko
}

export function elementText(key: string, lang: Lang): { nature: string; missing: string } {
  const text = getElementInterpretation(ELEMENTS[key]?.ko as never)
  if (!text) return { nature: '', missing: '' }
  return lang === 'en'
    ? { nature: text.nature_en ?? '', missing: text.deficiency_en ?? '' }
    : { nature: text.nature, missing: text.deficiency }
}

/** One of the eight characters of a birth chart, with what it stands for. */
export interface Character {
  char: string
  /** How it is read: 'Gap', '갑'. */
  sound: string
  /** 'Wood', or 'Earth (damp earth, water storage)' for a branch. */
  element: string
  elementKey: ElementKey | null
  /** 'Dragon'. Only the lower character of a pillar has one. */
  animal: string
  nature: string
}

export function character(char: string, lang: Lang): Character {
  const rich = getHanjaRich(char, lang) as {
    name?: string
    element?: string
    nature?: string
    animal?: string
  } | null
  const elementKey = (STEM_INFO[char]?.el ?? BRANCH_INFO[char]?.el ?? null) as ElementKey | null
  return {
    char,
    // The dictionary adds the Chinese sound in brackets. One reading is enough.
    sound: (rich?.name ?? '').replace(/\s*\(.*\)\s*$/, '').trim(),
    element: rich?.element ?? '',
    elementKey,
    animal: rich?.animal ?? '',
    nature: rich?.nature ?? '',
  }
}

/** The part a character plays for the day character: 'Indirect Wealth' and what that means. */
export interface Role {
  name: string
  meaning: string
}

export function roleOf(name: string, lang: Lang): Role | null {
  if (!name || name === '日干') return null
  const text = getSibsinInterpretation(name as never)
  return lang === 'en'
    ? { name: text?.name_en ?? name, meaning: text?.meaning_en ?? '' }
    : { name, meaning: text?.meaning ?? SIBSIN_SHORT[name] ?? '' }
}

export function stageOf(stage: string, lang: Lang): Role | null {
  if (!stage) return null
  const known = canonicalTwelveStage(stage)
  const text = getTwelveStageInterpretation(known as never)
  return lang === 'en'
    ? { name: text?.name_en ?? known, meaning: text?.meaning_en ?? '' }
    : { name: known, meaning: text?.meaning ?? '' }
}

/** 'Aries' and 'Ari' are both in use. */
export const signKey = (sign: string | null | undefined): string =>
  SIGN_ABBR[sign ?? ''] ?? sign ?? ''

const SIGN_EN: Record<string, string> = Object.fromEntries(
  Object.entries(SIGN_ABBR).map(([name, key]) => [key, name])
)

export function signName(sign: string | null | undefined, lang: Lang): string {
  const key = signKey(sign)
  if (!SIGN_META[key]) return key
  return lang === 'en' ? (SIGN_EN[key] ?? key) : `${SIGN_META[key].ko}자리`
}

const SIGN_TRAIT: Record<string, Bilingual> = {
  Ari: { ko: '거침없이 부딪쳐 길을 내는', en: 'bold and pioneering' },
  Tau: { ko: '느긋하고 끈기 있게 쌓는', en: 'steady and grounded' },
  Gem: { ko: '호기심 많고 재빠르게 오가는', en: 'curious and quick-witted' },
  Can: { ko: '정 많고 품어 보살피는', en: 'tender and protective' },
  Leo: { ko: '당당하고 환하게 빛나는', en: 'proud and radiant' },
  Vir: { ko: '꼼꼼하고 실속을 챙기는', en: 'precise and practical' },
  Lib: { ko: '조화를 맞추고 어울리는', en: 'balanced and relational' },
  Sco: { ko: '깊고 강렬하게 파고드는', en: 'deep and intense' },
  Sag: { ko: '자유롭게 멀리 뻗는', en: 'free and far-reaching' },
  Cap: { ko: '현실적으로 끝까지 성취하는', en: 'disciplined and ambitious' },
  Aqu: { ko: '독창적이고 틀을 깨는', en: 'original and unconventional' },
  Pis: { ko: '섬세하고 상상력 넘치는', en: 'sensitive and imaginative' },
}

export const signTrait = (sign: string | null | undefined, lang: Lang): string | null =>
  SIGN_TRAIT[signKey(sign)]?.[lang] ?? null

/** The engine has three names for the same point in the sky. */
const planetKey = (name: string) =>
  name === 'True Node' || name === 'Mean Node' || name === 'North Node' ? 'NorthNode' : name

/** What a planet stands for: 'Self, will, life direction' and two sentences. */
export function planetText(
  name: string,
  lang: Lang,
  isMinor: boolean
): { about: string; meaning: string } {
  const core = getPlanetCore(planetKey(name), lang, isMinor)
  return { about: core?.principle ?? '', meaning: core?.meaning ?? '' }
}

export function houseText(
  house: number,
  lang: Lang,
  isMinor = false
): { name: string; about: string; first: string } {
  const text = getHouseRich(house as HouseNumber, lang, isMinor)
  const about = text?.domain ?? ''
  return { name: text?.name ?? '', about, first: about.split('·')[0].trim() }
}

export function aspectText(type: string, lang: Lang): string {
  return getAspectMeaning(capital(type), lang)?.meaning ?? ''
}

export function dignityText(planet: string, tier: string, lang: Lang): string {
  return getAstroDignity(planetKey(planet), capital(tier) as DignityStatus, lang)?.text ?? ''
}

/** In English: curly quotes, commas instead of dots between words, no loose Chinese characters. */
const typesetEnglish = (text: string): string =>
  text
    .replace(/\s*\([\p{Script=Han}·\s]+\)/gu, '')
    .replace(/(^|[\s(—])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(—])'/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/ · /g, ', ')

/** The sentences of the engine, set the way the site sets its own. Goes through every text in there. */
export function typeset<T>(facts: T, lang: Lang): T {
  if (lang !== 'en') return facts
  if (typeof facts === 'string') return typesetEnglish(facts) as T
  if (Array.isArray(facts)) return facts.map((each) => typeset(each, lang)) as T
  if (!facts || typeof facts !== 'object') return facts
  return Object.fromEntries(
    Object.entries(facts).map(([key, value]) => [key, typeset(value, lang)])
  ) as T
}
