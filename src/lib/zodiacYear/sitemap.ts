/** The pages for the list that search engines read (app/sitemap.ts), each with the day its words last changed. */
import { HUB_PATH, IN_SEARCH, animalPath } from './paths'
import { WORDS } from './words'
import { yearFor } from './yearFor'

export function zodiacYearPages(now: Date = new Date()): { path: string; day: string }[] {
  const { checked } = WORDS[yearFor(now).year]
  return [HUB_PATH, ...IN_SEARCH.map(animalPath)].map((path) => ({ path, day: checked }))
}
