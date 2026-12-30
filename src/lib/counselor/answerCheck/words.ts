/**
 * 답에 나오는 이름을 찾는 정규식 — 이름은 표를 만드는 낱말표에서 가져오고, 답이 흔히 쓰는 다른 말만 여기 더한다.
 */
import { BRANCH_NAMES, STEM_NAMES } from '@/lib/saju/constants'
import { BRANCH_KO, BRANCH_KO_TO_HAN, STEM_KO, STEM_KO_TO_HAN } from '@/lib/saju/ganjiKo'
import { bodyWords, isSheetBody, signWords } from '@/lib/destiny/sheetWords'
import { PALACES } from '@/lib/ziwei/data/palaces'
import { MAIN_STAR_IDS, STARS } from '@/lib/ziwei/data/stars'
import type { AnswerLang } from './types'

type Names = Readonly<Record<string, string>>

/** 말 → id. 긴 말이 먼저 걸리도록 길이 순으로 묶는다. */
export interface Lexicon {
  /** 묶음 없는 정규식 조각. */
  source: string
  idOf: (word: string) => string
}
function lexicon(names: Names, flat: (s: string) => string = (s) => s): Lexicon {
  const words = Object.keys(names).sort((a, b) => b.length - a.length)
  const byWord = new Map(words.map((w) => [flat(w), names[w]]))
  return {
    source: `(?:${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s')).join('|')})`,
    idOf: (word) => byWord.get(flat(word.replace(/\s/g, ' '))) ?? '',
  }
}

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const
const PLANETS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
].filter(isSheetBody)

const SIGN: Readonly<Record<AnswerLang, Lexicon>> = {
  ko: lexicon(Object.fromEntries(SIGNS.map((s) => [signWords(s, 'ko'), s]))),
  en: lexicon(Object.fromEntries(SIGNS.map((s) => [s, s]))),
}
export const signLexicon = (lang: AnswerLang) => SIGN[lang]

const ASCENDANT = {
  ko: ['상승점', '상승 별자리', '상승궁', '상승자리', '어센던트', '라이징'],
  en: ['Ascendant', 'rising sign', 'rising point', 'Rising sign'],
}
const MIDHEAVEN = { ko: ['중천점', 'MC'], en: ['Midheaven', 'midheaven', 'MC'] }
const NODE = { ko: ['북교점'], en: ['North Node', 'north node'] }
const bodyNames = (lang: AnswerLang): Names => ({
  ...Object.fromEntries(PLANETS.map((b) => [bodyWords(b, lang), b])),
  ...Object.fromEntries(ASCENDANT[lang].map((w) => [w, 'Ascendant'])),
  ...Object.fromEntries(MIDHEAVEN[lang].map((w) => [w, 'MC'])),
  ...Object.fromEntries(NODE[lang].map((w) => [w, 'True Node'])),
})
const BODY: Readonly<Record<AnswerLang, Lexicon>> = {
  ko: lexicon(bodyNames('ko')),
  en: lexicon(bodyNames('en')),
}
export const bodyLexicon = (lang: AnswerLang) => BODY[lang]

/** 부처궁은 답에서 부부궁이나 일대일 관계궁이라 한다(rawTables/ziwei.ts). */
const PALACE: Readonly<Record<AnswerLang, Lexicon>> = {
  ko: lexicon({
    ...Object.fromEntries(PALACES.map((p) => [p.ko, p.id])),
    부부궁: 'spouse',
    '일대일 관계궁': 'spouse',
    관계궁: 'spouse',
  }),
  en: lexicon({
    ...Object.fromEntries(PALACES.map((p) => [`${p.en} Palace`, p.id])),
    'Partnership Palace': 'spouse',
    'Relationship Palace': 'spouse',
    'One-to-one Palace': 'spouse',
  }),
}
export const palaceLexicon = (lang: AnswerLang) => PALACE[lang]
export const palaceWord = (id: string, lang: AnswerLang) => {
  const p = PALACES.find((x) => x.id === id)
  return !p ? id : lang === 'ko' ? (id === 'spouse' ? '부부궁' : p.ko) : `${p.en} Palace`
}

