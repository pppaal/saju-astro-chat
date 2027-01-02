// The database side of the sales numbers. Reads only, and only counts, times, ids and pages: no name, no address, no
// text and no birth data. Each function is one pass over one table and throws when it cannot read; report.ts turns
// that into "not known".
//
// One person is one member, or one visitor mark when nobody signed in under it. The mark changes every UTC day, so
// the same guest on two days is two people.
import { Prisma } from '@prisma/client'
import { findPackRefunds } from '@/lib/admin/packRefunds'
import { realUserWhere } from '@/lib/admin/realUser'
import { getAdminEmails } from '@/lib/auth/admin'
import {
  CARD_PRESSED,
  CARD_SHOWN,
  CHECKOUT_EVENT,
  OWN_EVENTS,
  PAGE_EVENTS,
  PRODUCT_OF_CHARGE,
  PRODUCT_OF_PLACE,
  PRODUCT_PATHS,
  SIGNIN_BY_ITSELF,
  productOfPath,
  type Checkout,
} from './products'
import {
  SALES_PRODUCTS,
  SALES_WINDOWS,
  type SalesProduct,
  type SalesStep,
  type SalesWindow,
  type Side,
  type Span,
  type WindowKey,
} from './types'
import { DAY_MS } from './windows'

export interface SalesDb {
  $queryRaw: <T = unknown>(query: Prisma.Sql) => PromiseLike<T>
  user: { count: (args: { where: Prisma.UserWhereInput }) => PromiseLike<number> }
}

export type Windows = Record<WindowKey, SalesWindow>
export type PerWindow = Record<WindowKey, number>

const from = (w: Span) => new Date(w.from)
const to = (w: Span) => new Date(w.to)
/** The day before: somebody may have signed in or looked at a product there. */
const dayBefore = (span: Span) => new Date(from(span).getTime() - DAY_MS)
/** From the first moment of the oldest window to the last of the newest one. */
export const wholeTime = (w: Windows): Span => ({ from: w.last28.from, to: w.today.to })

export const num = (v: unknown): number => {
  const n = Number(v)
  if (v === null || v === undefined || !Number.isFinite(n)) throw new Error('no number')
  return n
}

// ── Who is who ────────────────────────────────────────────────────────────────

