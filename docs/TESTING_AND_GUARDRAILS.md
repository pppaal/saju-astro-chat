# Testing And Guardrails

Last audited: 2026-12-06 (engine release gate, external four-pillar cross-check)

## Status

The `src/lib/destiny-matrix` engine was removed in the early-June 2026
restructure. Earlier versions of this doc pointed at destiny QA scripts and
paths that no longer exist. This doc describes the checks and CI gates that are
verified against the current `package.json`, `.github/workflows/`, and
`vitest.config.ts`.

Note: `scripts/ops/qa-destiny-three-services.ts` and
`scripts/ops/qa-counselor-questions.ts` were **removed** in this cleanup. They
imported the deleted `src/lib/destiny-matrix` engine, so they could no longer
load or run, and they were not wired into any npm script or CI workflow.

## Required Local Checks

Run from repo root before opening a PR:

```bash
npm run lint
npm run lint:mojibake
npm run typecheck
npm test
```

`npm run check:all` runs exactly that bundle (`lint && lint:mojibake &&
typecheck && test`). The PR `quick-checks` job also rejects any newly added
`console.log`/`console.debug` outside `src/lib/logger/` and `scripts/` — use the
structured logger instead.

For destiny/report changes, also run the release gate (below).

## Destiny Release Gate

`npm run ops:destiny:release` is the destiny release gate. It runs:

```
npm run typecheck && npm run test:destiny:release
```

`test:destiny:release` pins real values on the real Swiss Ephemeris (engine audit
F10/F11, stage E16), not counts on the mocked one:

```
vitest run tests/golden/ real.node \
  tests/lib/report/integratedReport.real.test.ts \
  tests/lib/report/integratedReport.render.test.ts \
  tests/lib/calendar-engine/buildCalendar.determinism.test.ts \
  tests/lib/astrology/real-ephemeris-correctness.test.ts \
  tests/lib/report/tallyCrossRows.test.ts \
  tests/lib/astrology/eclipses.test.ts \
  tests/lib/astrology/foundation/eclipses.test.ts \
  tests/lib/astrology/foundation/astroBugfixes.regression.test.ts \
  tests/lib/saju/pillars.externalCrossCheck.test.ts
```

- `tests/golden/` — the engine golden set (`engine-golden.json`, written by
  `npm run golden:build` from independent references only: astronomy-engine,
  KASI-checked 節 instants, the JDN day pillar under 子初換日, cited classical
  tables). Saju pillars and 대운, derived saju (relations, shinsal, 화기격국, 용신
  invariants), astrology positions, angles, cusps and houses, timing (profection,
  solar arc, returns, planetary hours, VoC, sect, ZR), calendar cross invariants
  and report cross rows. `goldenMarkers.guard.test.ts` keeps expected-failure,
  skip and known-defect markers out of `tests/golden` and checks that this script
  still lists the real-ephemeris suites and the cross-check.
- `*.real.node.test.ts` — real-ephemeris astrology and calendar checks
  (planetary day by real sunrise, sect by Sun altitude, VoC, outer-planet
  milestones, solar arc, transit formatter).
- `integratedReport.real.test.ts` / `integratedReport.render.test.ts` — the
  production report path (`buildReportContext` → `natalToReportData` /
  `buildCrossRows`) with exact pillars, planet signs and houses, ASC/MC and the
  cross-row tones for a sample chart and the reference charts, and the rendered
  report.
- `buildCalendar.determinism.test.ts` — the calendar cell digest on the real
  ephemeris, with an injected `now`, and a check that it does not depend on the
  server clock.
- `real-ephemeris-correctness.test.ts` — planet longitudes against
  astronomy-engine within 0.02°.
- `tallyCrossRows.test.ts`, `eclipses.test.ts`, `foundation/eclipses.test.ts` and
  `astroBugfixes.regression.test.ts` — the remaining real-ephemeris files whose
  names do not end in `.real.node`.
- `pillars.externalCrossCheck.test.ts` — all four pillars against an independent
  implementation, lunar-javascript 1.7.8 (`EightChar.setSect(1)`, 子初換日), fed our
  conventions: year and month from the UT instant against the 節 instant, day and
  hour from local mean solar time, a missing longitude replaced by the zone
  reference point (transcribed from tzdata `zone1970.tab` in the test, not read
  from the engine). Named audit cases (late 子, KDT/Madrid/Kashgar day boundary,
  立春, KMT/LMT era, DST gap and overlap) must match exactly; a seeded sample
  (mulberry32, seed 20261206) must have no unexplained mismatch. The only allowed
  exceptions are sub-minute input-resolution cases — within 120 s of a 節, or mean
  solar time within 60 s of an odd hour where the engine's whole-minute rounding
  takes the other side — and they must stay under 2% of the sample.
  `XCHECK_SCALE=10` runs the 10× sample (nightly or manual).

