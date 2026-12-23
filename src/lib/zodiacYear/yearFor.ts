/**
 * Which year the pages show. From 1 December that's the next one, because then people look ahead.
 * A year without words is never shown: until the next twelve are written, the pages stay on the last one.
 */
import { yearFacts } from './facts'
import { WORDS, type WordYear } from './words'

export interface ShownYear {
  year: WordYear
  /** The year has ended and the next one isn't written yet: the page says so in one line. */
  over: boolean
}

export function yearFor(now: Date): ShownYear {
  const newYork = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
  }).format(now)
  const [y, m] = newYork.split('-').map(Number)
  const wanted = m === 12 ? y + 1 : y
  const written = Object.keys(WORDS).map(Number) as WordYear[]
  const year = written.filter((one) => one <= wanted).at(-1) ?? written[0]
  return { year, over: now.getTime() >= Date.parse(yearFacts(year).endsSaju.utc) }
}
