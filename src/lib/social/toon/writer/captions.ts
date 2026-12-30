// src/lib/social/toon/writer/captions.ts
//
// The words around the picture. The writer gives one line for Instagram and one text for Threads; the line
// with our address, the tags and the description for people who cannot see the picture come from here.

import type { ToonScript, ToonSeries } from '../types'
import { SERIES_FRAMES, castOf } from './bible'
import { readAloud } from './readAloud'
import { dayNumber } from './shelf'

/** Tags of a series. The first two always, the others take turns. */
const TAGS: Record<ToonSeries, { always: readonly string[]; turns: readonly string[] }> = {
  tarot: {
    always: ['tarot', 'webcomic'],
    turns: ['tarotcards', 'tarotreading', 'relatablecomics', 'dailytarot', 'comicstrip'],
  },
  animals: {
    always: ['chinesezodiac', 'webcomic'],
    turns: ['koreanastrology', 'zodiacanimals', 'relatablecomics', 'zodiacmemes', 'comicstrip'],
  },
  sky: {
    always: ['astrology', 'webcomic'],
    turns: ['astrologymemes', 'zodiacsigns', 'relatablecomics', 'astrologyhumor', 'comicstrip'],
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
export function siteLine(date: string, series: ToonSeries): string {
  const frame = SERIES_FRAMES[series]
  const lines = frame.siteLines(date)
  return lines[dayNumber(date) % lines.length].replace('{page}', frame.page(date))
}

/** Every address that our own line may carry. */
export const OWN_PAGES: readonly string[] = [
  'destinypal.com/tarot/daily',
  'destinypal.com/2027',
  'destinypal.com/calendar',
  'destinypal.com/compatibility/free',
]

/** The writer's line, a blank line, our line. */
export const igCaptionOf = (fact: string, date: string, series: ToonSeries): string =>
  `${fact}\n\n${siteLine(date, series)}`

/** The part of a caption that the writer wrote (everything above our line). */
export const factOf = (igCaption: string): string => {
  const at = igCaption.lastIndexOf('\n\n')
  return at < 0 ? igCaption : igCaption.slice(0, at)
}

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
