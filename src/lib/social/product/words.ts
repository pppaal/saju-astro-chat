// src/lib/social/product/words.ts
//
// Every word of the example card. Nothing here is written by an AI: sentences from tables, with values that
// facts.ts took from our own pages. No price, no promise, nobody real. Pure; must not import the chart engine
// (the publish cron reads the replies of this file).
//
// The big letters are what the made-up person says about the result. A new one: one short sentence a tired friend
// could say out loud, about the kitchen, the phone or the office. No joke about the birthday, no advice, nothing about the reader.

import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'
import type { Area } from '@/lib/destiny/yearReport/areas'
import type { ToonFace } from '../toon/types'
import type { ProductCard } from './types'

type Product = ProductCard['product']

/** The page that makes the same thing for the reader. */
export const PRODUCT_PATHS: Record<Product, string> = {
  year: '/2027',
  calendar: '/calendar',
  couple: '/compatibility/free',
  card: '/tarot/daily',
}

/** The sentence before the link in our own reply under the card. */
export const PRODUCT_REPLIES: Record<Product, readonly [string, string]> = {
  year: [
    'That was a made-up person. A free first look at your own 2027, from your birth date:',
    'The example is made up, the dates are calculated. Yours, free to look at:',
  ],
  calendar: [
    'That was a made-up person. Your own month, day by day, free:',
    'The example is made up, the days are calculated. Your month, free:',
  ],
  couple: [
    'That was a made-up couple. Two birthdays and you see your own, free:',
    'The example is made up, the numbers are calculated. Yours, free:',
  ],
  card: [
    "That was somebody else's card. Yours for today is here, free:",
    'One card a day, free. Yours is still face down:',
  ],
}

/** The big letters with the face that says them. */
export interface Saying {
  text: string
  face: ToonFace
}
const say = (face: ToonFace, ...texts: string[]): Saying[] => texts.map((text) => ({ text, face }))

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const partsOf = (date: string): [number, number, number] => {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}
export const monthName = (date: string): string => MONTHS[partsOf(date)[1] - 1]
export const weekdayOf = (date: string): string => {
  const [y, m, d] = partsOf(date)
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}
/** 'July 7' */
export const dayName = (date: string): string => `${monthName(date)} ${partsOf(date)[2]}`
/** 'May 14, 1994' */
export const birthName = (date: string): string => `${dayName(date)}, ${partsOf(date)[0]}`
/** '10:05 a.m.' */
export function clockName(time: string): string {
  const [h, m] = time.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`
}
const ordinal = (n: number): string => {
  const end = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${end}`
}
const count = (n: number, one: string, many: string): string =>
  `${n || 'No'} ${n === 1 ? one : many}`

/* ------------------------------------------------------------------ calendar */

/** {D} is the weekday of the best day. */
const DAY_SAYINGS: Record<KindId, readonly Saying[]> = {
  date: [
    ...say('love', '{D} I flirt', '{D} I text first'),
    ...say('smug', '{D} I wear the good shirt', '{D} I iron a shirt'),
  ],
  family: [
    ...say('deadpan', '{D} I call my mom', '{D} is dinner at my mom’s'),
    ...say('smug', '{D} I bring the potato salad', '{D} I am the nice sibling'),
  ],
  friends: [
    ...say('suspicious', '{D} I have plans. Weird.'),
    ...say('happy', '{D} I leave the house', '{D} I see people'),
    ...say('smug', '{D} I answer the group chat'),
  ],
  work: [
    ...say('smug', '{D} I ask my boss', '{D} I look very busy'),
    ...say('worried', '{D} I speak in the meeting'),
    ...say('grin', '{D} I say my idea out loud'),
  ],
  project: [
    ...say('grin', '{D} I start. Really.', '{D} I build the shelf'),
    ...say('deadpan', '{D} I open the laptop'),
    ...say('smug', '{D} I finish something'),
  ],
  favor: [
    ...say('smug', '{D} I ask nicely', '{D} I borrow the ladder'),
    ...say('worried', '{D} I need a favor'),
  ],
  talk: [
    ...say('calm', '{D} I say it', '{D} we talk about the dishes'),
    ...say('worried', '{D} I bring it up'),
    ...say('deadpan', '{D} we need to talk'),
  ],
  chores: [
    ...say('sleepy', '{D} I clean. Allegedly.'),
    ...say('deadpan', '{D} I face the laundry', '{D} I wash the one pan'),
    ...say('shock', '{D} I find the floor'),
  ],
  paper: [
    ...say('suspicious', '{D} I open the mail', '{D} I read page two'),
    ...say('deadpan', '{D} I fill in the form'),
  ],
  study: [
    ...say('smug', '{D} I read a whole page', '{D} I learn one thing'),
    ...say('suspicious', '{D} I open the manual'),
    ...say('deadpan', '{D} I open the book'),
  ],
  sport: [
    ...say('panic', '{D} I run. Once.'),
    ...say('smug', '{D} I take the stairs'),
    ...say('suspicious', '{D} I look for the gym'),
  ],
  travel: [
    ...say('happy', '{D} I leave town', '{D} I drive somewhere'),
    ...say('smug', '{D} I pack one bag'),
  ],
  rest: [
    ...say('sleepy', '{D} I do nothing', '{D} I nap'),
    ...say('happy', '{D} I stay on the couch'),
  ],
}

