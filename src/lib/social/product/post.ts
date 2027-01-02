// src/lib/social/product/post.ts
//
// The one example card of a day as a draft: a result of our own calculation for a made-up person, drawn by code.
// The day decides everything (who, which title, which closing line), so both networks get the same card and a second
// run makes the same one again. Only the cards of the last weeks can change it: nothing is shown twice in 28 days.
//
// Loads the chart engine through facts.ts: make.ts imports this file when it is needed.

import { randomUUID } from 'crypto'
import { logger } from '@/lib/logger'
import { YEAR_POSTS_UNTIL, type PostExample } from '@/lib/sales/types'
import { shiftDate } from '../toon/pipeline/config'
import { toonPictureUrls } from '../toon/pipeline/urls'
import { dice } from '../toon/stage/geometry'
import type { ToonFace } from '../toon/types'
import { capital } from '../toon/writer/bible'
import { solemnDay } from '../toon/writer/brief'
import { dayNumber } from '../toon/writer/shelf'
import type { DraftExtra, SocialCategory, SocialPostDraft } from '../types'
import { productWordProblems } from './check'
import {
  cardFacts,
  coupleFacts,
  madeUpPerson,
  monthFacts,
  yearFacts,
  type MadeUpPerson,
} from './facts'
import { productPage } from './picture'
import type { ProductActor, ProductArt, ProductCard } from './types'
import {
  AREA_WORD,
  birthName,
  CARD_PEOPLE,
  CARD_SAYINGS,
  captionsOf,
  clockName,
  linesOf,
  jokeOf,
  sayingsOf,
  secondFace,
  monthName,
  type ProductValues,
} from './words'

type Product = ProductCard['product']

/** A card comes back after this many days at the earliest. */
export const NO_REPEAT_DAYS = 28
/** Made-up people tried for one day. One costs less than a second. */
const MAX_TRIES = 12
/** From this day on the next month is more use: most best days of this one are over. */
const NEXT_MONTH_FROM = 18
/** Key weeks shorter than this say little. */
const KEY_DAYS = 14

const PRODUCT_OF: Record<Exclude<PostExample, 'ex_none'>, Product> = {
  ex_year: 'year',
  ex_calendar: 'calendar',
  ex_couple: 'couple',
  ex_card: 'card',
}
const CATEGORY: Record<Product, SocialCategory> = {
  year: 'saju',
  calendar: 'calendar',
  couple: 'compatibility',
  card: 'tarot',
}

export const productSwitchedOff = (): boolean =>
  ['off', 'false', '0'].includes((process.env.SOCIAL_PRODUCT_POST || '').trim().toLowerCase())

/* ------------------------------------------------------------------ one candidate */

interface Made {
  values: ProductValues
  /** The name on the picture, and the sentence in the caption. */
  who: string
  people: string
  art: ProductArt
  actors: (face: ToonFace) => ProductActor[]
  /** A day that is named in big letters: its mood counts, too. */
  named?: string
}

const personIn = (p: MadeUpPerson): string =>
  `a made-up ${p.gender === 'female' ? 'woman' : 'man'}, born ${birthName(p.birthDate)}, at ${clockName(p.birthTime)} in ${p.city.name}`

const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from)

async function makeCalendar(date: string, seed: string, at: Date): Promise<Made | null> {
  const p = madeUpPerson(seed)
  const day = Number(date.slice(8))
  const next = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 1))
    .toISOString()
    .slice(0, 7)
  const ym = day >= NEXT_MONTH_FROM ? next : date.slice(0, 7)
  const facts = await monthFacts(p, ym, at)
  // a best day that is over is no use to anybody
  if (!facts || (ym === date.slice(0, 7) && facts.best.day <= day)) return null
  const best = `${ym}-${String(facts.best.day).padStart(2, '0')}`
  return {
    values: {
      product: 'calendar',
      values: {
        best,
        kind: facts.best.kind,
        title: facts.best.title,
        good: facts.good,
        easy: facts.easy,
      },
    },
    who: `Born ${birthName(p.birthDate)}, in ${p.city.name}`,
    people: `${capital(personIn(p))}.`,
    art: { kind: 'month', name: facts.name, firstDow: facts.firstDow, marks: facts.marks },
    actors: (face) => [{ who: p.animal, face }],
    named: best,
  }
}

/** A day as a place in the twelve months from February on. */
const monthsFromFebruary = (date: string, end: boolean): number => {
  const [y, m, d] = date.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return (y - 2027) * 12 + (m - 2) + (end ? d : d - 1) / days
}

