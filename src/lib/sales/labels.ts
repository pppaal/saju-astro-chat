// Which way people came in, and how far they went on the same day. Reads only, and only counts, labels and the page
// behind the profile link leave this file.
//
// One person is one member, or one visitor mark, on one UTC day: the mark ends with that day. Her way in is the first
// page of the day that says where she came from. What she did on another day, or in another browser without signing in,
// cannot be joined to it.
import { Prisma } from '@prisma/client'
import {
  inSpansSql,
  knownSql,
  notAdminSql,
  num,
  type Births,
  type Known,
  type Sale,
  type SalesDb,
} from './count'
import {
  CARD_PRESSED,
  CARD_SHOWN,
  CHECKOUT_EVENT,
  OWN_EVENTS,
  PAGE_EVENTS,
  PAY_EVENTS,
  PRODUCT_OF_PLACE,
  SIGNIN_BY_ITSELF,
} from './products'
import {
  CARD_PLACES,
  LABELS,
  LABEL_STEPS,
  LINK_LABELS,
  PROFILE_LINK_MIN,
  type Count,
  type CountedPlace,
  type Label,
  type LabelCounts,
  type LabelDay,
  type LabelStep,
  type LinkLabel,
  type ProfileLink,
  type Side,
  type Span,
} from './types'
import { everyLabel, labelCounts } from './unread'
import { DAY_MS } from './windows'

// ── The way in ────────────────────────────────────────────────────────────────

/** Somebody comes back from signing in or from paying. That is no way in, and neither is another name of our site. */
const BACK_AGAIN = '^accounts[.]google[.]|(^|[.])stripe[.]com$|(^|[.])destinypal[.]'
const SEARCH_ENGINES =
  '(^|[.])(google|bing|yahoo|duckduckgo|ecosia|yandex|baidu|startpage)[.]|^search[.]brave[.]com$|^(m[.])?search[.](naver[.]com|daum[.]net)$'

const noMark = Prisma.sql`COALESCE(p."utmCampaign", p."utmSource", p."utmMedium") IS NULL`

const labelSql = Prisma.sql`
  CASE WHEN p."utmCampaign" = ANY(${[...LINK_LABELS]}::text[]) THEN p."utmCampaign"
       WHEN p."utmCampaign" ~ '^bio_' OR p."utmMedium" = 'bio' THEN 'bio'
       WHEN NOT (${noMark}) THEN 'other'
       WHEN p."referrerHost" IS NULL OR lower(p."referrerHost") ~ ${BACK_AGAIN} THEN 'none'
       WHEN lower(p."referrerHost") ~ ${SEARCH_ENGINES} THEN 'search'
       ELSE 'other' END`

const utcDay = (at: Prisma.Sql) => Prisma.sql`to_char(${at}, 'YYYY-MM-DD')`
const pageAt = Prisma.sql`p."createdAt"`
const eventAt = Prisma.sql`e."createdAt"`

/** Everybody of a day with her way in, from the pages alone. */
const waysSql = (spans: readonly Span[], known: Known) => Prisma.sql`
  SELECT ${utcDay(pageAt)} AS "day", COALESCE(p."userId", k."userId", p."visitorId") AS "who",
         COALESCE((array_agg(${labelSql} ORDER BY ${pageAt}) FILTER (WHERE ${labelSql} <> 'none'))[1], 'none') AS "label",
         bool_or(COALESCE(p."inApp", 'none') <> 'none') AS "app",
         bool_or(p."inApp" IS NULL) AS "appUnknown"
  FROM "PageView" p LEFT JOIN "known" k ON k."visitorId" = p."visitorId"
  WHERE ${inSpansSql(spans, pageAt)} AND p."device" IS DISTINCT FROM 'bot'
    AND ${notAdminSql(Prisma.sql`p."visitorId"`, known)}
  GROUP BY 1, 2`

// ── People per day, way in and kind of browser ───────────────────────────────

export interface WayRow {
  /** UTC day 'YYYY-MM-DD'. */
  day: string
  label: Label
  /** Inside the browser of a social app. */
  app: boolean
  /** People of a time in which the kind of browser was not written down yet. */
  appUnknown: number
  steps: Record<LabelStep, number>
}

type RawWay = { day: string; label: string; app: boolean; appUnknown: unknown } & Record<
  LabelStep,
  unknown
>

const isLabel = (word: string): word is Label => (LABELS as readonly string[]).includes(word)

const wayRows = (rows: RawWay[]): WayRow[] =>
  rows.map((row) => ({
    day: row.day,
    label: isLabel(row.label) ? row.label : 'other',
    app: row.app,
    appUnknown: num(row.appUnknown),
    steps: Object.fromEntries(LABEL_STEPS.map((step) => [step, num(row[step])])) as Record<
      LabelStep,
      number
    >,
  }))