const MONTH_ENDS = [
  'Another birthday, another month.',
  'Born another day? Other dates.',
  'A different birthday gives a different month.',
] as const

export interface CalendarValues {
  /** The best day, 'YYYY-MM-DD'. */
  best: string
  kind: KindId
  /** What the page calls it: 'Best day for a date'. */
  title: string
  good: number
  easy: number
}

/* ------------------------------------------------------------------ 2027 */

/** One word for a part of life, in the picture and in the sentence. */
export const AREA_WORD: Record<Area, string> = {
  you: 'me',
  people: 'people',
  work: 'work',
  home: 'home',
  making: 'ideas',
}
const AREA_TOPIC: Record<Area, string> = {
  you: 'yourself',
  people: 'love and people',
  work: 'work',
  home: 'home',
  making: 'ideas',
}

/**
 * {M} is the month of the first key weeks. Three of every area have to do without '{M} I …': in May that reads as the
 * question "May I …" (sayingsOf leaves them out).
 */
const MONTH_SAYINGS: Record<Area, readonly Saying[]> = {
  you: [
    ...say('smug', '{M} is about me', '{M}: me, me, me', '{M} is mine'),
    ...say('happy', '{M} I do my own thing'),
  ],
  people: [
    ...say('worried', '{M} is about people. Oh no.'),
    ...say('suspicious', '{M}: so many people', '{M} I meet the neighbors'),
    ...say('happy', '{M}: I am almost social'),
  ],
  work: [
    ...say('dead_inside', '{M} is about work. Great.'),
    ...say('deadpan', '{M}: I am in a meeting', '{M} I answer all emails'),
    ...say('panic', '{M} is the busy one'),
  ],
  home: [
    ...say('happy', '{M} is about home. Finally.', '{M} I stay in'),
    ...say('sleepy', '{M}: me and the couch'),
    ...say('smug', '{M} I hang the picture', '{M}: shoes off, door shut'),
  ],
  making: [
    ...say('grin', '{M} is for ideas. Hide.', '{M} I have an idea'),
    ...say('smug', '{M} I make something'),
    ...say('deadpan', '{M}: new idea, no plan', '{M}: ideas in the shower'),
  ],
}

const YEAR_ENDS = [
  'Another birthday, other weeks.',
  'Born another day? Other weeks.',
  'A different birthday gives different weeks.',
] as const

export interface YearValues {
  from: string
  to: string
  area: Area
}

/** The month with most of the days. */
export function mainMonth(from: string, to: string): string {
  const [y, m, d] = partsOf(from)
  if (from.slice(0, 7) === to.slice(0, 7)) return from
  const inFirst = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1
  return partsOf(to)[2] > inFirst ? to : from
}

/* ------------------------------------------------------------------ couple */

/** {N} is the score out of 100. From the first row that fits. */
const SCORE_SAYINGS: ReadonlyArray<{ from: number; say: readonly Saying[] }> = [
  {
    from: 78,
    say: [
      ...say('smug', '{N}! Told you so.', '{N}! We framed it.'),
      ...say('love', '{N}! Look at us.'),
      ...say('grin', '{N}! Hang it on the fridge.'),
    ],
  },
  {
    from: 68,
    say: [
      ...say('happy', '{N}. We’ll take it.', '{N}. Not bad for us.'),
      ...say('smug', '{N}. I had less in math.', '{N}. Good enough for brunch.'),
    ],
  },
  {
    from: 60,
    say: [
      ...say('deadpan', '{N}. We’ve seen worse.', '{N}. It’s a start.'),
      ...say('smug', '{N}. We round up.'),
      ...say('happy', '{N}. More than our plants get.'),
    ],
  },
  {
    from: 0,
    say: [
      ...say('deadpan', '{N}. We’re still going out.', '{N}. We checked twice.'),
      ...say('smug', '{N}. Challenge accepted.'),
      ...say('suspicious', '{N}. Who counted this?'),
    ],
  },
]

