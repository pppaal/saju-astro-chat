/**
 * What the longer text says about the reader and the years: the age, somebody the reader has not told us
 * about, the animal of a year. The sheet knows all of it, so a wrong word here is a wrong fact.
 */
import type { Bi } from '../types'
import { ANIMAL } from '../words'
import type { AiLang, FactSheet } from './types'
import { applyRule, type Around, type Rule } from './words'

type Reader = Pick<FactSheet, 'lang' | 'version' | 'age'>

export interface WrongFact {
  at: number
  words: string
  /** What is true instead. */
  truth: string
}

/** In the order of the twelve letters, the Rat first. 2020 was a Rat year. */
const ANIMALS: readonly Bi[] = Object.values(ANIMAL)
const animalOfYear = (year: number): Bi => ANIMALS[(((year - 2020) % 12) + 12) % 12]

const NAMES: Readonly<Record<AiLang, string>> = {
  en: [...ANIMALS.map(({ en }) => en), 'Sheep', 'Ram'].join('|'),
  ko: ANIMALS.map(({ ko }) => ko).join('|'),
}
const YEAR_OF: Readonly<Record<AiLang, RegExp>> = {
  en: new RegExp(
    `\\b(?<year>(?:19|20)\\d\\d) (?:is|was|will be) (?:the |an? )?(?:last |next )?(?:year of the )?(?:(?:Yin|Yang|Wood|Fire|Earth|Metal|Water) ){0,2}(?<animal>${NAMES.en})\\b`,
    'g'
  ),
  ko: new RegExp(
    `(?<year>(?:19|20)\\d\\d)년[은는] (?:[가-힣]+ ){0,2}(?<animal>${NAMES.ko})(?:의 |띠 )?해`,
    'g'
  ),
}

/** An age the reader has now or gets soon. "The year you turned 27" is another matter. */
const AGE: Readonly<Record<AiLang, RegExp>> = {
  en: /\b(?:at (?=\d\d,? you\b)|you(?:(?:['’]ll| will)? turn|(?:['’]re| are)(?: now)?) )(?<age>\d{2,3})(?= (?:years old|now|this year|in 20\d\d|on|you)\b|[.,;:!?]|$)/gi,
  ko: /(?<![\d년])(?:만 ?)?(?<age>\d{2,3}) ?(?:세|살)(?=[가이] (?:돼|되|됩|넘)|(?:예|이에)요|입니다)/g,
}
/** Another year stands in the sentence: the age belongs there. */
const OTHER_YEAR_KO = /(?:19|20)\d\d년/g

/** Nobody told us that the reader is married, so "your husband" is a guess. */
const SPOUSE: Readonly<Record<AiLang, Rule>> = {
  en: {
    re: /\byour (?:husband|wife|spouse|fianc[eé]e?|boyfriend|girlfriend)\b(?! or\b)/gi,
    before: /\b(?:if|whether|or)\b/i,
  },
  ko: {
    re: /(?<![가-힣])(?:남편|아내|신랑|신부|남자친구|여자친구|남자 친구|여자 친구)(?=[이가은는을를과와의도]|에게|한테|께)(?!이든|이나)/g,
    before:
      /(?:의|친구|언니|누나|오빠|동생|이모|고모|엄마|아빠|있다면|있으면|이나|이든|든) ?$|(?:면|거나) /,
  },
}
/** Only for a reader who is with someone. */
const SOMEONE_NEW: Readonly<Record<AiLang, Rule>> = {
  en: {
    re: /\bmeet (?:someone|somebody) new\b|\b(?:a |the )?new (?:love|romance|partner)\b/gi,
    before: /\b(?:no|not|nobody|never|you two|together|both of you|[a-z]+n['’]t)\b/i,
  },
  ko: {
    re: /새(?:로운)? 사람을 만나[^.!?]{0,12}(?:설레|반하|반해|사랑|끌리|끌려)|새(?:로운)? (?:인연|사랑)/g,
    after: /아니|않|없|둘이|같이/,
  },
}

const SAY = {
  year: {
    en: (year: number) => `${year} belongs to the ${animalOfYear(year).en}.`,
    ko: (year: number) => `${year}년은 ${animalOfYear(year).ko}의 해예요.`,
  },
  age: {
    en: (age: number) => `the reader is ${age} on January 1 and turns ${age + 1} during the year.`,
    ko: (age: number) => `읽는 사람은 1월 1일에 만 ${age}세, 생일이 지나면 만 ${age + 1}세예요.`,
  },
  spouse: {
    en: () => 'the facts do not say that the reader has one.',
    ko: () => '읽는 사람에게 이런 사람이 있다는 사실은 없어요.',
  },
  someoneNew: {
    en: () => 'the reader is with someone, so nobody new is to be met.',
    ko: () => '읽는 사람은 짝이 있어서 새 사람 얘기는 맞지 않아요.',
  },
} as const

export function findWrongFacts(line: string, reader: Reader, around: Around): WrongFact[] {
  const { lang, version, age } = reader
  const out: WrongFact[] = []
  const add = (found: RegExpMatchArray, truth: string): void => {
    out.push({ at: found.index ?? 0, words: found[0], truth })
  }
  for (const found of line.matchAll(YEAR_OF[lang])) {
    const { year, animal } = found.groups as { year: string; animal: string }
    const right = animalOfYear(Number(year))[lang]
    const same = animal === right || (right === 'Goat' && (animal === 'Sheep' || animal === 'Ram'))
    if (!same) add(found, SAY.year[lang](Number(year)))
  }
  for (const found of line.matchAll(AGE[lang])) {
    const said = Number(found.groups?.age)
    if (said >= age && said <= age + 2) continue
    const sentence = around(found.index, found.index + found[0].length).join(' ')
    if (lang === 'ko' && (sentence.match(OTHER_YEAR_KO) ?? []).some((y) => y !== '2027년')) continue
    if (lang === 'en' && /\b(?:if|when|once|by the time)\b/i.test(sentence)) continue
    add(found, SAY.age[lang](age))
  }
  for (const found of applyRule(SPOUSE[lang], line, around)) add(found, SAY.spouse[lang]())
  if (version === 'with')
    for (const found of applyRule(SOMEONE_NEW[lang], line, around))
      add(found, SAY.someoneNew[lang]())
  return out
}