/** Admins. Everything they do is left out. */
export async function readAdmins(db: SalesDb): Promise<string[]> {
  const emails = [...getAdminEmails()]
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT "id" FROM "User"
    WHERE "role" IN ('admin', 'superadmin') OR lower("email") = ANY(${emails}::text[])`)
  return rows.map((r) => r.id)
}

/** Which member stood behind a visitor mark. */
export interface Known {
  members: Map<string, string>
  /** Marks under which an admin was signed in: that device is left out for the day, signed out as well. */
  admins: Set<string>
}

type SignedInTable = 'PageView' | 'FunnelEvent'

export async function readSignedIn(
  db: SalesDb,
  table: SignedInTable,
  span: Span,
  adminIds: readonly string[]
): Promise<Known> {
  // "isLoggedIn" is there for its index.
  const signedIn =
    table === 'PageView'
      ? Prisma.sql`FROM "PageView" WHERE "isLoggedIn" = true AND "userId" IS NOT NULL`
      : Prisma.sql`FROM "FunnelEvent" WHERE "userId" IS NOT NULL AND "visitorId" IS NOT NULL`
  const rows = await db.$queryRaw<{ visitorId: string; userId: string }[]>(Prisma.sql`
    SELECT DISTINCT "visitorId", "userId" ${signedIn}
      AND "createdAt" >= ${dayBefore(span)} AND "createdAt" < ${to(span)}
    ORDER BY 1, 2`)
  const isAdmin = new Set(adminIds)
  const known: Known = { members: new Map(), admins: new Set() }
  for (const { visitorId, userId } of rows) {
    if (isAdmin.has(userId)) known.admins.add(visitorId)
    else if (!known.members.has(visitorId)) known.members.set(visitorId, userId)
  }
  return known
}

export function joinKnown(first: Known, second: Known): Known {
  return {
    members: new Map([...second.members, ...first.members]),
    admins: new Set([...first.admins, ...second.admins]),
  }
}

// ── Pieces of SQL ─────────────────────────────────────────────────────────────

/** The windows cut the time into five pieces, oldest first. A row falls into one piece, a window is some of them. */
const PIECES: Record<WindowKey, number[]> = {
  last28: [1, 2, 3, 4],
  prev7: [2],
  last7: [3, 4],
  yesterday: [4],
  today: [5],
}
const pieceSql = (w: Windows, at: Prisma.Sql) => Prisma.sql`
  CASE WHEN ${at} < ${from(w.prev7)} THEN 1
       WHEN ${at} < ${from(w.last7)} THEN 2
       WHEN ${at} < ${from(w.yesterday)} THEN 3
       WHEN ${at} < ${from(w.today)} THEN 4
       ELSE 5 END`
/** The same for a moment that is known here. null: before the first window, or after the last. */
export function pieceOf(w: Windows, at: Date): number | null {
  if (at < from(w.last28) || at >= to(w.today)) return null
  return 1 + [w.prev7, w.last7, w.yesterday, w.today].filter((window) => at >= from(window)).length
}
const inTimeSql = (w: Windows, at: Prisma.Sql) =>
  Prisma.sql`${at} >= ${from(w.last28)} AND ${at} < ${to(w.today)}`
/** In one of these pieces of time. */
export const inSpansSql = (spans: readonly Span[], at: Prisma.Sql) =>
  Prisma.sql`(${Prisma.join(
    spans.map((span) => Prisma.sql`(${at} >= ${from(span)} AND ${at} < ${to(span)})`),
    ' OR '
  )})`

const peoplePerWindow = Prisma.join(
  SALES_WINDOWS.map(
    (key) => Prisma.sql`
      COUNT(DISTINCT "who") FILTER (WHERE "piece" = ANY(${PIECES[key]}::int[])) AS ${Prisma.raw(`"${key}"`)}`
  )
)
function perWindow(row: Record<string, unknown> | undefined): PerWindow {
  return Object.fromEntries(SALES_WINDOWS.map((key) => [key, row ? num(row[key]) : 0])) as PerWindow
}

const productOfPathSql = (path: Prisma.Sql) => Prisma.sql`
  CASE ${Prisma.join(
    SALES_PRODUCTS.map(
      (product) => Prisma.sql`WHEN ${path} ~ ${PRODUCT_PATHS[product]} THEN ${product}::text`
    ),
    ' '
  )} END`

export const knownSql = (known: Known) => Prisma.sql`
  SELECT * FROM unnest(
    ${[...known.members.keys()]}::text[], ${[...known.members.values()]}::text[]
  ) AS "k"("visitorId", "userId")`
export const notAdminSql = (visitorId: Prisma.Sql, known: Known) =>
  Prisma.sql`COALESCE(${visitorId}, '') <> ALL(${[...known.admins]}::text[])`

// ── Pages ─────────────────────────────────────────────────────────────────────

export interface CameCounts {
  visitors: PerWindow
  came: Record<SalesProduct, PerWindow>
}

/** People on the site and on each product. Robots are not written down; a few old rows carry the word. */
export async function countCame(db: SalesDb, w: Windows, known: Known): Promise<CameCounts> {
  const rows = await db.$queryRaw<Record<string, unknown>[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)}), "people" AS (
      SELECT COALESCE(p."userId", k."userId", p."visitorId") AS "who",
             ${productOfPathSql(Prisma.sql`p."path"`)} AS "product",
             ${pieceSql(w, Prisma.sql`p."createdAt"`)} AS "piece"
      FROM "PageView" p LEFT JOIN "known" k ON k."visitorId" = p."visitorId"
      WHERE ${inTimeSql(w, Prisma.sql`p."createdAt"`)}
        AND p."device" IS DISTINCT FROM 'bot'
        AND ${notAdminSql(Prisma.sql`p."visitorId"`, known)}
      GROUP BY 1, 2, 3
    )
    SELECT GROUPING("product") AS "site", "product", ${peoplePerWindow}
    FROM "people" GROUP BY GROUPING SETS (("product"), ())`)
  const site = rows.find((r) => Number(r.site) === 1)
  if (!site) throw new Error('no answer')
  return {
    visitors: perWindow(site),
    came: Object.fromEntries(
      SALES_PRODUCTS.map((product) => [
        product,
        perWindow(rows.find((r) => Number(r.site) === 0 && r.product === product)),
      ])
    ) as CameCounts['came'],
  }
}

