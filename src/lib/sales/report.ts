// The sales report: counts per product, the leak and the chance of a week without a sale. No AI, reads only.
// One question to the database after the other. What cannot be read is 'unread' and the rest still comes, never 0.
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import {
  countCame,
  countCards,
  countEvents,
  countMembers,
  countUses,
  fillProducts,
  joinKnown,
  readAdmins,
  readBirths,
  readCheckouts,
  readOlderSale,
  readPackSales,
  readSignedIn,
  readUses,
  type EventStep,
  type PerWindow,
  type SalesDb,
  type Windows,
} from './count'
import { findLeak, noSaleChance } from './leak'
import { productOfSale } from './products'
import {
  CARD_PLACES,
  CARDS_AT,
  SALES_PRODUCTS,
  SALES_WINDOWS,
  type CardCount,
  type CardId,
  type Count,
  type SalesProduct,
  type SalesReport,
  type SalesStep,
  type SiteStep,
  type WindowKey,
} from './types'
import { isInside, salesWindows, wholeDaysSince } from './windows'

const CENTS = new Map(
  Object.values(CREDIT_PACKS).map((p) => [p.credits, Math.round(p.pricing.usd * 100)])
)

/** undefined: not known. The error itself can carry values of the query, so only its code is written down. */
export async function attempt<T>(part: string, read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read()
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code
    logger.warn('[sales] not read', { part, code: typeof code === 'string' ? code : undefined })
    return undefined
  }
}

/** What one report is made of. Everything may be missing on its own. */
async function readAll(db: SalesDb, w: Windows) {
  const admins = await attempt('admins', () => readAdmins(db))
  // Without this list the numbers would hold our own visits. It also fails when the database is away, and then
  // nobody waits for the other questions.
  if (!admins) return {}

  const onPages = await attempt('pages, members', () => readSignedIn(db, 'PageView', w, admins))
  const onEvents = await attempt('events, members', () =>
    readSignedIn(db, 'FunnelEvent', w, admins)
  )
  const both = onPages && onEvents ? joinKnown(onPages, onEvents) : (onPages ?? onEvents)

  const came = onPages && both && (await attempt('pages', () => countCame(db, w, both)))
  const uses = await attempt('uses', () => readUses(db, w, admins))
  const births = onEvents && (await attempt('events, first rows', () => readBirths(db)))
  const ready = births && both
  const events = ready && (await attempt('events', () => countEvents(db, w, both, uses ?? [])))
  const cards = ready && (await attempt('cards', () => countCards(db, w, both)))
  const checkouts = ready && (await attempt('payment windows', () => readCheckouts(db, w, both)))
  const placed =
    checkouts && onPages && (await attempt('products', () => fillProducts(db, checkouts)))

  const sales = await attempt('sales', () => readPackSales(db, w, admins))
  const olderSale =
    sales?.length === 0 ? await attempt('last sale', () => readOlderSale(db, w, admins)) : null
  const members = await attempt('members', () => countMembers(db, w, admins))
  return {
    onPages,
    came,
    uses,
    births,
    events,
    cards,
    checkouts,
    placed,
    sales,
    olderSale,
    members,
  }
}
type Read = Partial<Awaited<ReturnType<typeof readAll>>>

const eachWindow = <T>(make: (key: WindowKey) => T) =>
  Object.fromEntries(SALES_WINDOWS.map((key) => [key, make(key)])) as Record<WindowKey, T>

/** An event that is younger than the window gives too few people. */
function sinceBirth(born: Date | undefined, windowFrom: string, count: Count): Count {
  return count !== 'unread' && !(born && born <= new Date(windowFrom)) ? 'new' : count
}

