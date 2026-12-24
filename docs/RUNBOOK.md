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

## Admin Phone Alerts and Error Reports

- New site errors (Sentry webhook `/api/webhook/sentry`) and unusual credit use
  (`/api/cron/anomaly-check`) reach the admin as web push on the devices where the
  admin turned alerts on: `src/lib/admin/adminAlert.ts`. At most one per kind per
  Korean day, silent 23:00-08:00 KST (kept, then sent by the 08:40 or 15:00 job).
  The text is a fixed sentence plus an admin address, never customer data.
- A new, changed or removed job in `vercel.json` also needs its line (name, time, what it
  does) in `src/lib/admin/automationJobs.ts`; a test compares the two.
- The repository is public: the site writes nothing to GitHub
  (`tests/lib/ops/noOutsideReports.test.ts`).
- Error reports lose e-mail addresses, long numbers, tokens, birth dates, cookies and
  query strings before they leave the site: `src/lib/ops/cleanErrorReport.ts`.
