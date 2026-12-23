/** Whole pages as data: what a visitor reads and what search engines get, for one year. For the server only. */
import { ANIMAL_KO, ANIMAL_NAMES } from './animals'
import { animalYearFacts, animalYearLinks, hubFacts, yearFacts } from './facts'
import { HUB_PATH, SHEET_PATH, animalPath } from './paths'
import type {
  AnimalYearPage,
  Localized,
  YearAnimal,
  ZodiacYearHubPage,
  ZodiacYearSheet,
} from './types'
import { WORDS, type WordYear } from './words'
import { SHARED } from './words/shared'
import { SHEET } from './words/sheet'

export function animalYearPage(animal: YearAnimal, year: WordYear): AnimalYearPage {
  const { published, checked, animals } = WORDS[year]
  const yearAnimal = yearFacts(year).animal
  return {
    meta: {
      path: animalPath(animal),
      title: { en: SHARED.en.title(animal, year), ko: SHARED.ko.title(animal, year) },
      description: animals[animal].description,
      h1: {
        en: SHARED.en.h1(animal, year, yearAnimal),
        ko: SHARED.ko.h1(animal, year, yearAnimal),
      },
    },
    facts: animalYearFacts(animal, year),
    words: animals[animal],
    links: animalYearLinks(animal),
    published,
    checked,
  }
}

export function zodiacYearHubPage(year: WordYear): ZodiacYearHubPage {
  const { published, checked, hub, animals } = WORDS[year]
  const lines = Object.fromEntries(
    Object.entries(animals).map(([animal, { line }]) => [animal, line])
  ) as Record<YearAnimal, Localized>
  return {
    meta: { path: HUB_PATH, title: hub.title, description: hub.description, h1: hub.h1 },
    facts: hubFacts(year),
    words: hub,
    lines,
    published,
    checked,
  }
}

export function zodiacYearSheet(year: WordYear): ZodiacYearSheet {
  const { published, checked } = WORDS[year]
  const facts = hubFacts(year)
  const { en, ko } = SHEET
  return {
    meta: {
      path: SHEET_PATH,
      title: { en: en.title(facts), ko: ko.title(facts) },
      description: { en: en.description(facts), ko: ko.description(facts) },
      h1: { en: en.h1, ko: ko.h1 },
    },
    facts,
    published,
    checked,
  }
}

/** "Year of the Goat 2027": the hub's name on the way back up and for the trail in search results. */
export function hubName(year: number): Localized {
  const { animal } = yearFacts(year)
  return {
    en: `Year of the ${ANIMAL_NAMES[animal].en} ${year}`,
    ko: `${year}년 ${ANIMAL_KO[animal]}의 해`,
  }
}