/** 주성 열넷만 본다 — 작은 별의 이름은 다른 말과 겹친다(천상 · 천월). */
const STAR: Readonly<Record<AnswerLang, Lexicon>> = {
  ko: lexicon(Object.fromEntries(MAIN_STAR_IDS.map((id) => [STARS[id].ko, id]))),
  en: lexicon(Object.fromEntries(MAIN_STAR_IDS.map((id) => [STARS[id].en, id]))),
}
export const starLexicon = (lang: AnswerLang) => STAR[lang]
export const starWord = (id: string, lang: AnswerLang) =>
  STARS[id as keyof typeof STARS]?.[lang] ?? id

// ─── 간지 ─────────────────────────────────────────────────────────────────────────────

export const STEM = `[${STEM_NAMES.join('')}]`
export const BRANCH = `[${BRANCH_NAMES.join('')}]`
export const STEM_READING = `[${STEM_NAMES.map((c) => STEM_KO[c]).join('')}]`
export const BRANCH_READING = `[${BRANCH_NAMES.map((c) => BRANCH_KO[c]).join('')}]`
/** '丁未' → '정미'. */
export const readingOf = (hanja: string) =>
  [...hanja].map((c) => STEM_KO[c] ?? BRANCH_KO[c] ?? c).join('')
/** '정미' → '丁未'. */
export const pairOfReading = (reading: string) =>
  `${STEM_KO_TO_HAN[reading[0]]}${BRANCH_KO_TO_HAN[reading[1]]}`
export const stemOfReading = (reading: string) => STEM_KO_TO_HAN[reading]

/** 60갑자의 몇 번째 — 없는 짝이면 -1. */
export function pairIndex(pair: string): number {
  const [s, b] = [STEM_NAMES.indexOf(pair[0]), BRANCH_NAMES.indexOf(pair[1])]
  for (let i = 0; i < 60; i++) if (i % 10 === s && i % 12 === b) return i
  return -1
}
export const pairAt = (i: number) => {
  const n = ((i % 60) + 60) % 60
  return `${STEM_NAMES[n % 10]}${BRANCH_NAMES[n % 12]}`
}
/** 입춘부터의 그해의 간지. */
export const yearPair = (year: number) => pairAt(year - 4)

const ANIMALS_EN = 'Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ')
const ANIMALS_KO = '쥐 소 호랑이 토끼 용 뱀 말 양 원숭이 닭 개 돼지'.split(' ')
const ANIMAL: Readonly<Record<AnswerLang, Lexicon>> = {
  ko: lexicon({ ...Object.fromEntries(ANIMALS_KO.map((a, i) => [a, BRANCH_NAMES[i]])), 범: '寅' }),
  en: lexicon({
    ...Object.fromEntries(ANIMALS_EN.map((a, i) => [a, BRANCH_NAMES[i]])),
    Sheep: '未',
    Ram: '未',
  }),
}
export const animalLexicon = (lang: AnswerLang) => ANIMAL[lang]
export const animalWord = (branch: string, lang: AnswerLang) =>
  (lang === 'ko' ? ANIMALS_KO : ANIMALS_EN)[BRANCH_NAMES.indexOf(branch)]

export const ELEMENT_EN = ['Wood', 'Fire', 'Earth', 'Metal', 'Water'] as const
/** 'Yin' 'Water' → '癸'. */
export const stemOfEn = (polarity: string, element: string) =>
  STEM_NAMES[
    ELEMENT_EN.indexOf(element as (typeof ELEMENT_EN)[number]) * 2 + (polarity === 'Yin' ? 1 : 0)
  ]
export const stemInEn = (stem: string) => {
  const i = STEM_NAMES.indexOf(stem)
  return `${i % 2 ? 'Yin' : 'Yang'} ${ELEMENT_EN[Math.floor(i / 2)]}`
}
export const pairWord = (pair: string, lang: AnswerLang) =>
  lang === 'ko'
    ? `${pair}(${readingOf(pair)})`
    : `${stemInEn(pair[0])} ${animalWord(pair[1], 'en')}`
