// src/lib/social/toon/writer/captions.ts
//
// The words around the picture. The writer gives one line for Instagram and one text for Threads; the line
// with our address, the tags and the description for people who cannot see the picture come from here.

import type { PostGoal } from '@/lib/sales/types'
import type { ToonScript, ToonSeries } from '../types'
import { SERIES_FRAMES, castOf } from './bible'
import { readAloud } from './readAloud'
import { dayNumber } from './shelf'

/**
 * Tags of a series: what the comic is about, for people who look for tarot, the zodiac or astrology. The
 * first two always, the others take turns. No tag for "comics": it brings people who want comics.
 */
const TAGS: Record<ToonSeries, { always: readonly string[]; turns: readonly string[] }> = {
  tarot: {
    always: ['tarot', 'tarotcards'],
    turns: ['tarotreading', 'dailytarot', 'majorarcana', 'tarotreader', 'tarotcommunity'],
  },
  animals: {
    always: ['chinesezodiac', 'zodiacanimals'],
    turns: ['koreanastrology', 'chineseastrology', 'birthyear', 'zodiacmemes', 'koreanzodiac'],
  },
  sky: {
    always: ['astrology', 'zodiacsigns'],
    turns: ['astrologymemes', 'birthchart', 'starsigns', 'astrologyhumor', 'horoscope'],
  },
}

/** Four or five tags without '#'. */
export function toonTags(script: ToonScript, date: string): string[] {
  const { always, turns } = TAGS[script.series]
  const n = dayNumber(date)
  const out = [...always, turns[n % turns.length], turns[(n + 2) % turns.length]]
  if (script.series === 'sky' && castOf(script).includes('mercury')) out.push('mercuryretrograde')
  if (script.series === 'animals' && date.startsWith('2027') && castOf(script).includes('goat')) {
    out.push('yearofthegoat')
  }
  return [...new Set(out)].slice(0, 5)
}

/** The soft line with our address. Another one every day. */
export function siteLine(date: string, series: ToonSeries, goal: PostGoal = 'goal_own'): string {
  const frame = SERIES_FRAMES[series]
  const lines = frame.siteLines(date, goal)
  return lines[dayNumber(date) % lines.length].replace('{page}', frame.page(date, goal))
}

/** What stands above and below the writer's line: our own words, the same way every day. */
export function captionFrame(
  date: string,
  series: ToonSeries,
  goal: PostGoal = 'goal_own'
): { above: string; below: string } {
  const { subjects, more } = SERIES_FRAMES[series]
  return {
    above: subjects[dayNumber(date) % subjects.length],
    below: `${more}\n${siteLine(date, series, goal)}`,
  }
}

/** Every address that our own line may carry. */
export const OWN_PAGES: readonly string[] = [
  'destinypal.com/tarot/daily',
  'destinypal.com/2027',
  'destinypal.com/calendar',
  'destinypal.com/compatibility/free',
]

/** What it is about, the writer's line, a blank line, that more comes, our page. */
export function igCaptionOf(
  fact: string,
  date: string,
  series: ToonSeries,
  goal: PostGoal = 'goal_own'
): string {
  const { above, below } = captionFrame(date, series, goal)
  return `${above}\n${fact}\n\n${below}`
}

const ABOVE: ReadonlySet<string> = new Set(
  Object.values(SERIES_FRAMES).flatMap((frame) => frame.subjects)
)

/** The part of a caption that the writer wrote. The captions of the first week have no line above it. */
export function factOf(igCaption: string): string {
  const at = igCaption.lastIndexOf('\n\n')
  const top = at < 0 ? igCaption : igCaption.slice(0, at)
  const [first, ...rest] = top.split('\n')
  return rest.length > 0 && ABOVE.has(first) ? rest.join('\n') : top
}

/** Everything in a caption that is ours, for the check of its addresses. */
export const oursOf = (igCaption: string): string => igCaption.replace(factOf(igCaption), '\n')

/** Longest description of a picture for people who cannot see it. */
export const ALT_MAX = 900

/** The spoken description of the comic: what is seen and said, nothing else. */
export function altTextOf(script: ToonScript): string {
  const text = `Comic: ${script.title}. ${readAloud(script)
    .replace(/^Huge words on the first picture: /, 'Title: ')
    .replace(/\n/g, ' ')}`
  if (text.length <= ALT_MAX) return text
  const cut = text.slice(0, ALT_MAX - 3)
  return `${cut.slice(0, cut.lastIndexOf(' '))}...`
}
