// src/lib/social/reach/texts.ts
//
// The one written post a day on Threads: the reader's birth-year animal and 2027, a card, or the Moon of this evening.
// The facts come from our own engine and tables, the sentence next to them from words.ts. No AI, no cost.
//
//   * Which one follows from the date alone: animal, card, Moon in turn; after the Goat year has begun only card and
//     Moon. The same words come back after 44 days at the earliest.
//   * A solemn day has none. SOCIAL_REACH_TEXT=off: none at all. Posting needs the sales AI to be on, or a tap
//     (pick.ts extraAllowed).
//   * The brake: when people look at the texts less than half as often as at the comics, the text stops by itself. The
//     page says so, and a tap brings it back for good.

import { randomUUID } from 'crypto'
import { localHourUtc, skyLongitudeAt } from '@/lib/calendar-engine/exactContacts'
import { logger } from '@/lib/logger'
import { fixedChange, noteFixedChange } from '@/lib/sales/store'
import type { TextLabel } from '@/lib/sales/types'
import { SOCIAL_DAY_TIMEZONE, recentSocialDayKeys } from '../dayKey'
import { getDrafts } from '../draftStore'
import { animalNameEn, birthYearsOf, seriesYearFacts, yearRelations } from '../series'
import { toonDay } from '../toon/pipeline/config'
import { MAJOR_CARDS, SIGN_NAMES, monthDay, solemnDay } from '../toon/writer/brief'
import { dayNumber } from '../toon/writer/shelf'
import { textHits } from '../toon/writer/textRules'
import type { SocialCategory, SocialPostDraft } from '../types'
import { reachTextHits } from './rules'
import { CARD_LINES, MOON_LINES, YEAR_LINES } from './words'
import type { ToonAnimal } from '../toon/types'

export interface ReachText {
  label: TextLabel
  category: SocialCategory
  /** What it is about, for the admin. */
  subject: string
  text: string
}

/** The reader's animal and the year 2027. Null once the year has begun for everybody, or when the engine disagrees. */
function yearText(date: string): ReachText | null {
  const begins = seriesYearFacts().lunarNewYear
  if (date > begins) return null
  const all = yearRelations()
  const { animal, relation } = all[Math.floor(dayNumber(date) / 3) % all.length]
  const name = animalNameEn(animal)
  const { fits, line } = YEAR_LINES[name.toLowerCase() as ToonAnimal]
  if (fits !== relation) return null
  const years = birthYearsOf(animal)
  const born = `${years.slice(0, -1).join(', ')} or ${years[years.length - 1]}`
  return {
    label: 'text_year',
    category: 'zodiac',
    subject: `${name}, 2027`,
    text: [
      `Born in ${born}, you are ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}.`,
      line(date === begins ? 'starts today' : `starts ${monthDay(begins)}`),
      '(January or early February birthday: one animal back.)',
    ].join('\n'),
  }
}

/** One of the 22 great cards, the right way up or upside down: 44 days until the same one comes back. */
function cardText(date: string): ReachText {
  const n = MAJOR_CARDS.length
  const at = dayNumber(date) % (2 * n)
  // 5 and 22 have no common part, so all the cards come up, and neighbours are far apart.
  const index = (at * 5) % n
  const [card, down] = [MAJOR_CARDS[index], at >= n]
  const side = down ? 'down' : 'up'
  return {
    label: 'text_card',
    category: 'tarot',
    subject: `${card.name}${down ? ', upside down' : ''}`,
    text: `Today's card is ${card.name}${down ? ', upside down' : ''}: ${card[side]}.\n${CARD_LINES[index][side]}`,
  }
}

const MOON_MONTH_MS = 27.321661 * 86_400_000
/** A moment at which the Moon entered Aries. Only for counting its rounds. */
const MOON_START = Date.UTC(2027, 0, 13, 12)

/**
 * The Moon of this evening. Null when it changes its sign between 6 pm and 3 am in New York, and when the last text
 * about the Moon, `step` days ago, was about the same sign.
 */
