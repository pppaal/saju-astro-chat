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
  pieceOf,
  readUses,
  type EventStep,
  type Later,
  type PerWindow,
  type SalesDb,
  type Use,
  type Windows,
} from './count'
import { findLeak, noSaleChance } from './leak'
import { productOfSale, type Checkout } from './products'
import { inTime } from './soon'
import {
  COUNTED_IDS,
  SALE_PROTECTS_DAYS,
  SALES_PRODUCTS,
  SALES_WINDOWS,
  type CardCount,
  type Count,
  type CountedId,
  type RecentSale,
  type SalesProduct,
  type SalesReport,
  type SalesStep,
  type SiteStep,
  type WindowKey,
} from './types'
import { UNREAD_PARTS } from './unread'
import { daysSince, isInside, salesWindows, wholeDaysSince } from './windows'

const CENTS = new Map(
  Object.values(CREDIT_PACKS).map((p) => [p.credits, Math.round(p.pricing.usd * 100)])
)

/** One question, and all of them together. A database that hangs is one that cannot be read. */
const QUESTION_MS = 10_000
const REPORT_MS = 40_000

/** undefined: not known. The error itself can carry values of the query, so only its code is written down. */
export async function attempt<T>(
  part: string,
  read: () => Promise<T>,
  ms = QUESTION_MS
): Promise<T | undefined> {
  try {
    return await inTime(ms > 0 ? read() : new Promise<never>(() => {}), Math.max(0, ms))
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code
    logger.warn('[sales] not read', { part, code: typeof code === 'string' ? code : undefined })
    return undefined
  }
}

/** People at a later step who may never have met a counted button. */
function laterSteps(w: Windows, uses: readonly Use[], placed: readonly Checkout[]): Later[] {
  const windows = placed.flatMap(({ who, product, at }) => {
    const piece = pieceOf(w, at)
    return product && piece ? [{ who, product, piece }] : []
  })
  return [
    ...uses.map(({ userId, product, piece }) => ({ who: userId, product, piece })),
    ...windows,
  ]
}

/** What one report is made of. Everything may be missing on its own. */
async function readAll(db: SalesDb, w: Windows) {
  const end = Date.now() + REPORT_MS
  const ask = <T>(part: string, read: () => Promise<T>) =>
    attempt(part, read, Math.min(QUESTION_MS, end - Date.now()))

  const admins = await ask('admins', () => readAdmins(db))
  // Without this list the numbers would hold our own visits. It also fails when the database is away, and then
  // nobody waits for the other questions.
  if (!admins) return {}

  const onPages = await ask('pages, members', () => readSignedIn(db, 'PageView', w, admins))
  const onEvents = await ask('events, members', () => readSignedIn(db, 'FunnelEvent', w, admins))
  const both = onPages && onEvents ? joinKnown(onPages, onEvents) : (onPages ?? onEvents)

  const came = onPages && both && (await ask('pages', () => countCame(db, w, both)))
  const uses = await ask('uses', () => readUses(db, w, admins))
  const births = onEvents && (await ask('events, first rows', () => readBirths(db)))
  const ready = births && both
  const checkouts = ready && (await ask('payment windows', () => readCheckouts(db, w, both)))
  const placed = checkouts && onPages && (await ask('products', () => fillProducts(db, checkouts)))
  const later = uses && placed && laterSteps(w, uses, placed)
  const events = ready && (await ask('events', () => countEvents(db, w, both, later ?? [])))
  const cards = ready && (await ask('cards', () => countCards(db, w, both)))

  const sales = await ask('sales', () => readPackSales(db, w, admins))
  const olderSale =
    sales?.length === 0 ? await ask('last sale', () => readOlderSale(db, w, admins)) : null
  const members = await ask('members', () => countMembers(db, w, admins))
  return {
    onPages,
    came,
    uses,
    births,
    events,
    /** 'pressed' holds everybody it should. */
    pressedIsWhole: later !== undefined,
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
    pressed: read.pressedIsWhole ? since(ownBirth, ofEvents('pressed')) : 'unread',
    signin: since(births?.table, ofEvents('signin')),
    // Who signed in is seen on the pages that follow.
    stopped: read.onPages ? since(births?.table, ofEvents('stopped')) : 'unread',
    unclear: read.onPages ? since(births?.table, ofEvents('unclear')) : 'unread',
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
    cents: sales?.reduce((sum, s) => sum + (CENTS.get(s.credits) ?? 0), 0) ?? 'unread',
  }
}

/** A card has numbers from its first day on: seen and pressed are equally young, so they can be compared. */
function cardNumbers(id: CountedId, { births, cards }: Read): CardCount {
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

/** The sales that still protect a place (allowed.ts). The way in and the pressed cards are not read yet. */
function recentSales({ sales, placed }: Read, now: Date): SalesReport['recentSales'] {
  if (!sales) return 'unread'
  return sales
    .filter((sale) => daysSince(sale.at, now) < SALE_PROTECTS_DAYS)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map(
      (sale): RecentSale => ({
        at: sale.at.toISOString(),
        product: placed ? productOfSale(sale, placed) : null,
        label: null,
        pressed: [],
      })
    )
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
    unpricedSales: eachWindow(
      (key) =>
        read.sales?.filter((s) => isInside(windows[key], s.at) && !CENTS.has(s.credits)).length ??
        'unread'
    ),
    leaks: Object.fromEntries(
      SALES_PRODUCTS.map((p) => [p, findLeak(p, products[p].last28)])
    ) as SalesReport['leaks'],
    cards: Object.fromEntries(
      COUNTED_IDS.map((id) => [id, cardNumbers(id, read)])
    ) as SalesReport['cards'],
    // Not counted yet: everything about ways in, paying and answers.
    ...UNREAD_PARTS,
    recentSales: recentSales(read, now),
    daysWithoutSale: daysWithoutSale(read, now),
    noSaleChance: typeof visitors === 'number' ? noSaleChance(visitors) : 'unread',
  }
}