function productNumbers(
  product: SalesProduct,
  key: WindowKey,
  w: Windows,
  read: Read
): Record<SalesStep, Count> {
  const { came, uses, births, events, placed, sales } = read
  const ofEvents = (step: EventStep): Count => events?.[product][step][key] ?? 'unread'
  const since = (born: Date | undefined, count: Count) =>
    births ? sinceBirth(born, w[key].from, count) : 'unread'
  /** The buttons of the calendar and of the 2027 page are as old as the event of their free result. */
  const ownBirth =
    product === 'calendar' ? births?.calendar : product === 'year' ? births?.year : births?.table
  const people = (list: { who: string }[]) => new Set(list.map((c) => c.who)).size
  const used = (paidOnly: boolean): Count =>
    product === 'calendar' ? 'none' : uses ? countUses(uses, product, paidOnly)[key] : 'unread'

  return {
    came: came?.came[product][key] ?? 'unread',
    got:
      product === 'counselor'
        ? 'none'
        : since(product === 'tarot' ? births?.cards : ownBirth, ofEvents('got')),
    pressed: uses ? since(ownBirth, ofEvents('pressed')) : 'unread',
    signin: since(births?.table, ofEvents('signin')),
    // Who signed in is seen on the pages that follow.
    stopped: read.onPages ? since(births?.table, ofEvents('stopped')) : 'unread',
    inapp: since(births?.table, ofEvents('inapp')),
    no_credits: since(births?.table, ofEvents('no_credits')),
    checkout: since(
      births?.table,
      placed
        ? people(placed.filter((c) => c.product === product && isInside(w[key], c.at)))
        : 'unread'
    ),
    used: used(false),
    used_paid: used(true),
    sold:
      sales && placed
        ? sales.filter((s) => isInside(w[key], s.at) && productOfSale(s, placed) === product).length
        : 'unread',
  }
}

function siteNumbers(key: WindowKey, w: Windows, read: Read): Record<SiteStep, Count> {
  const { came, births, checkouts, members } = read
  const sales = read.sales?.filter((s) => isInside(w[key], s.at))
  const cents = sales?.map((s) => CENTS.get(s.credits))
  return {
    visitors: came?.visitors[key] ?? 'unread',
    members: members?.[key] ?? 'unread',
    checkout:
      births && checkouts
        ? sinceBirth(
            births.table,
            w[key].from,
            new Set(checkouts.filter((c) => isInside(w[key], c.at)).map((c) => c.who)).size
          )
        : 'unread',
    buyers: sales ? new Set(sales.map((s) => s.userId)).size : 'unread',
    sales: sales?.length ?? 'unread',
    cents:
      cents?.reduce<Count>(
        (sum, c) => (typeof sum === 'number' && c !== undefined ? sum + c : 'unread'),
        0
      ) ?? 'unread',
  }
}

/** A card has numbers from its first day on: seen and pressed are equally young, so they can be compared. */
function cardNumbers(id: CardId, { births, cards }: Read): CardCount {
  if (!births || !cards) return { shown: 'unread', pressed: 'unread' }
  if (!births.cards) return { shown: 'new', pressed: 'new' }
  return cards.get(id) ?? { shown: 0, pressed: 0 }
}

function daysWithoutSale({ sales, olderSale }: Read, now: Date): SalesReport['daysWithoutSale'] {
  if (!sales || olderSale === undefined) return 'unread'
  const last =
    sales.length > 0 ? new Date(Math.max(...sales.map((s) => s.at.getTime()))) : olderSale
  return last ? wholeDaysSince(last, now) : 'never'
}

export async function loadSalesReport(
  now: Date = new Date(),
  db: SalesDb = prisma
): Promise<SalesReport> {
  const windows = salesWindows(now)
  const read: Read = await readAll(db, windows)
  const products = Object.fromEntries(
    SALES_PRODUCTS.map((p) => [p, eachWindow((key) => productNumbers(p, key, windows, read))])
  ) as SalesReport['products']
  const site = eachWindow((key) => siteNumbers(key, windows, read))
  const visitors = site.last7.visitors
  return {
    at: now.toISOString(),
    windows,
    products,
    site,
    unknownSales: eachWindow((key) => {
      const { sales, placed } = read
      if (!sales || !placed) return 'unread'
      return sales.filter((s) => isInside(windows[key], s.at) && !productOfSale(s, placed)).length
    }),
    leaks: Object.fromEntries(
      SALES_PRODUCTS.map((p) => [p, findLeak(products[p].last28)])
    ) as SalesReport['leaks'],
    cards: Object.fromEntries(
      CARD_PLACES.flatMap((place) => CARDS_AT[place].map((id) => [id, cardNumbers(id, read)]))
    ) as SalesReport['cards'],
    daysWithoutSale: daysWithoutSale(read, now),
    noSaleChance: typeof visitors === 'number' ? noSaleChance(visitors) : 'unread',
  }
}