/** The second face beside the one that talks. */
const REPLY_FACE: Partial<Record<ToonFace, ToonFace>> = {
  smug: 'deadpan',
  love: 'love',
  grin: 'suspicious',
  happy: 'happy',
  deadpan: 'worried',
  suspicious: 'deadpan',
  calm: 'calm',
}

const COUPLE_ENDS = [
  'Two other birthdays, another number.',
  'Every pair of birthdays has its own number.',
  'Two different birthdays give a different number.',
] as const

export interface CoupleValues {
  score: number
  /** 'Takes some work' */
  grade: string
  best: { label: string; score: number }
  low: { label: string; score: number }
}

/* ------------------------------------------------------------------ card of the day */

/**
 * Cards that are shown, upright or upside down, and what somebody says who has just turned one over. Left out: the
 * heavy ones, religion, and what speaks of money.
 */
export const CARD_SAYINGS: ReadonlyArray<{ id: number; reversed: boolean; saying: Saying }> = (
  [
    [0, 0, 'suspicious', 'I got the Fool. Rude.'],
    [1, 0, 'smug', 'I can fix the Wi-Fi.'],
    [3, 0, 'smug', 'I watered a plant.'],
    [4, 0, 'deadpan', 'I made a chore chart.'],
    [6, 0, 'deadpan', 'The Lovers. I live alone.'],
    [7, 0, 'grin', 'I found my keys.'],
    [8, 0, 'worried', 'I can’t open jars.'],
    [9, 0, 'calm', 'I am not going out.'],
    [11, 0, 'angry', 'Who ate my sandwich?'],
    [14, 0, 'smug', 'One cookie. Okay, two.'],
    [17, 0, 'happy', 'I have a good feeling.'],
    [19, 0, 'sleepy', 'The Sun. I stayed in bed.'],
    [21, 0, 'happy', 'I finished one thing.'],
    [21, 1, 'deadpan', 'Almost done. Since May.'],
    [22, 0, 'grin', 'I have an idea. Run.'],
    [23, 0, 'smug', 'I wrote a list. Scary.'],
    [25, 0, 'love', 'Somebody brought cake.'],
    [26, 0, 'angry', 'The group chat. Again.'],
    [27, 0, 'smug', 'I parked well. Once.'],
    [28, 0, 'deadpan', 'No, you move.'],
    [29, 0, 'panic', 'So many messages.'],
    [29, 1, 'dead_inside', 'Still loading.'],
    [30, 0, 'dead_inside', 'One more email.'],
    [31, 0, 'panic', 'One trip. All the bags.'],
    [31, 1, 'smug', 'Somebody else can do it.'],
    [32, 0, 'grin', 'What does this button do?'],
    [33, 0, 'shock', 'I said yes. To what?'],
    [34, 0, 'smug', 'I wore the big hat.'],
    [35, 0, 'grin', 'Follow me. I’m lost.'],
    [36, 0, 'love', 'I hugged a neighbor.'],
    [37, 0, 'love', 'We like the same fries.'],
    [38, 0, 'happy', 'We stayed until nine.'],
    [39, 0, 'dead_inside', 'Nothing on TV. Again.'],
    [41, 0, 'happy', 'I kept the old ticket.'],
    [42, 0, 'worried', 'I can’t pick a movie.'],
    [44, 0, 'smug', 'I got the window seat.'],
    [46, 0, 'shock', 'There’s a fish in my cup.'],
    [47, 0, 'love', 'I wrote a poem. Sorry.'],
    [48, 0, 'calm', 'Tell me everything.'],
    [49, 0, 'deadpan', 'I stayed calm. In traffic.'],
    [50, 0, 'grin', 'Now I get the joke.'],
    [51, 0, 'worried', 'Tacos or pizza?'],
    [53, 0, 'sleepy', 'Nap time.'],
    [54, 1, 'deadpan', 'Fine. I’m sorry.'],
    [56, 1, 'worried', 'It was me. I ate it.'],
    [60, 0, 'suspicious', 'I have questions.'],
    [61, 0, 'panic', 'Sent. Oh no.'],
    [62, 0, 'deadpan', 'I said no.'],
    [65, 0, 'panic', 'Lunch and laundry. At once.'],
    [66, 0, 'smug', 'We read the manual.'],
    [69, 0, 'love', 'Here. Take my fries.'],
    [70, 0, 'suspicious', 'Is it growing yet?'],
    [71, 0, 'deadpan', 'Again. From the top.'],
    [74, 1, 'sleepy', 'Later.'],
    [75, 0, 'deadpan', 'Same lunch. Every day.'],
    [76, 0, 'calm', 'Did you eat?'],
  ] as const
).map(([id, reversed, face, text]) => ({ id, reversed: reversed === 1, saying: { face, text } }))