async function makeYear(date: string, seed: string, at: Date): Promise<Made | null> {
  const p = madeUpPerson(seed)
  const facts = await yearFacts(p, at)
  if (!facts) return null
  const { from, to, area } = facts.first
  // weeks that have begun are fine, weeks that are almost over are not
  if (daysBetween(from > date ? from : date, to) + 1 < KEY_DAYS) return null
  return {
    values: { product: 'year', values: { from, to, area } },
    who: `Born ${birthName(p.birthDate)}, in ${p.city.name}`,
    people: `${capital(personIn(p))}.`,
    art: {
      kind: 'year',
      first: 1,
      word: AREA_WORD[area],
      weeks: facts.weeks
        .map((w) => ({
          from: Math.max(0, monthsFromFebruary(w.from, false)),
          to: Math.min(12, monthsFromFebruary(w.to, true)),
          lit: w.free,
        }))
        .filter((w) => w.to > w.from),
    },
    actors: (face) => [{ who: p.animal, face }],
  }
}

async function makeCouple(_date: string, seed: string, at: Date): Promise<Made | null> {
  const a = madeUpPerson(`${seed}:a`)
  const b = madeUpPerson(`${seed}:b`)
  if (a.animal === b.animal) return null
  const facts = await coupleFacts(a, b, at)
  if (!facts) return null
  // "Friction" counts the other way round: a high number is a bad one
  const parts = [...facts.lifts, ...facts.weighs].filter((x) => x.label !== 'Friction')
  const sorted = [...parts].sort((x, y) => y.score - x.score)
  if (sorted.length < 3 || facts.score === 69) return null
  const [best, second] = sorted
  const low = sorted[sorted.length - 1]
  const short = (p: MadeUpPerson): string => `${monthName(p.birthDate)} ${p.birthDate.slice(0, 4)}`
  return {
    values: {
      product: 'couple',
      values: { score: facts.score, grade: facts.grade, best, low },
    },
    who: `Born ${short(a)} and ${short(b)}`,
    people: `${capital(personIn(a))}, and ${personIn(b)}.`,
    art: { kind: 'couple', score: facts.score, bars: [best, second, low] },
    actors: (face) => [
      { who: a.animal, face },
      { who: b.animal, face: secondFace(face) },
    ],
  }
}

/** The cards take turns in a mixed order, so none comes back before all others were seen. */
function makeCard(date: string, seed: string): Made | null {
  const wanted = CARD_SAYINGS[(dayNumber(date) * 17) % CARD_SAYINGS.length]
  // the page draws by visitor and day: look for a made-up visitor who gets this card today
  for (let n = 0; n < 5000; n++) {
    const facts = cardFacts(`g:example-${n}`, date)
    if (facts.id !== wanted.id || facts.reversed !== wanted.reversed) continue
    const p = madeUpPerson(seed)
    return {
      values: { product: 'card', values: facts },
      who: 'A made-up visitor',
      people: CARD_PEOPLE,
      art: { kind: 'card', card: facts.id, reversed: facts.reversed },
      actors: (face) => [{ who: p.animal, face }],
    }
  }
  return null
}

const MAKE: Record<
  Product,
  (date: string, seed: string, at: Date) => Promise<Made | null> | Made | null
> = { calendar: makeCalendar, year: makeYear, couple: makeCouple, card: makeCard }

/* ------------------------------------------------------------------ checks */

/** The same card again: the same big letters, the same people, or the same result. */
const sameCard = (a: ProductCard, b: ProductCard): boolean =>
  a.title === b.title ||
  (a.who === b.who && a.product !== 'card') ||
  (a.lines[0] === b.lines[0] && a.lines[1] === b.lines[1])

/** What a result is about: 'Best day for a date'. The same subject day after day is a dull series. */
const subjectOf = (c: ProductCard): string =>
  `${c.product}|${c.lines[0].split(':')[0]}|${c.art?.kind === 'year' ? c.art.word : ''}`
/** So many cards in a row are about different things, if anybody can be found. */
const MIXED = 3
/** A joke rests for so many days, whatever month or number stands in it, if anybody can be found. */
export const SAME_JOKE_DAYS = 10

/** What is wrong with an example card, in words. Empty: it may go out. Its words, and whether they fit the picture. */
export function productProblems(draft: SocialPostDraft): string[] {
  const card = draft.extra?.card
  return [
    ...productWordProblems(draft),
    ...(card ? productPage(card).problems.map((problem) => `picture: ${problem}`) : []),
  ]
}

/* ------------------------------------------------------------------ the draft */

const altOf = (card: Omit<ProductCard, 'alt'>): string => {
  const names = (card.actors ?? []).map((a) => `the ${capital(a.who)}`)
  const holds =
    card.art?.kind === 'month'
      ? `a calendar page for ${card.art.name}, the best day marked red, good days green, easy days grey`
      : card.art?.kind === 'year'
        ? 'a sheet with twelve months, the first key weeks marked red'
        : card.art?.kind === 'couple'
          ? `a sheet with three bars: ${card.art.bars.map((b) => `${b.label} ${b.score}`).join(', ')}`
          : 'a tarot card'
  return [
    `Ink drawing in the style of our comics. ${capital(names.join(' and '))} ${names.length > 1 ? 'hold' : 'holds'} ${holds}.`,
    `Big letters: "${card.title}"`,
    `Below: ${card.lines.join(' ')}`,
    `A red strip says: Example. ${card.who}.`,
  ].join(' ')
}