// ── Events ────────────────────────────────────────────────────────────────────

/** First row ever. An event without a row is missing here. */
export interface Births {
  /** The oldest event of any kind: since then they are written down at all. */
  table?: Date
  cards?: Date
  calendar?: Date
  year?: Date
}

/** Four looks into an index, whatever the size of the table. */
export async function readBirths(db: SalesDb): Promise<Births> {
  const first = (type: string) =>
    Prisma.sql`(SELECT MIN("createdAt") FROM "FunnelEvent" WHERE "type" = ${type})`
  const [row] = await db.$queryRaw<Record<keyof Births, Date | null>[]>(Prisma.sql`
    SELECT (SELECT MIN("createdAt") FROM "FunnelEvent") AS "table",
           ${first(CARD_SHOWN)} AS "cards",
           ${first('calendar.shown')} AS "calendar",
           ${first('year.preview_view')} AS "year"`)
  if (!row) throw new Error('no answer')
  return Object.fromEntries(Object.entries(row).filter(([, at]) => at)) as Births
}

/** Somebody used credits on a product, in one piece of the time. */
export interface Use {
  userId: string
  product: SalesProduct
  piece: number
  /** Out of a pack that was paid for. */
  paid: boolean
}

export async function readUses(
  db: SalesDb,
  w: Windows,
  adminIds: readonly string[]
): Promise<Use[]> {
  const rows = await db.$queryRaw<
    { userId: string; route: string; piece: number; paid: boolean }[]
  >(Prisma.sql`
    SELECT t."userId", t."metadata"->>'apiRoute' AS "route",
           ${pieceSql(w, Prisma.sql`t."createdAt"`)} AS "piece",
           bool_or(b."id" IS NOT NULL) AS "paid"
    FROM "CreditTransaction" t
    LEFT JOIN "BonusCreditPurchase" b ON b."id" = t."sourceRef" AND b."stripePaymentId" IS NOT NULL
    WHERE t."type" = 'CONSUME' AND ${inTimeSql(w, Prisma.sql`t."createdAt"`)}
      AND t."metadata"->>'apiRoute' = ANY(${Object.keys(PRODUCT_OF_CHARGE)}::text[])
      AND t."userId" <> ALL(${[...adminIds]}::text[])
    GROUP BY 1, 2, 3`)
  return rows.map((r) => ({
    userId: r.userId,
    product: PRODUCT_OF_CHARGE[r.route],
    piece: num(r.piece),
    paid: r.paid,
  }))
}

export function countUses(
  uses: readonly Use[],
  product: SalesProduct,
  paidOnly = false
): PerWindow {
  const mine = uses.filter((u) => u.product === product && (u.paid || !paidOnly))
  return Object.fromEntries(
    SALES_WINDOWS.map((key) => [
      key,
      new Set(mine.filter((u) => PIECES[key].includes(u.piece)).map((u) => u.userId)).size,
    ])
  ) as PerWindow
}

const EVENT_STEPS = [
  'got',
  'pressed',
  'signin',
  'stopped',
  'unclear',
  'inapp',
  'no_credits',
] as const
export type EventStep = Extract<SalesStep, (typeof EVENT_STEPS)[number]>

const OWN = { ...OWN_EVENTS.got, ...OWN_EVENTS.pressed }
const PAGE_TYPES = Object.values(PAGE_EVENTS)

/** Somebody at a later step of a product, known from another table: credits used, a payment window opened. */
export interface Later {
  who: string
  product: SalesProduct
  piece: number
}

/**
 * 'pressed' holds everybody at a later step too, so `later` goes in: somebody who has credits, or buys on the price
 * page, never meets a button of ours that is counted. Without all of them there is no 'pressed'.
 *
 * The visitor mark ends with the UTC day and with the browser. Who was told to open another browser, or saw the
 * sign-in window in the last half hour of that day, may have signed in under another mark: 'unclear', not 'stopped'.
 */