const CARD_ENDS = [
  'One card a day, and everybody draws their own.',
  'Another visitor, another card.',
  'Your card for today is a different draw.',
] as const

export interface CardValues {
  id: number
  name: string
  reversed: boolean
  keywords: readonly string[]
}

/* ------------------------------------------------------------------ one card in words */

export type ProductValues =
  | { product: 'calendar'; values: CalendarValues }
  | { product: 'year'; values: YearValues }
  | { product: 'couple'; values: CoupleValues }
  | { product: 'card'; values: CardValues }

const turn = <T>(list: readonly T[], n: number): T =>
  list[((n % list.length) + list.length) % list.length]
const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)

/**
 * Everything the made-up person could say about these facts, the one for this day first. `quiet`: a solemn day, so
 * only the plain fact in big letters and a calm face.
 */
export function sayingsOf(v: ProductValues, n: number, quiet: boolean): Saying[] {
  const all = ((): { list: readonly Saying[]; fill: (t: string) => string; plain: string } => {
    switch (v.product) {
      case 'calendar': {
        const D = weekdayOf(v.values.best)
        return {
          list: DAY_SAYINGS[v.values.kind],
          fill: (t) => t.replace('{D}', D),
          plain: `${D} the ${ordinal(partsOf(v.values.best)[2])}`,
        }
      }
      case 'year': {
        const M = monthName(mainMonth(v.values.from, v.values.to))
        return {
          list: MONTH_SAYINGS[v.values.area].filter(
            (s) => M !== 'May' || !s.text.startsWith('{M} I ')
          ),
          fill: (t) => t.replace('{M}', M),
          plain: `${M}: ${AREA_WORD[v.values.area]}`,
        }
      }
      case 'couple':
        return {
          list: SCORE_SAYINGS.find((row) => v.values.score >= row.from)?.say ?? [],
          fill: (t) => t.replace('{N}', String(v.values.score)),
          plain: `${v.values.score} out of 100`,
        }
      case 'card':
        return {
          list: CARD_SAYINGS.filter(
            (c) => c.id === v.values.id && c.reversed === v.values.reversed
          ).map((c) => c.saying),
          fill: (t) => t,
          plain: v.values.name,
        }
    }
  })()
  if (quiet || all.list.length === 0) return [{ text: all.plain, face: 'calm' }]
  return all.list
    .map((_, i) => turn(all.list, n + i))
    .map((s) => ({ ...s, text: all.fill(s.text) }))
}

const FILLED = new RegExp(`\\b(?:${[...MONTHS, ...WEEKDAYS].join('|')})\\b|\\d+`, 'g')
/** The joke in the big letters without its month, day or number: two cards with the same one look like one card twice. */
export const jokeOf = (title: string): string =>
  title.replace(FILLED, '').replace(/^\W+/, '').trim()

export const secondFace = (first: ToonFace): ToonFace => REPLY_FACE[first] ?? 'deadpan'

/** The three sentences under the drawing, each short enough for one row: a fourth row takes the room of the drawing. */
export function linesOf(v: ProductValues, n: number): string[] {
  switch (v.product) {
    case 'calendar': {
      const { best, title, good, easy } = v.values
      return [
        `${title}: ${weekdayOf(best)}, ${dayName(best)}.`,
        `${count(good, 'good day', 'good days')}. ${count(easy, 'day', 'days')} to take it easy.`,
        turn(MONTH_ENDS, n),
      ]
    }
    case 'year': {
      const { from, to, area } = v.values
      return [
        `First key weeks of 2027: ${dayName(from)} to ${dayName(to)}.`,
        `Korean saju and birth chart say: ${AREA_TOPIC[area]}.`,
        turn(YEAR_ENDS, n),
      ]
    }
    case 'couple': {
      const { score, grade, best, low } = v.values
      return [
        `Match score: ${score} of 100. ${grade}.`,
        `Strongest: ${lower(best.label)}, ${best.score}. Weakest: ${lower(low.label)}, ${low.score}.`,
        turn(COUPLE_ENDS, n),
      ]
    }
    case 'card': {
      const { name, reversed, keywords } = v.values
      return [
        `Card of the day: ${name}${reversed ? ', upside down' : ''}.`,
        `Keywords: ${keywords.map(lower).join(', ')}.`,
        turn(CARD_ENDS, n),
      ]
    }
  }
}

