/** The pages for the list that search engines read (app/sitemap.ts), each with the day its words last changed. */
import { SEARCH_PATHS } from './paths'
import { WORDS } from './words'
import { yearFor } from './yearFor'

export function zodiacYearPages(now: Date = new Date()): { path: string; day: string }[] {
  const { checked } = WORDS[yearFor(now).year]
  return SEARCH_PATHS.map((path) => ({ path, day: checked }))
}