export async function countEvents(
  db: SalesDb,
  w: Windows,
  known: Known,
  later: readonly Later[]
): Promise<Record<SalesProduct, Record<EventStep, PerWindow>>> {
  const type = Prisma.sql`e."type"`
  const place = Prisma.sql`split_part(e."source", '_', 1)`
  const cases = [
    ...Object.entries(OWN).map(
      ([event, product]) => Prisma.sql`WHEN ${type} = ${event} THEN ${product}::text`
    ),
    ...Object.entries(PRODUCT_OF_PLACE).map(
      ([id, product]) =>
        Prisma.sql`WHEN ${type} = ANY(${[CARD_SHOWN, CARD_PRESSED]}::text[]) AND ${place} = ${id} THEN ${product}::text`
    ),
    Prisma.sql`WHEN ${type} = ANY(${PAGE_TYPES}::text[]) THEN ${productOfPathSql(Prisma.sql`e."path"`)}`,
  ]
  const lateInTheDay = Prisma.sql`e."createdAt" >= date_trunc('day', e."createdAt") + interval '23 hours 30 minutes'`
  const rows = await db.$queryRaw<Record<string, unknown>[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)}), "events" AS (
      SELECT COALESCE(e."userId", k."userId", e."visitorId") AS "who",
             COALESCE(e."userId", k."userId") IS NULL AS "noAccount",
             ${type} AS "type",
             CASE ${Prisma.join(cases, ' ')} END AS "product",
             ${pieceSql(w, Prisma.sql`e."createdAt"`)} AS "piece",
             (${type} = ${PAGE_EVENTS.inapp} OR (${type} = ${PAGE_EVENTS.signin} AND ${lateInTheDay})) AS "leaves"
      FROM "FunnelEvent" e LEFT JOIN "known" k ON k."visitorId" = e."visitorId"
      WHERE ${inTimeSql(w, Prisma.sql`e."createdAt"`)}
        AND ${type} = ANY(${[...Object.keys(OWN), ...PAGE_TYPES, CARD_SHOWN, CARD_PRESSED]}::text[])
        AND ${notAdminSql(Prisma.sql`e."visitorId"`, known)}
        AND NOT (${type} = ${PAGE_EVENTS.signin} AND COALESCE(e."path", '') ~ ${SIGNIN_BY_ITSELF})
    ), "followed" AS (
      SELECT *, bool_or("leaves") OVER (PARTITION BY "who") AS "lost" FROM "events"
    ), "people" AS (
      SELECT "who", "product", "piece", "step"
      FROM "followed" CROSS JOIN LATERAL (VALUES
        ('got', "type" = ANY(${Object.keys(OWN_EVENTS.got)}::text[])
                OR ("type" = ${CARD_SHOWN} AND "product" = ${PRODUCT_OF_PLACE.daily})),
        ('pressed', "type" = ANY(${[
          ...Object.keys(OWN_EVENTS.pressed),
          CARD_PRESSED,
          PAGE_EVENTS.signin,
          PAGE_EVENTS.no_credits,
        ]}::text[])),
        ('signin', "type" = ${PAGE_EVENTS.signin}),
        ('stopped', "type" = ${PAGE_EVENTS.signin} AND "noAccount" AND NOT "lost"),
        ('unclear', "type" = ${PAGE_EVENTS.signin} AND "noAccount" AND "lost"),
        ('inapp', "type" = ${PAGE_EVENTS.inapp}),
        ('no_credits', "type" = ${PAGE_EVENTS.no_credits})
      ) AS "s"("step", "is")
      WHERE "is" AND "product" IS NOT NULL
      UNION
      SELECT "who", "product", "piece", 'pressed' FROM unnest(
        ${later.map((l) => l.who)}::text[], ${later.map((l) => l.product)}::text[],
        ${later.map((l) => l.piece)}::int[]
      ) AS "later"("who", "product", "piece")
    )
    SELECT "product", "step", ${peoplePerWindow} FROM "people" GROUP BY 1, 2`)
  return Object.fromEntries(
    SALES_PRODUCTS.map((product) => [
      product,
      Object.fromEntries(
        EVENT_STEPS.map((step) => [
          step,
          perWindow(rows.find((r) => r.product === product && r.step === step)),
        ])
      ),
    ])
  ) as Record<SalesProduct, Record<EventStep, PerWindow>>
}

/** People who saw and pressed each next-step card, in the 28 days and today. */
export async function countCards(
  db: SalesDb,
  w: Windows,
  known: Known
): Promise<Map<string, { shown: number; pressed: number }>> {
  const people = (type: string) =>
    Prisma.sql`COUNT(DISTINCT COALESCE(e."userId", k."userId", e."visitorId")) FILTER (WHERE e."type" = ${type})`
  const rows = await db.$queryRaw<Record<string, unknown>[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)})
    SELECT e."source" AS "card", ${people(CARD_SHOWN)} AS "shown", ${people(CARD_PRESSED)} AS "pressed"
    FROM "FunnelEvent" e LEFT JOIN "known" k ON k."visitorId" = e."visitorId"
    WHERE e."type" = ANY(${[CARD_SHOWN, CARD_PRESSED]}::text[])
      AND ${inTimeSql(w, Prisma.sql`e."createdAt"`)}
      AND e."source" IS NOT NULL AND ${notAdminSql(Prisma.sql`e."visitorId"`, known)}
    GROUP BY 1`)
  return new Map(
    rows.map((r) => [String(r.card), { shown: num(r.shown), pressed: num(r.pressed) }])
  )
}

