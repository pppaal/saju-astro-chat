# Runbook

Last audited: 2026-05-06 (Asia/Hong_Kong)

## Scope

Operational runbook for the Next.js production stack. The previous Python `backend_ai` substrate (Chroma reindex, GraphRAG diagnostics, `self_check.py`) was retired on 2026-05-06 — sections covering those pipelines have been removed.

## Daily Health Checks

```bash
npm run lint
npm run typecheck
npm test
```

Target state: lint/typecheck 0 errors; test suite green. (The older
`scripts/ops/qa-destiny-three-services.ts` and `qa-counselor-questions.ts` scripts
were removed in this cleanup; they imported the removed destiny-matrix engine and
could no longer run.)

## Release Gate

```bash
npm run ops:destiny:release
```

Runs `typecheck` + `test:destiny:release` (the integrated-report real/render
regression bundle). See `docs/TESTING_AND_GUARDRAILS.md` for the full gate list.

## Database

```bash
npm run db:status     # check Prisma migration status
npm run db:migrate    # apply pending migrations
```

- How full it is: every night `/api/cron/reset-credits` puts `databaseSize` (the whole
  database and its five largest tables, in MB) into its answer and into the log line
  `[Cron] Database size:` (`src/lib/db/databaseSize.ts`).
- `CalendarBuildCache` only stores results that the site can work out again. Emptying it loses
  nothing and frees its space at once; deleting rows does not make a Postgres table smaller on
  disk. Send this as one block. It also works while the database is read-only because it is
  full, and it gives up after two seconds instead of making visitors wait:

  ```sql
  BEGIN;
  SET TRANSACTION READ WRITE;
  SET LOCAL lock_timeout = '2s';
  TRUNCATE TABLE "CalendarBuildCache";
  COMMIT;
  ```

## AI Provider Issues

- Symptom: SSE chat / counselor / report endpoints return fallback or 5xx.
- Check: `ANTHROPIC_API_KEY` is set in the runtime environment.
- Logs: Next.js server stdout — Claude API errors include the upstream status code.

## Post-Deploy Smoke

```bash
npm run typecheck
npm run build
npm run test:e2e:smoke:public
```

## Engine (Swiss Ephemeris) Health

- Check: `GET /api/health/engine` — `200 {"ok":true,...}` when the native addon loads
  and the ephemeris files in `public/ephe` are in use; `503` with
  `reason: native-module-missing | ephemeris-files-missing` otherwise. Public, no
  secrets or PII.
- Symptom when it fails: `/calendar`, `/destiny`, `/integrated-report` show their
  error screen and `/api/calendar/*` returns 500. Logs carry
  `[ephe] Swiss Ephemeris native module failed to load` with the real cause.
- Usual cause: the deploy's file traces left out
  `node_modules/swisseph/build/Release/swisseph.node` — see `ENGINE_TRACE_ROUTES`
  in `next.config.ts`; `scripts/verify-engine-traces.mjs` blocks such a build.

## Money Alerts on the Admin's Phone

Once a day `/api/cron/anomaly-check` takes a look at the money (`src/lib/money/look.ts`), and after
that it checks the credits. The look only reads, and nothing stops by itself. It rings when

- people may not be able to pay (test key, a key Stripe no longer accepts, or a pack whose price is
  missing or wrong in Stripe),
- somebody paid and the credits are still missing after an hour,
- a dispute is open in Stripe and waits for an answer,
- the AI account reports that it is empty or refused,
- more than one answer broke and its credits went back,
- many new members joined within any 24 hours,
- the AI for customers cost more in a day than came in,
- the payments could not be read for three looks in a row,
- the first sale came in (once).

How it behaves:

- The message is one fixed sentence (`src/lib/money/kinds.ts`): no amount, name, address or
  error text. It rings at once, also at night. Most kinds ring once per case. Missing credits ring
  every day until they are there; a broken payment setup or AI account rings again after a week.
- What was told stands in the audit log (`/admin/audit`, "폰 알림") with a link to each payment.
  That log is also the memory: if it cannot be read, the alert rings again rather than stay silent.
  Without a device that has alerts turned on, the line is written there with the reason.
- Redis and Stripe get a few seconds each. If one of them does not answer, the other parts go on.
- Turn alerts on and send one test message: `/admin/push`, "이 브라우저에서 알림 켜기", then
  "나에게 테스트 발송". `/admin/automation`, row "돈·크레딧 점검", says how many devices are reached,
  what the last look found and what it could not read. Not read is never shown as "nothing found".
- Silence the money alerts: `MONEY_ALERTS=off` in the environment, then redeploy. The look goes on
  and keeps its last result under `money:look` in Redis.
- What the AI costs per day and kind of work is kept in the cost book (`src/lib/llm/costBook.ts`).
