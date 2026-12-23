/** Names and order of the twelve animals. Small enough for the browser: nothing here needs the engine. */
import { YEAR_ANIMALS, type Localized, type YearAnimal } from './types'

export const ANIMAL_NAMES: Record<YearAnimal, Localized> = {
  rat: { en: 'Rat', ko: '쥐띠' },
  ox: { en: 'Ox', ko: '소띠' },
  tiger: { en: 'Tiger', ko: '호랑이띠' },
  rabbit: { en: 'Rabbit', ko: '토끼띠' },
  dragon: { en: 'Dragon', ko: '용띠' },
  snake: { en: 'Snake', ko: '뱀띠' },
  horse: { en: 'Horse', ko: '말띠' },
  goat: { en: 'Goat', ko: '양띠' },
  monkey: { en: 'Monkey', ko: '원숭이띠' },
  rooster: { en: 'Rooster', ko: '닭띠' },
  dog: { en: 'Dog', ko: '개띠' },
  pig: { en: 'Pig', ko: '돼지띠' },
}

/** The animal itself, not the people born in its year: 토끼, not 토끼띠. For days and months ("the Rabbit's month"). */
export const ANIMAL_KO: Record<YearAnimal, string> = {
  rat: '쥐',
  ox: '소',
  tiger: '호랑이',
  rabbit: '토끼',
  dragon: '용',
  snake: '뱀',
  horse: '말',
  goat: '양',
  monkey: '원숭이',
  rooster: '닭',
  dog: '개',
  pig: '돼지',
}

/** "Rabbits born in January", "Oxen born in 1997". */
export const PLURALS: Record<YearAnimal, string> = {
  rat: 'Rats',
  ox: 'Oxen',
  tiger: 'Tigers',
  rabbit: 'Rabbits',
  dragon: 'Dragons',
  snake: 'Snakes',
  horse: 'Horses',
  goat: 'Goats',
  monkey: 'Monkeys',
  rooster: 'Roosters',
  dog: 'Dogs',
  pig: 'Pigs',
}

/** "a Rabbit", "an Ox". */
export function withArticle(animal: YearAnimal): string {
  return `${animal === 'ox' ? 'an' : 'a'} ${ANIMAL_NAMES[animal].en}`
}

/** What a plain list of birth years says. Somebody born in January or February has to look closer: checkAnimal(). */
export function animalOfYear(year: number): YearAnimal {
  return YEAR_ANIMALS[(((year - 4) % 12) + 12) % 12]
}

export function isYearAnimal(word: string): word is YearAnimal {
  return (YEAR_ANIMALS as readonly string[]).includes(word)
}

/** For sort(): Rat first, Pig last. */
export function byWheel(a: YearAnimal, b: YearAnimal): number {
  return YEAR_ANIMALS.indexOf(a) - YEAR_ANIMALS.indexOf(b)
}

/** The word in our older addresses: /fortune/sheep and /compatibility/zodiac/ox-sheep say "sheep" for the Goat. */
export function oldSlug(animal: YearAnimal): string {
  return animal === 'goat' ? 'sheep' : animal
}

/** The other way round, for links from the older pages. Null for a word that is no animal. */
export function fromOldSlug(slug: string): YearAnimal | null {
  const word = slug === 'sheep' ? 'goat' : slug
  return isYearAnimal(word) ? word : null
}
