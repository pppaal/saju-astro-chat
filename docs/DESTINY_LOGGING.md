# Logging And Counting

What the app writes down while it runs, and where to read it. Three things, each for one question.

## What went wrong? Log lines

`logger` from `src/lib/logger.ts` (never `console`).

- `logger.debug`, `info`, `warn`, `error(message, contextOrError?)`, and `logger.domain('name')`,
  which puts `[name]` in front.
- While developing it prints readable lines. In production it prints one line of JSON, and every
  `error` also goes to Sentry (`captureServerError` in `src/lib/telemetry.ts`). A `warn` goes there
  only when it carries an Error. In tests only `error` is printed.
- Secrets and mail addresses inside an error are masked first (`src/lib/security/logRedaction.ts`).
  Birth data, questions and names do not belong into a log line at all.
- A cache that is broken is only a `warn` and a slow page. Look at the time as well.

## How often, how expensive? Counters in memory

`recordCounter`, `recordTiming` and the like in `src/lib/metrics.ts`. Every call to Claude counts its
tokens and its price here (`claude.tokens.*`, `claude.cost.usd_micro`), and writes a warning when one
answer costs more than 0.10 dollars.

- The numbers live in one server process and are gone when it ends. On Vercel there are many of them,
  so an address shows only a part. Good for a look, not for a sum.
- To read them: `src/app/api/admin/metrics/route.ts` (admin only; also `?format=prometheus` and
  `?format=otlp`).
- What social posting may spend is kept in Redis instead: `src/lib/social/spend.ts`.

## How many people, and where do they stop? Two tables

### PageView: one row per page that somebody opens

- Route: `src/app/api/track/visit/route.ts`
- Model: `PageView` (`prisma/schema.prisma`)

It stores a daily-rotating salted visitor hash (no raw IP/UA), pathname,
referrer host, login flag, optional `userId`, coarse country, and device class.
Writes are best-effort (DB failure is swallowed and returns `200`). Admin funnel
and visitor dashboards read from this table
(`src/app/api/admin/metrics/funnel/route.ts`, `src/app/api/admin/visitors/route.ts`).

### FunnelEvent: steps on the way to a purchase and to a free result

`src/lib/funnel/funnelEventStore.ts` writes it. The names of the steps stand in
`src/lib/metrics/funnelEventTypes.ts` and `src/lib/metrics/trackFunnel.ts`.

The table `UserInteraction` is written and read by nobody; removing it needs a migration.