/** All steps of one day. Without the sales, `sold` is 0 here and the caller says that it is not known. */
export async function readWays(
  db: SalesDb,
  spans: readonly Span[],
  known: Known,
  sales: readonly Sale[] = []
): Promise<WayRow[]> {
  const type = Prisma.sql`e."type"`
  const got = Prisma.sql`(${type} = ANY(${Object.keys(OWN_EVENTS.got)}::text[])
    OR (${type} = ${CARD_SHOWN} AND split_part(e."source", '_', 1) = 'daily'))`
  const signin = Prisma.sql`(${type} = ${PAGE_EVENTS.signin} AND NOT COALESCE(e."path", '') ~ ${SIGNIN_BY_ITSELF})`
  const types = [...Object.keys(OWN_EVENTS.got), CARD_SHOWN, PAGE_EVENTS.signin, ...PAY_EVENTS]
  return wayRows(
    await db.$queryRaw<RawWay[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)}), "ways" AS (${waysSql(spans, known)}), "did" AS (
      SELECT ${utcDay(eventAt)} AS "day", COALESCE(e."userId", k."userId", e."visitorId") AS "who",
             bool_or(${got}) AS "got", bool_or(${type} = ANY(${[...PAY_EVENTS]}::text[])) AS "pressed",
             bool_or(${signin}) AS "signin", bool_or(${type} = ${CHECKOUT_EVENT}) AS "checkout"
      FROM "FunnelEvent" e LEFT JOIN "known" k ON k."visitorId" = e."visitorId"
      WHERE ${inSpansSql(spans, eventAt)} AND ${type} = ANY(${types}::text[])
        AND ${notAdminSql(Prisma.sql`e."visitorId"`, known)}
      GROUP BY 1, 2
    ), "packs" AS (
      SELECT "day", "who", COUNT(*) AS "sold" FROM unnest(
        ${sales.map((s) => s.at.toISOString().slice(0, 10))}::text[], ${sales.map((s) => s.userId)}::text[]
      ) AS "s"("day", "who") GROUP BY 1, 2
    )
    SELECT w."day", w."label", w."app", COUNT(*) AS "came",
           COUNT(*) FILTER (WHERE w."appUnknown") AS "appUnknown",
           COUNT(*) FILTER (WHERE d."got") AS "got", COUNT(*) FILTER (WHERE d."pressed") AS "pressed",
           COUNT(*) FILTER (WHERE d."signin") AS "signin", COUNT(*) FILTER (WHERE d."checkout") AS "checkout",
           COALESCE(SUM(s."sold"), 0) AS "sold"
    FROM "ways" w
    LEFT JOIN "did" d ON d."day" = w."day" AND d."who" = w."who"
    LEFT JOIN "packs" s ON s."day" = w."day" AND s."who" = w."who"
    GROUP BY 1, 2, 3`)
  )
}

/** Only who came, for a time in which the events cannot be read. */
export async function readArrivals(
  db: SalesDb,
  spans: readonly Span[],
  known: Known
): Promise<WayRow[]> {
  return wayRows(
    await db.$queryRaw<RawWay[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)}), "ways" AS (${waysSql(spans, known)})
    SELECT "day", "label", "app", COUNT(*) AS "came", COUNT(*) FILTER (WHERE "appUnknown") AS "appUnknown",
           0 AS "got", 0 AS "pressed", 0 AS "signin", 0 AS "checkout", 0 AS "sold"
    FROM "ways" GROUP BY 1, 2, 3`)
  )
}

// ── From rows to the report ───────────────────────────────────────────────────

/** How far the rows can be trusted. */
export interface WaysKnown {
  /** First moments of the events. undefined: the steps after the first are not known. */
  births?: Births
  sales: boolean
}

/** The kinds of free result are written down since different days; the youngest one decides. */
const bornOf = (step: LabelStep, births: Births): (Date | undefined)[] => {
  if (step === 'got') return [births.cards, births.calendar, births.year]
  return step === 'pressed' ? [births.table, births.year] : [births.table]
}

function stepCounts(rows: readonly WayRow[], from: Date, known: WaysKnown): LabelCounts {
  return Object.fromEntries(
    LABEL_STEPS.map((step): [LabelStep, Count] => {
      const sum = rows.reduce((all, row) => all + row.steps[step], 0)
      if (step === 'came') return [step, sum]
      if (!known.births || (step === 'sold' && !known.sales)) return [step, 'unread']
      const old = (born: Date | undefined) => born !== undefined && born <= from
      const whole = step === 'sold' || bornOf(step, known.births).every(old)
      return [step, whole ? sum : 'new']
    })
  ) as LabelCounts
}