/**
 * One side of a verdict: people who saw something, and those of them who pressed it. 'new': the event is younger than
 * the first moment.
 */
export async function readSeenSide(
  db: SalesDb,
  what: { seen: string; pressed: string; source?: string },
  born: Date | undefined,
  spans: readonly Span[],
  known: Known
): Promise<Side> {
  if (!born || born > from(spans[0])) return { seen: 'new', pressed: 'new' }
  const source = what.source ? Prisma.sql`AND e."source" = ${what.source}` : Prisma.empty
  const [row] = await db.$queryRaw<{ seen: unknown; pressed: unknown }[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)}), "people" AS (
      SELECT COALESCE(e."userId", k."userId", e."visitorId") AS "who",
             bool_or(e."type" = ${what.seen}) AS "seen", bool_or(e."type" = ${what.pressed}) AS "pressed"
      FROM "FunnelEvent" e LEFT JOIN "known" k ON k."visitorId" = e."visitorId"
      WHERE e."type" = ANY(${[what.seen, what.pressed]}::text[]) ${source}
        AND ${inSpansSql(spans, Prisma.sql`e."createdAt"`)}
        AND ${notAdminSql(Prisma.sql`e."visitorId"`, known)}
      GROUP BY 1
    )
    SELECT COUNT(*) FILTER (WHERE "seen") AS "seen",
           COUNT(*) FILTER (WHERE "seen" AND "pressed") AS "pressed" FROM "people"`)
  return { seen: num(row?.seen), pressed: num(row?.pressed) }
}

// ── Payment windows ───────────────────────────────────────────────────────────

/** A way into the payment window, with the marks under which this person may have looked at a product. */
export interface RawCheckout extends Checkout {
  marks: string[]
}

/** From the day before the first window on, because a sale looks back 24 hours. */
export async function readCheckouts(db: SalesDb, w: Windows, known: Known): Promise<RawCheckout[]> {
  const rows = await db.$queryRaw<
    { at: Date; visitorId: string | null; userId: string | null; path: string | null }[]
  >(Prisma.sql`
    SELECT e."createdAt" AS "at", e."visitorId", e."userId", e."path" FROM "FunnelEvent" e
    WHERE e."type" = ${CHECKOUT_EVENT}
      AND e."createdAt" >= ${dayBefore(w.last28)} AND e."createdAt" < ${to(w.today)}
      AND ${notAdminSql(Prisma.sql`e."visitorId"`, known)}`)
  const marksOf = new Map<string, string[]>()
  for (const [mark, member] of known.members) {
    marksOf.set(member, [...(marksOf.get(member) ?? []), mark])
  }
  return rows.flatMap((r) => {
    const mark = r.visitorId ?? ''
    const member = r.userId ?? known.members.get(mark)
    const who = member ?? mark
    if (!who) return []
    const marks = new Set(member ? marksOf.get(member) : [])
    if (mark) marks.add(mark)
    return [{ at: r.at, who, product: productOfPath(r.path), marks: [...marks] }]
  })
}

/**
 * A payment window opened on the price page belongs to the product page this person saw last in the 24 hours before.
 * One look into the index of PageView per visitor mark.
 */
export async function fillProducts(
  db: SalesDb,
  checkouts: readonly RawCheckout[]
): Promise<Checkout[]> {
  const open = checkouts.flatMap((c, i) =>
    c.product ? [] : c.marks.map((mark) => ({ i, mark, at: c.at }))
  )
  if (open.length === 0) return [...checkouts]
  const path = Prisma.sql`p."path"`
  const rows = await db.$queryRaw<{ i: number; path: string; at: Date }[]>(Prisma.sql`
    SELECT c."i", "last"."path", "last"."at"
    FROM unnest(
      ${open.map((o) => o.i)}::int[], ${open.map((o) => o.mark)}::text[],
      ${open.map((o) => o.at.toISOString().replace('Z', ''))}::timestamp[]
    ) AS c("i", "mark", "at")
    CROSS JOIN LATERAL (
      SELECT p."path", p."createdAt" AS "at" FROM "PageView" p
      WHERE p."visitorId" = c."mark"
        AND p."createdAt" <= c."at" AND p."createdAt" >= c."at" - interval '24 hours'
        AND ${productOfPathSql(path)} IS NOT NULL
      ORDER BY p."createdAt" DESC LIMIT 1
    ) AS "last"`)
  const last = new Map<number, { path: string; at: Date }>()
  for (const r of rows) {
    const i = num(r.i)
    const seen = last.get(i)
    if (!seen || r.at > seen.at) last.set(i, r)
  }
  return checkouts.map((c, i) => ({
    ...c,
    product: c.product ?? productOfPath(last.get(i)?.path),
  }))
}

// ── Sales and members ─────────────────────────────────────────────────────────

/** A pack that somebody paid for and kept. Gifts and the credits for a new account carry no payment. */
export interface Sale {
  at: Date
  userId: string
  credits: number
}

async function readPurchases(
  db: SalesDb,
  adminIds: readonly string[],
  where: Prisma.Sql
): Promise<{ sales: Sale[]; rows: number }> {
  const rows = await db.$queryRaw<
    { payment: string; at: Date; userId: string; credits: number }[]
  >(Prisma.sql`
    SELECT "stripePaymentId" AS "payment", "createdAt" AS "at", "userId", "amount" AS "credits"
    FROM "BonusCreditPurchase"
    WHERE "stripePaymentId" IS NOT NULL AND "source" = 'purchase'
      AND "userId" <> ALL(${[...adminIds]}::text[]) AND ${where}`)
  const refunds = await findPackRefunds({ paymentIds: rows.map((r) => r.payment) })
  return {
    rows: rows.length,
    sales: rows
      .filter((r) => !refunds.has(r.payment))
      .map(({ at, userId, credits }) => ({ at, userId, credits: num(credits) })),
  }
}

export async function readPackSales(
  db: SalesDb,
  w: Windows,
  adminIds: readonly string[]
): Promise<Sale[]> {
  const { sales } = await readPurchases(db, adminIds, inTimeSql(w, Prisma.sql`"createdAt"`))
  return sales
}

const PAGE = 50

/** The last sale before the first window, for a shop where nothing has sold for so long. */
export async function readOlderSale(
  db: SalesDb,
  w: Windows,
  adminIds: readonly string[]
): Promise<Date | null> {
  for (let skip = 0; ; skip += PAGE) {
    const { sales, rows } = await readPurchases(
      db,
      adminIds,
      Prisma.sql`"createdAt" < ${from(w.last28)}
        ORDER BY "createdAt" DESC, "id" LIMIT ${PAGE} OFFSET ${skip}`
    )
    if (sales.length > 0) return new Date(Math.max(...sales.map((s) => s.at.getTime())))
    if (rows < PAGE) return null
  }
}

/** New accounts that can sign in, counted like on the other admin pages. */
export async function countMembers(
  db: SalesDb,
  w: Windows,
  adminIds: readonly string[]
): Promise<PerWindow> {
  const out = {} as PerWindow
  for (const key of SALES_WINDOWS) {
    const createdAt = { gte: from(w[key]), lt: to(w[key]) }
    out[key] = await db.user.count({
      where: { AND: [realUserWhere, { createdAt }, { id: { notIn: [...adminIds] } }] },
    })
  }
  return out
}