function moonText(date: string, step: number): ReachText | null {
  const at = (hour: number) => localHourUtc(date, SOCIAL_DAY_TIMEZONE, hour)
  const signAt = (hour: number) => Math.floor(skyLongitudeAt('Moon', at(hour)) / 30)
  const lon = skyLongitudeAt('Moon', at(21))
  const sign = signAt(21)
  if (signAt(18) !== sign || signAt(27) !== sign || signAt(21 - 24 * step) === sign) return null
  const { means, lines } = MOON_LINES[SIGN_NAMES[sign]]
  const round = Math.round((at(21) - MOON_START) / MOON_MONTH_MS - lon / 360)
  return {
    label: 'text_moon',
    category: 'astrology',
    subject: `Moon in ${SIGN_NAMES[sign]}`,
    text: `The Moon is in ${SIGN_NAMES[sign]} tonight. In astrology that stands for ${means}.\n${lines[Math.abs(round) % 2]}`,
  }
}

/** The text of a day. Pure: the same date gives the same text. Null on a solemn day. */
export function reachText(date: string): ReachText | null {
  if (solemnDay(date)) return null
  const turns =
    date <= seriesYearFacts().lunarNewYear ? [yearText, cardText, moonText] : [cardText, moonText]
  return turns[dayNumber(date) % turns.length](date, turns.length) ?? cardText(date)
}

export function reachTextOn(): boolean {
  const v = (process.env.SOCIAL_REACH_TEXT || '').trim().toLowerCase()
  return !['off', 'false', '0'].includes(v)
}

const middle = (all: readonly number[]): number => {
  const s = [...all].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

/** The brake looks at four weeks, and only at posts whose numbers are final (insights.ts reads them for 7 days). */
const BRAKE_DAYS = 28
const FINAL_AFTER_DAYS = 7
/** Three weeks of texts, with room for a few days without one. */
const BRAKE_MIN_TEXTS = 18

/** Are the texts seen less than half as often as the comics on Threads? False as long as there is too little to say. */
async function textsFlop(now: Date): Promise<boolean> {
  const days = recentSocialDayKeys(BRAKE_DAYS, now).slice(FINAL_AFTER_DAYS)
  const posts = (await Promise.all(days.map((d) => getDrafts(d)))).flat()
  const views = (is: (d: SocialPostDraft) => boolean) =>
    posts.filter(is).flatMap((d) => {
      const v = d.variants.find((x) => x.platform === 'threads')
      return v?.metrics ? [v.metrics.views] : []
    })
  const texts = views((d) => d.extra?.kind === 'text')
  const comics = views((d) => d.toon?.on === 'threads')
  return (
    texts.length >= BRAKE_MIN_TEXTS &&
    comics.length >= BRAKE_MIN_TEXTS &&
    middle(texts) < middle(comics) / 2
  )
}

/** Has the brake stopped the texts? What cannot be read counts as stopped: a missing text harms nobody. */
async function stopped(now: Date): Promise<boolean> {
  const note = await fixedChange('text_stopped', now)
  if (note === 'unread') return true
  if (note) return note.undoneAt === undefined
  if (!(await textsFlop(now))) return false
  const noted = await noteFixedChange('text_stopped', now)
  logger.warn('[social/reach] the written posts stop: seen less than half as often as the comics', {
    noted,
  })
  return true
}

/** The written post of a day, checked and not stored. Null: none today. */
export async function reachTextDraft(
  date: string,
  now: Date = new Date()
): Promise<SocialPostDraft | null> {
  if (!reachTextOn() || !toonDay(date)) return null
  const post = reachText(date)
  if (!post || (await stopped(now))) return null
  const at = now.toISOString()
  const draft: SocialPostDraft = {
    id: randomUUID(),
    date,
    locale: 'en',
    category: post.category,
    cardName: post.subject,
    cardImage: '',
    isReversed: false,
    hook: post.text.split('\n')[0],
    variants: [{ platform: 'threads', caption: post.text, hashtags: [] }],
    status: 'pending',
    createdAt: at,
    updatedAt: at,
    extra: { kind: 'text', on: 'threads', label: post.label },
  }
  const hits = [...reachTextHits(draft), ...textHits(post.text)]
  if (hits.length > 0) {
    logger.error('[social/reach] written post held back by the text rules', { date, hits })
    return null
  }
  return draft
}
