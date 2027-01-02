// The sales report: counts per product, the leak and the chance of a week without a sale. No AI, reads only.
// One question to the database after the other. What cannot be read is 'unread' and the rest still comes, never 0.
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { readFailedAnswers, readMissingAnswers } from './answers'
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
  readSeenSide,
  readSignedIn,
  pieceOf,
  readUses,
  wholeTime,
  type Births,
  type EventStep,
  type Known,
  type Later,
  type PerWindow,
  type SalesDb,
  type Use,
  type Windows,
} from './count'
import {
  UNREAD_WAYS,
  browserTotals,
  labelDays,
  labelTotals,
  readArrivals,
  readLabelSide,
  readOpenedOutside,
  readPayPresses,
  readProfileLink,
  readSaleTraces,
  readWays,
} from './labels'
import { findLeak, noSaleChance } from './leak'
import { readPaySetup, readPayWindows } from './payWindows'
import { CARD_PRESSED, CARD_SHOWN, productOfSale, type Checkout } from './products'
import { inTime } from './soon'
import {
  COUNTED_IDS,
  SALE_PROTECTS_DAYS,
  SALES_PRODUCTS,
  SALES_WINDOWS,
  type CardCount,
  type Count,
  type CountedId,
  type MonthCounts,
  type RecentSale,
  type SalesProduct,
  type SalesReport,
  type SalesStep,
  type SalesWindow,
  type Side,
  type SiteStep,
  type Span,
  type WindowKey,
} from './types'
import { UNREAD_PARTS } from './unread'
import type { Due, ToCount } from './verdict'
import { readPaidWithoutCredits } from './watch'
import { daysSince, isInside, monthSpan, salesWindows, wholeDaysSince } from './windows'

const CENTS = new Map(
  Object.values(CREDIT_PACKS).map((p) => [p.credits, Math.round(p.pricing.usd * 100)])
)

/** One question, and all of them together. A database that hangs is one that cannot be read. */
const QUESTION_MS = 10_000
const REPORT_MS = 40_000