/* ------------------------------------------------------------------ captions */

interface Caption {
  /** What the post is, for somebody who sees us for the first time. */
  subjects: readonly string[]
  /** What is made up and what is not. */
  honest: string
  /** {page}: the address without https. */
  ours: readonly string[]
  always: readonly string[]
  turns: readonly string[]
}

const CAPTIONS: Record<Product, Caption> = {
  calendar: {
    subjects: [
      'An example from our calendar: one month of a made-up person.',
      'What a calendar by birthday looks like. An example.',
      'Example: one birthday, one month, day by day.',
    ],
    honest: 'The person is made up. The days are calculated, with Korean saju and the birth chart.',
    ours: [
      'Your own month, free: {page}',
      'Put in your birthday and it is your month: {page}',
      'The same page for your birthday: {page}',
    ],
    always: ['koreanastrology', 'astrologycalendar'],
    turns: ['saju', 'birthchart', 'fourpillars', 'monthlycalendar', 'koreanculture'],
  },
  year: {
    subjects: [
      'An example from our 2027 page: the year of a made-up person.',
      'What a 2027 by birthday looks like. An example.',
      'Example: one birthday and the year 2027.',
    ],
    honest:
      'The person is made up. The dates are calculated, with Korean saju and the birth chart.',
    ours: [
      'Your own 2027, free to look at: {page}',
      'Put in your birthday and it is your 2027: {page}',
      'The same page for your birthday: {page}',
    ],
    always: ['koreanastrology', 'yearofthegoat'],
    turns: ['saju', 'birthchart', 'astrology2027', 'fourpillars', 'chinesenewyear2027'],
  },
  couple: {
    subjects: [
      'An example from our couple page: two made-up people.',
      'What two birthdays say together. An example.',
      'Example: two birthdays, one number.',
    ],
    honest:
      'The two are made up. The number is calculated, with Korean saju and both birth charts.',
    ours: [
      'You and that one person, free: {page}',
      'Two birthdays, one number, free: {page}',
      'The same page for your two birthdays: {page}',
    ],
    always: ['astrologycompatibility', 'koreanastrology'],
    turns: ['synastry', 'birthchart', 'saju', 'astrologycouples', 'zodiaccompatibility'],
  },
  card: {
    subjects: [
      'An example from our tarot page.',
      'What a card of the day looks like. An example.',
      'Example: one visitor, one card, one day.',
    ],
    honest: 'The visitor is made up. The card is a real draw of our page.',
    ours: [
      'One card a day, free: {page}',
      'Your own card of today, free: {page}',
      'The same page for your card: {page}',
    ],
    always: ['tarot', 'cardoftheday'],
    turns: ['tarotcards', 'dailytarot', 'tarotreading', 'tarotcommunity', 'majorarcana'],
  },
}

/** Who the tarot card is for. The other cards name a birthday and a town instead. */
export const CARD_PEOPLE = 'The card of a made-up visitor.'

const SITE_NAME = 'destinypal.com'

/** The text beside the picture. `people`: who it is, in one sentence. Threads carries no address. */
export function captionsOf(
  product: Product,
  card: Pick<ProductCard, 'lines'>,
  people: string,
  n: number
): { threads: string; instagram: string; tags: string[] } {
  const c = CAPTIONS[product]
  const subject = turn(c.subjects, n)
  const facts = card.lines.slice(0, 2).join(' ')
  return {
    threads: `${subject}\n${people}\n\n${facts}\n${card.lines[2]}`,
    instagram: `${subject}\n${people} ${facts}\n\n${c.honest}\n${turn(c.ours, n).replace('{page}', SITE_NAME + PRODUCT_PATHS[product])}`,
    tags: [...new Set([...c.always, turn(c.turns, n), turn(c.turns, n + 2)])],
  }
}