const GROUNDS: Record<Product, ReadonlyArray<NonNullable<ProductCard['ground']>>> = {
  calendar: ['yellow', 'pink', 'blue'],
  year: ['blue', 'yellow', 'green'],
  couple: ['pink', 'yellow', 'night'],
  card: ['night', 'pink', 'blue'],
}

function draftOf(input: {
  date: string
  on: DraftExtra['on']
  product: Product
  card: ProductCard
  people: string
  now: Date
}): SocialPostDraft {
  const { date, on, product, card } = input
  const id = randomUUID()
  const at = input.now.toISOString()
  const text = captionsOf(product, card, input.people, dayNumber(date))
  return {
    id,
    date,
    locale: 'en',
    category: CATEGORY[product],
    cardName: card.title,
    cardImage: toonPictureUrls({ date, id, pictures: 1 })[0],
    isReversed: false,
    hook: card.title,
    variants: [
      on === 'instagram'
        ? {
            platform: 'instagram',
            caption: text.instagram,
            hashtags: text.tags.map((t) => `#${t}`),
          }
        : { platform: 'threads', caption: text.threads, hashtags: [] },
    ],
    status: 'pending',
    createdAt: at,
    updatedAt: at,
    extra: { kind: 'product', on, label: `product_${product}`, card },
  }
}

/** The first candidate of a product that says something new and passes every check, on both networks. */
async function findCard(
  product: Product,
  input: { date: string; now: Date; recent: readonly ProductCard[] }
): Promise<{ card: ProductCard; people: string } | null> {
  const { date, recent } = input
  const n = dayNumber(date)
  // the pages are asked at noon of that day, whenever this runs
  const at = new Date(`${date}T12:00:00Z`)
  const problems: string[] = []
  const subjects = new Set(product === 'card' ? [] : recent.slice(-MIXED).map(subjectOf))
  const jokes = new Set(
    product === 'card' ? [] : recent.slice(-SAME_JOKE_DAYS).map((r) => jokeOf(r.title))
  )
  for (let i = 0; i < (product === 'card' ? 1 : MAX_TRIES); i++) {
    const seed = `${product}:${date}:${i}`
    const made = await MAKE[product](date, seed, at)
    if (!made) continue
    const roll = dice(seed)
    const quiet = solemnDay(date) !== null || (made.named ? solemnDay(made.named) !== null : false)
    const grounds = GROUNDS[product]
    for (const saying of sayingsOf(made.values, n, quiet)) {
      const bare = {
        product,
        who: made.who,
        title: saying.text,
        lines: linesOf(made.values, n),
        art: made.art,
        actors: made.actors(saying.face),
        ground: grounds[Math.floor(roll() * grounds.length)],
      }
      const card: ProductCard = { ...bare, alt: altOf(bare) }
      if (recent.some((r) => sameCard(r, card))) continue
      if (i < MAX_TRIES / 2 && subjects.has(subjectOf(card))) continue
      if (i < MAX_TRIES - 2 && jokes.has(jokeOf(card.title))) continue
      const wrong = (['instagram', 'threads'] as const).flatMap((on) =>
        productProblems(draftOf({ date, on, product, card, people: made.people, now: input.now }))
      )
      if (wrong.length === 0) return { card, people: made.people }
      problems.push(...wrong)
    }
  }
  logger.warn('[social] no example card found', { product, date, problems: problems.slice(0, 5) })
  return null
}

export interface ProductPostInput {
  date: string
  /** The value of store.ts postExample(date). */
  example: PostExample
  now: Date
  /** The cards of the last 28 days before this day, oldest first. */
  recent?: readonly ProductCard[]
}

/**
 * The example card of this day for each of these platforms, checked like every post and not stored yet: the same card,
 * calculated once. Empty: 'ex_none', switched off, or nothing that passes the checks.
 */
export async function productPostDrafts(
  input: ProductPostInput & { on: ReadonlyArray<DraftExtra['on']> }
): Promise<SocialPostDraft[]> {
  const { date, on, example, now } = input
  if (on.length === 0 || example === 'ex_none' || productSwitchedOff()) return []
  const asked = PRODUCT_OF[example]
  const product = asked === 'year' && date > YEAR_POSTS_UNTIL ? 'calendar' : asked
  const recent = input.recent ?? []
  // the card of the day needs no luck: no day without an example because nobody was found
  for (const p of product === 'card' ? [product] : [product, 'card' as const]) {
    try {
      const found = await findCard(p, { date, now, recent })
      if (found) return on.map((one) => draftOf({ date, on: one, product: p, ...found, now }))
    } catch (error) {
      logger.error('[social] example card failed', {
        product: p,
        date,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return []
}

/** The same for one platform. null: no card. */
export async function productPostDraft(
  input: ProductPostInput & { on: DraftExtra['on'] }
): Promise<SocialPostDraft | null> {
  return (await productPostDrafts({ ...input, on: [input.on] }))[0] ?? null
}

/** The first day whose cards count as "already shown". */
export const repeatsFrom = (date: string): string => shiftDate(date, -NO_REPEAT_DAYS)