export function labelTotals(
  rows: readonly WayRow[],
  span: Span,
  known: WaysKnown
): Record<Label, LabelCounts> {
  return Object.fromEntries(
    LABELS.map((label) => [
      label,
      stepCounts(
        rows.filter((row) => row.label === label),
        new Date(span.from),
        known
      ),
    ])
  ) as Record<Label, LabelCounts>
}

/** Whole UTC days only: the first and the last day of a window are cut by midnight in New York. */
export function labelDays(rows: readonly WayRow[], span: Span, known: WaysKnown): LabelDay[] {
  const start = (day: string) => Date.parse(`${day}T00:00:00.000Z`)
  const days = [...new Set(rows.map((row) => row.day))].filter(
    (day) => start(day) >= Date.parse(span.from) && start(day) + DAY_MS <= Date.parse(span.to)
  )
  return days
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 28)
    .map((day) => ({
      day,
      counts: Object.fromEntries(
        LABELS.flatMap((label) => {
          const mine = rows.filter((row) => row.day === day && row.label === label)
          return mine.length ? [[label, stepCounts(mine, new Date(start(day)), known)]] : []
        })
      ),
    }))
}

/** Inside the browser of a social app, and everywhere else. */
export function browserTotals(
  rows: readonly WayRow[],
  span: Span,
  known: WaysKnown
): Record<'app' | 'browser', LabelCounts> {
  if (rows.some((row) => row.appUnknown > 0))
    return { app: labelCounts('new'), browser: labelCounts('new') }
  const of = (app: boolean) =>
    stepCounts(
      rows.filter((row) => row.app === app),
      new Date(span.from),
      known
    )
  return { app: of(true), browser: of(false) }
}

export const UNREAD_WAYS = {
  labels: everyLabel('unread'),
  labelDays: [] as LabelDay[],
  inApp: { app: labelCounts('unread'), browser: labelCounts('unread') },
}

// ── Single questions ──────────────────────────────────────────────────────────

async function countEventPeople(
  db: SalesDb,
  spans: readonly Span[],
  known: Known,
  which: Prisma.Sql
): Promise<number> {
  const [row] = await db.$queryRaw<{ people: unknown }[]>(Prisma.sql`
    WITH "known" AS (${knownSql(known)})
    SELECT COUNT(DISTINCT COALESCE(e."userId", k."userId", e."visitorId")) AS "people"
    FROM "FunnelEvent" e LEFT JOIN "known" k ON k."visitorId" = e."visitorId"
    WHERE ${which} AND ${inSpansSql(spans, eventAt)}
      AND ${notAdminSql(Prisma.sql`e."visitorId"`, known)}`)
  return num(row?.people)
}

/** People who pressed a button that leads to paying. */
export const readPayPresses = (db: SalesDb, spans: readonly Span[], known: Known) =>
  countEventPeople(db, spans, known, Prisma.sql`e."type" = ANY(${[...PAY_EVENTS]}::text[])`)

const openButton = (e: Prisma.Sql) =>
  Prisma.sql`${e}"type" = ${PAGE_EVENTS.inapp} AND ${e}"source" = 'open_button'`

/** People inside a social app who pressed "Open in Safari" or "Open in Chrome". */
export async function readOpenedOutside(db: SalesDb, span: Span, known: Known): Promise<Count> {
  const [first] = await db.$queryRaw<{ at: Date | null }[]>(Prisma.sql`
    SELECT MIN("createdAt") AS "at" FROM "FunnelEvent" WHERE ${openButton(Prisma.empty)}`)
  if (!first) throw new Error('no answer')
  if (!first.at || first.at > new Date(span.from)) return 'new'
  return countEventPeople(db, [span], known, openButton(Prisma.raw('e.')))
}

/** A page without anything that belongs to one person: a shared result or a report has its key in the address. */
export function pageOnly(path: string): string {
  const [first = '', second] = path.split('/').filter(Boolean)
  if (!/^[a-z0-9-]{1,24}$/.test(first)) return '/'
  const plain = second && !['r', 'shared', 'year-report'].includes(first)
  return plain && /^[a-z-]{1,24}$/.test(second) ? `/${first}/${second}` : `/${first}`
}