/** undefined: not known. The error itself can carry values of the query, so only its code is written down. */
async function attempt<T>(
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

type Ask = <T>(part: string, read: () => Promise<T>) => Promise<T | undefined>

/** One question after the other, all of them within the same time. */
function asking(): Ask {
  const end = Date.now() + REPORT_MS
  return (part, read) => attempt(part, read, Math.min(QUESTION_MS, end - Date.now()))
}

/** Who stands behind the visitor marks. `onPages` is missing when the pages cannot be read. */
async function readKnown(ask: Ask, db: SalesDb, span: Span, admins: readonly string[]) {
  const onPages = await ask('pages, members', () => readSignedIn(db, 'PageView', span, admins))
  const onEvents = await ask('events, members', () => readSignedIn(db, 'FunnelEvent', span, admins))
  return {
    onPages,
    onEvents,
    both: onPages && onEvents ? joinKnown(onPages, onEvents) : (onPages ?? onEvents),
  }
}

/** The counts per product, per way in and for the whole site. Everything may be missing on its own. */
async function readAll(ask: Ask, db: SalesDb, w: Windows, admins: readonly string[]) {
  const { onPages, onEvents, both } = await readKnown(ask, db, wholeTime(w), admins)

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

  // Without the members of the pages, somebody who signed in would be two people.
  const spans = [w.last28]
  const ways =
    onPages && both && births && (await ask('ways in', () => readWays(db, spans, both, sales)))
  const arrivals =
    onPages && both && !ways
      ? await ask('ways in, pages', () => readArrivals(db, spans, both))
      : undefined
  return {
    onPages,
    both,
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
    ways,
    arrivals,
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

/** The sales that still protect a place (allowed.ts). What could not be read stays null and protects more. */
async function recentSales(
  ask: Ask,
  db: SalesDb,
  { sales, placed, onPages, both }: Read,
  now: Date
): Promise<SalesReport['recentSales']> {
  if (!sales) return 'unread'
  const recent = sales
    .filter((sale) => daysSince(sale.at, now) < SALE_PROTECTS_DAYS)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
  const traces =
    recent.length > 0 && onPages && both
      ? await ask('sales, ways in', () => readSaleTraces(db, recent, both))
      : undefined
  return recent.map(
    (sale, i): RecentSale => ({
      at: sale.at.toISOString(),
      product: placed ? productOfSale(sale, placed) : null,
      label: traces?.[i].label ?? null,
      pressed: traces?.[i].pressed ?? [],
    })
  )
}

/** Ways in over one window. */
function waysOf({ ways, arrivals, births, sales }: Read, span: Span) {
  const rows = ways ?? arrivals
  if (!rows) return UNREAD_WAYS
  const known = { births: ways ? births : undefined, sales: sales !== undefined }
  return {
    labels: labelTotals(rows, span, known),
    labelDays: labelDays(rows, span, known),
    inApp: browserTotals(rows, span, known),
  }
}

/** The single numbers about the browser of an app, the profile link, paying and answers. */
async function readParts(
  ask: Ask,
  db: SalesDb,
  { last28 }: Windows,
  admins: readonly string[],
  { onPages, both, births }: Read,
  now: Date
) {
  const spans = [last28]
  const pressed = both && (await ask('pay buttons', () => readPayPresses(db, spans, both)))
  return {
    openedOutside:
      (both && (await ask('opened outside', () => readOpenedOutside(db, last28, both)))) ??
      ('unread' as const),
    profileLink:
      (onPages && both && (await ask('profile link', () => readProfileLink(db, last28, both)))) ??
      UNREAD_PARTS.profileLink,
    pressed:
      births && pressed !== undefined
        ? sinceBirth(births.table, last28.from, sinceBirth(births.year, last28.from, pressed))
        : ('unread' as const),
    paidWithoutCredits:
      (await ask('paid without credits', () =>
        readPaidWithoutCredits(new Date(last28.from), now)
      )) ?? ('unread' as const),
    answers: {
      failed:
        (await ask('failed answers', () => readFailedAnswers(db, last28, admins))) ??
        ('unread' as const),
      missing:
        (await ask('missing answers', () => readMissingAnswers(last28, admins, now))) ??
        ('unread' as const),
    },
  }
}

export async function loadSalesReport(
  now: Date = new Date(),
  db: SalesDb = prisma
): Promise<SalesReport> {
  const ask = asking()
  const windows = salesWindows(now)
  // The payment provider is asked beside the database, so nobody waits for both.
  const setup = ask('payment setup', () => readPaySetup(now))
  // Without this list the numbers would hold our own visits. It also fails when the database is away, and then
  // nobody waits for the other questions.
  const admins = await ask('admins', () => readAdmins(db))
  const payWindows = admins && ask('payment provider', () => readPayWindows(windows.last28, admins))
  const read: Read = admins ? await readAll(ask, db, windows, admins) : {}
  const sold = await recentSales(ask, db, read, now)
  const parts = admins && (await readParts(ask, db, windows, admins, read, now))

  const products = Object.fromEntries(
    SALES_PRODUCTS.map((p) => [p, eachWindow((key) => productNumbers(p, key, windows, read))])
  ) as SalesReport['products']
  const site = eachWindow((key) => siteNumbers(key, windows, read))
  const visitors = site.last7.visitors
  const { pay } = UNREAD_PARTS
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
    ...waysOf(read, windows.last28),
    openedOutside: parts?.openedOutside ?? 'unread',
    profileLink: parts?.profileLink ?? UNREAD_PARTS.profileLink,
    pay: {
      setup: (await setup) ?? pay.setup,
      windows: (await payWindows) ?? pay.windows,
      pressed: parts?.pressed ?? 'unread',
      paidWithoutCredits: parts?.paidWithoutCredits ?? 'unread',
    },
    answers: parts?.answers ?? UNREAD_PARTS.answers,
    recentSales: sold,
    daysWithoutSale: daysWithoutSale(read, now),
    noSaleChance: typeof visitors === 'number' ? noSaleChance(visitors) : 'unread',
  }
}

// ── The two sides of a verdict ────────────────────────────────────────────────

const countSide = ({ of, spans }: ToCount, db: SalesDb, births: Births, known: Known) =>
  of.kind === 'labels'
    ? readLabelSide(db, of.labels, spans, known)
    : of.kind === 'year'
      ? readSeenSide(
          db,
          { seen: 'year.preview_view', pressed: 'year.unlock_click' },
          births.year,
          spans,
          known
        )
      : readSeenSide(
          db,
          { seen: CARD_SHOWN, pressed: CARD_PRESSED, source: of.id },
          births.cards,
          spans,
          known
        )

const UNREAD_SIDE: Side = { seen: 'unread', pressed: 'unread' }

/** Both sides of each change that is due, in the same order. A side that cannot be read is 'unread'. */
export async function loadSides(
  dues: readonly Due[],
  db: SalesDb = prisma
): Promise<{ before: Side; after: Side }[]> {
  if (dues.length === 0) return []
  const ask = asking()
  const unread = dues.map(() => ({ before: UNREAD_SIDE, after: UNREAD_SIDE }))
  const admins = await ask('admins', () => readAdmins(db))
  const births = admins && (await ask('events, first rows', () => readBirths(db)))
  if (!admins || !births) return unread
  const spans = dues.flatMap((due) => [...due.before.spans, ...due.after.spans])
  const whole: Span = {
    from: spans.map((span) => span.from).sort()[0],
    to: spans.map((span) => span.to).sort()[spans.length - 1],
  }
  const { onPages, onEvents, both } = await readKnown(ask, db, whole, admins)
  // With one half of the members, some people would be counted twice.
  if (!onPages || !onEvents || !both) return unread
  const sides: { before: Side; after: Side }[] = []
  for (const due of dues) {
    const side = async (of: ToCount) =>
      (await ask('verdict', () => countSide(of, db, births, both))) ?? UNREAD_SIDE
    sides.push({ before: await side(due.before), after: await side(due.after) })
  }
  return sides
}

// ── A whole month ─────────────────────────────────────────────────────────────

/** The counts of the month 'YYYY-MM', after it is over. What is not known stays so. */
export async function loadMonthCounts(month: string, db: SalesDb = prisma): Promise<MonthCounts> {
  const ask = asking()
  const span = monthSpan(month)
  const over: SalesWindow = { from: span.to, to: span.to, deadButtons: false }
  const windows: Windows = {
    last28: { ...span, deadButtons: false },
    prev7: over,
    last7: over,
    yesterday: over,
    today: over,
  }
  const admins = await ask('admins', () => readAdmins(db))
  const read: Read = admins ? await readAll(ask, db, windows, admins) : {}
  return {
    products: Object.fromEntries(
      SALES_PRODUCTS.map((p) => [p, productNumbers(p, 'last28', windows, read)])
    ) as MonthCounts['products'],
    site: siteNumbers('last28', windows, read),
    labels: waysOf(read, span).labels,
  }
}