Real-ephemeris files run under `@vitest-environment node` with
`vi.unmock('swisseph')` and `vi.unmock('@/lib/astrology/foundation/ephe')`, and
wrap their blocks in `describeRealEphemeris` (`tests/helpers/realEphemeris.ts`).
Without native swisseph they skip on a developer machine but **fail** in CI
(`CI=true`), in `test:destiny:release`, or with `REQUIRE_SWISSEPH=1`. CI jobs that
run tests build and load native swisseph right after `npm ci` ("Build and verify
native swisseph" step) and fail when it does not load.

The gate does **not** run the old `qa-destiny-three-services.ts` script (it was
removed, see Status). This gate is enforced in CI on every non-draft PR (the
`destiny-release-gate` job in `pr-checks.yml` and the `Destiny release gate` step
in `ci.yml`).

## Destiny Quality Gate

`npm run ops:destiny:gate:quick` and `npm run ops:destiny:gate` run
`scripts/ops/destiny-quality-gate.mjs`. Because the destiny-matrix engine was
removed, this script now only runs **mojibake-lint + typecheck**. Its former
golden/consistency suites imported the deleted engine and could no longer load,
so they were intentionally dropped rather than pointed at missing modules. The
`--quick` and `--full` flags are currently equivalent in effect.

`npm run ops:destiny:nightly` chains a full Vitest shard with the full gate
(`test:nightly:shard` + `ops:destiny:gate`).

## Determinism Golden Tests

Astronomical determinism is locked by golden suites that pin exact outputs. The
independent-reference set lives in `tests/golden/` and runs in the release gate
(above); the older suites below pin engine output:

- `tests/lib/saju/determinism-golden.test.ts` — pins year/month/day/time
  pillars, day master, and daeun start age/direction against
  `@/lib/saju/saju` (`calculateSajuData`).
- `tests/lib/astrology/foundation/determinism-golden.test.ts` — pins
  astrology foundation output.

Additional locked-value coverage lives in
`tests/lib/saju/saju-singlesource.daeun.test.ts`,
`tests/lib/saju/edge-cases.test.ts` (day-boundary / midnight transitions) and
`tests/lib/saju/doctrine-dayBoundary.test.ts` (the 子初換日 day boundary at 23:00
mean solar time, swept minute by minute).

These run as part of `npm test` (the full Vitest suite). Separately,
`npm run test:ephemeris-golden` (`scripts/ephemeris-golden.mts`) checks the real
Swiss Ephemeris outside Vitest against the independent astro charts in
`tests/golden/engine-golden.json` (planets, node, ASC/MC, cusps, houses and
retrograde flags, with the golden tolerances). It is enforced in the
`pr-checks.yml` `build-check` job.

## Recurrence Guards (source-level invariants)

These source-scanning tests make recurring bug _classes_ impossible to reintroduce
silently — they fail CI when a structural invariant is violated, rather than
catching one instance at a time:

- `tests/route-protection-guard.test.ts` — every mutating (`POST/PUT/PATCH/DELETE`)
  API route must go through `withApiMiddleware` or be an explicit, justified entry
  in the `HANDROLLED` allow-list (which must still carry a real protection token).
  There is no global edge `middleware.ts`, so protection is opt-in per route; this
  guard stops a new route shipping with no CSRF/auth/rate-limit.
- `tests/determinism-guard.test.ts` — bans argless `new Date()` / `Date.now()` in
  the engine dirs (`src/lib/{saju,astrology,calendar-engine}`); only injected-now
  (`= new Date()` / `?? new Date()`) and explicitly listed cache/persistence
  bookkeeping are allowed. Enforces the CLAUDE.md Determinism invariant.
- `tests/llm-cost-policy-guard.test.ts` — routes may not pick a model directly;
  model/cap/continuation come from `src/lib/config/llm-policy.ts`.
- `tests/paid-routes-money-guards.test.ts` — money-path charge/refund invariants.
- `tests/config/engineTraceIncludes.test.ts` + `scripts/verify-engine-traces.mjs` —
  every server route that reaches the Swiss Ephemeris engine must be covered by an
  `outputFileTracingIncludes` key in `next.config.ts` (`ENGINE_TRACE_ROUTES`, written
  without an `/app` prefix so it matches under Turbopack _and_ webpack). The test walks
  the source import graph; the script runs right after `next build` (`build`,
  `vercel-build`) and fails the build when a route's `.nft.json` trace uses swisseph
  but lacks `swisseph.node` or `public/ephe/*.se1`. In 2026-12 the old `/app/...` keys
  matched nothing under Turbopack, the native addon was left out of every function,
  and the calendar, life-flow, integrated and year reports failed only on deploy.

When a fix lands for a duplicated/opt-in class, prefer adding (or extending) a
guard here so the _class_ closes, not just the instance.

## CI Gates

### `ci.yml` (push to main, PRs)

Single `build-and-test` job: native swisseph build and load check, token-encryption
verify, `check:env`, `lint`,
`lint:mojibake`, `typecheck`, `ops:typecheck:gate`, `ops:destiny:gate:quick`,
`ops:destiny:release`, `test:destiny-map` (critical smoke), `test:a11y`,
coverage upload + threshold check (read from `vitest.config.ts`), `build`, SSR
placeholder + mojibake smoke against a running server, bundle-size check, and an
E2E API run (`test:e2e:api`).

### `pr-checks.yml` (PRs)

- `quick-checks`: conventional-commit title, large-file warning, console-log
  block, ESLint on changed files, API-audit drift warning (non-blocking).
- `test-matrix`: `unit` (`npm test`) and `integration` (`npm run test:integration`
  against a Postgres service).
- `test-matrix`, `build-check`, `destiny-release-gate` and `coverage` build and load
  native swisseph right after `npm ci` ("Build and verify native swisseph"), so the
  real-ephemeris suites run instead of failing on a missing module.
- `build-check`: `typecheck`, `test:ephemeris-golden`, `ops:typecheck:gate`,
  `ops:destiny:gate:quick`, `build`, SSR placeholder gate, bundle-size budget.
- `destiny-release-gate`: `npm run ops:destiny:release`.
- `security-check`: `npm audit` (moderate/high, non-blocking), `audit:unused`
  (knip), changed-file secret scan.
- `coverage`: `test:coverage` + PR comment.

### `security.yml` (PRs, weekly, manual)

Production-only `npm audit` (fails on critical) plus a secret scan.

### `e2e-browser.yml` (PRs, push to main, manual)

Builds and runs the public smoke suite via Playwright
(`playwright.ci.config.ts e2e/public-pages-smoke.spec.ts`) across `chromium`
and `mobile-chrome`.

### `performance-tests.yml` (PRs touching `src/**`, weekly, manual)

k6 load suites (`basic`/`stress`/`spike`/`realistic`).

### `accessibility.yml` (PRs touching components/app, daily, manual)

`npm run test:a11y` (axe-core).

### `destiny-nightly.yml` (nightly, manual)

Three-shard full Vitest run (`test:nightly:shard`) with per-shard failure
analysis (`scripts/ops/analyze-vitest-json.mjs`), a `Destiny Gate Nightly` job
running `ops:destiny:gate`, and an aggregated summary that buckets failures by
category and top files.

## Coverage Floors

Coverage thresholds are enforced **only** on `npm run test:coverage`
(`vitest.config.ts`, gated on `npm_lifecycle_event === 'test:coverage'`). Current
global floors: lines 61, statements 61, branches 77, functions 85. Per-path
floors: `src/lib/auth/**`, `src/lib/credits/**`, `src/lib/payments/**`,
`src/lib/security/**`, and `src/app/api/**` (50/45/50). CI reads these same
values from `vitest.config.ts` so the gate never drifts from the config.

## Other Real Test/QA Scripts

These exist and run:

- `npm run test`, `test:fast`, `test:coverage`, `test:a11y`, `test:integration`
- `npm run test:e2e:browser`, `test:e2e:smoke:public`, `test:e2e:critical`,
  and the per-flow `test:e2e:*` Playwright specs
- `npm run test:tarot*` (incl. `test:tarot:question-golden`,
  `test:tarot:fallback-quality`, `test:tarot:interpret-quality`)
- `npm run test:destiny-map` (destiny-map API/sanitize/calendar smoke)
- `npm run test:ephemeris-golden`
- `npm run qa:tarot:engine`, `qa:tarot:full`, `qa:counselor-calendar:report`
- `npm run eval:strategy:batch`, `eval:deterministic:batch`, `eval:tarot:export`
- `scripts/ops/qa-counselor-questions.ts` — **removed** (imported the removed
  destiny-matrix engine); was not wired to any npm script.

## Failure Triage Order

1. typecheck / build failures in touched files
2. determinism golden failures (`determinism-golden.test.ts`, ephemeris golden)
3. destiny release gate (`ops:destiny:release`) failures
4. unit/integration suite failures (`npm test`, `test:integration`)
5. public smoke / E2E failures
6. nightly full-suite failures — triage by the nightly analyzer's category
   buckets before treating as release blockers

## Checks Against the Live Site

They must not count as visits: set the cookie `dp_no_count=1` for the site before the first page
(the same mark as the button "이 기기는 방문 수에서 빼기" on `/admin/visitors`). Browsers steered by
Playwright are left out without it.