/** The first page of everybody who came inside Instagram or Threads by our profile, or by a link without a mark. */
export async function readProfileLink(db: SalesDb, span: Span, known: Known): Promise<ProfileLink> {
  const rows = await db.$queryRaw<{ path: string; visits: unknown }[]>(Prisma.sql`
    SELECT "path", COUNT(*) AS "visits" FROM (
      SELECT DISTINCT ON (p."visitorId", ${utcDay(pageAt)}) p."path", p."inApp",
             (${noMark} OR ${labelSql} = 'bio') AS "ours"
      FROM "PageView" p
      WHERE ${inSpansSql([span], pageAt)} AND p."device" IS DISTINCT FROM 'bot'
        AND ${notAdminSql(Prisma.sql`p."visitorId"`, known)}
      ORDER BY p."visitorId", ${utcDay(pageAt)}, ${pageAt}
    ) AS "first"
    WHERE "ours" AND "inApp" IN ('instagram', 'threads')
    GROUP BY 1`)
  const pages = new Map<string, number>()
  for (const row of rows) {
    const path = pageOnly(row.path)
    pages.set(path, (pages.get(path) ?? 0) + num(row.visits))
  }
  const visits = [...pages.values()].reduce((a, b) => a + b, 0)
  if (visits < PROFILE_LINK_MIN) return { kind: 'few', visits }
  const [path, landed] = [...pages].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  return { kind: 'path', path, landed, visits }
}

// ── What a sale says about its day ────────────────────────────────────────────

export interface SaleTrace {
  /** null: no page of that day is known. */
  label: Label | null
  pressed: CountedPlace[]
}

const PLACE_OF: Record<string, CountedPlace> = {
  ...Object.fromEntries(CARD_PLACES.map((place) => [place, place])),
  year: 'year_top',
}

/** The way in and the pressed cards of the day of each sale, up to the sale. In the order of `sales`. */
export async function readSaleTraces(
  db: SalesDb,
  sales: readonly Sale[],
  known: Known
): Promise<SaleTrace[]> {
  if (sales.length === 0) return []
  const marks = new Map<string, string[]>()
  for (const [mark, member] of known.members) {
    marks.set(member, [...(marks.get(member) ?? []), mark])
  }
  const asked = sales.flatMap((sale, i) =>
    (marks.get(sale.userId) ?? []).map((mark) => ({ i, mark, at: sale.at }))
  )
  const askedSql = Prisma.sql`unnest(
      ${asked.map((a) => a.i)}::int[], ${asked.map((a) => a.mark)}::text[],
      ${asked.map((a) => a.at.toISOString().replace('Z', ''))}::timestamp[]
    ) AS s("i", "mark", "at")`
  const ways = await db.$queryRaw<{ i: number; label: string }[]>(Prisma.sql`
    SELECT s."i", COALESCE(
             (array_agg(${labelSql} ORDER BY ${pageAt}) FILTER (WHERE ${labelSql} <> 'none'))[1], 'none'
           ) AS "label"
    FROM ${askedSql}
    JOIN "PageView" p ON p."visitorId" = s."mark"
      AND ${pageAt} >= date_trunc('day', s."at") AND ${pageAt} <= s."at"
    GROUP BY 1`)
  const presses = await db.$queryRaw<{ i: number; place: string }[]>(Prisma.sql`
    SELECT DISTINCT s."i", split_part(e."source", '_', 1) AS "place"
    FROM ${askedSql}
    JOIN "FunnelEvent" e ON e."visitorId" = s."mark" AND e."type" = ${CARD_PRESSED}
      AND ${eventAt} >= date_trunc('day', s."at") AND ${eventAt} <= s."at"`)
  return sales.map((_, i) => {
    const way = ways.find((row) => num(row.i) === i)?.label
    return {
      label: way === undefined ? null : isLabel(way) ? way : 'other',
      pressed: presses.flatMap((row) =>
        num(row.i) === i && PLACE_OF[row.place] ? [PLACE_OF[row.place]] : []
      ),
    }
  })
}

// ── One side of a verdict ─────────────────────────────────────────────────────

/** People who came by one of these labels. 'new': the first link of this kind is younger than the first moment. */
export async function readLabelSide(
  db: SalesDb,
  labels: readonly LinkLabel[],
  spans: readonly Span[],
  known: Known
): Promise<Side> {
  const [first] = await db.$queryRaw<{ at: Date | null }[]>(Prisma.sql`
    SELECT MIN("createdAt") AS "at" FROM "PageView" WHERE "utmCampaign" = ANY(${[...labels]}::text[])`)
  if (!first) throw new Error('no answer')
  if (!first.at || first.at > new Date(spans[0].from)) return { seen: 'new', pressed: 'none' }
  const rows = await readArrivals(db, spans, known)
  const mine = rows.filter((row) => (labels as readonly Label[]).includes(row.label))
  return { seen: mine.reduce((all, row) => all + row.steps.came, 0), pressed: 'none' }
}
