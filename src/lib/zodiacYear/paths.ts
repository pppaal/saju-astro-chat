/** Where the yearly animal pages live. The addresses carry no year, so they never change. */
import type { YearAnimal } from './types'

export const HUB_PATH = '/korean-zodiac'
export const TABLE_PATH = `${HUB_PATH}/table`
/** One page to print, for a class or a library. */
export const SHEET_PATH = `${HUB_PATH}/sheet`

export function animalPath(animal: YearAnimal): string {
  return `${HUB_PATH}/${animal}`
}

/** A table with one seat taken. #me tells the page that the reader is this animal, not a friend of theirs. */
export function ownTablePath(animal: YearAnimal): string {
  return `${TABLE_PATH}/${animal}#me`
}

/**
 * Every animal has its page for visitors. Search engines get them in groups of three, because nobody knows yet how many
 * of our pages they keep: on 24 December look at "Pages" in Search Console. If more than half of our pages are in,
 * add the next group (ox, horse, tiger), then the rest. If not, stop here and look for links from other sites.
 */
export const IN_SEARCH: readonly YearAnimal[] = ['rabbit', 'goat', 'pig']

/** Open for search engines and in the sitemap. */
export const SEARCH_PATHS: readonly string[] = [HUB_PATH, SHEET_PATH, ...IN_SEARCH.map(animalPath)]
