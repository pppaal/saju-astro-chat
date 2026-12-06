# Engine split: Prisma, data and caches

Base: origin/main `14c367f` (live, same `prisma/`, `src/lib/cache`, `persistence.ts` and `src/lib/db` as
`/home/user/hotfix-wt`). PR #1704 HEAD `856593c`. Read-only analysis. Neither checkout was modified, and
nothing was committed.

## Bottom line

1. **The engine PR needs no schema change and no migration.** Keep `prisma/` byte-identical to main.
   The only _semantic_ change in #1704's schema is two nullable revenue columns on `BonusCreditPurchase`.
   Those are money changes, so the hard rule excludes them.
2. **Every DB field the #1704 engine and its callers read or write already exists on main.** These are the
   birth fields and flag on `UserProfile`/`SavedPerson` and the two cache tables. `birthCityUnknown` is
   derived (no coordinates means unknown), not stored.
3. **Watch for a hidden migration.** #1704's `scripts/prisma-schema-verify.js` runs in `vercel-build`. It
   would `ALTER TABLE "BonusCreditPurchase" ADD COLUMN …` in production even without the migration file.
   Do not copy that hunk or `tests/database/migration-idempotency.test.ts`.
4. **Cache invalidation is required, and it is all code (version constants).** No DB work is needed. Seven
   stores hold engine output. On main, three keys are hard-coded strings that will **not** change unless
   the engine PR takes #1704's versioned key code: `saju:v2`, `natal:v2`, `counselor:ctx:*:v13`.
5. **For the 子 fixes, go past #1704's numbers:** `SAJU_ENGINE_VERSION` 5 → **6** and
   `CALENDAR_ENGINE_VERSION` `'v18'` → **`'v19'`**. `ENGINE_VERSION_TAG` (counselor context) then
   changes by itself. The natal chart, transit and hellenistic versions can stay at #1704's 3/3/2,
   because the 子 work does not touch astrology.

---

## 1. What #1704 changes under `prisma/`, and who needs it

Field-level diff (`tools/schema-fields.py`, which parses every model and enum and ignores whitespace and
comments):

```
BonusCreditPurchase removed: [] added: ['amountMinor Int?', 'currency String?']
models main 26 pr 26
```

`git diff -w` gives 47 changed lines out of 103 in the raw diff. The other 56 are alignment only.

| #   | Hunk                                                                                                                                                                              | Commit                                                                                                                                       | What it is                                 | Code that needs it                                                                                                                                                                                                                                                                                                                                                                                      | Engine PR?                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| P1  | Column re-alignment in `User`, `PushSubscription`, `UserProfile`, `SavedPerson`, `TarotReading`, `CalendarBuildCache`, `NatalContextCache`, `CreditTransaction` (about 40 lines)  | `48a07b0` chore(prisma): prisma format (D32)                                                                                                 | Cosmetic `prisma format`                   | None. No DDL                                                                                                                                                                                                                                                                                                                                                                                            | **No.** Pure noise; it would only cause merge conflicts later |
| P2  | Comments on `PushSubscription.locale`, `CounselorChatSession.locale`, `TarotReading.locale`: the "ko" default is legacy and writes go through `enabledLocale`                     | `0cb992b` feat(push) locale switch (L1-5)                                                                                                    | Documents the EN-only switch               | None. Comment only                                                                                                                                                                                                                                                                                                                                                                                      | **No.** The EN-only switch is not engine work                 |
| P3  | `CreditTransaction` header comment (backfill script deleted) and the index comment moved above `@@index`                                                                          | `f7b1a26` (scripts deleted), `48a07b0`                                                                                                       | Comment only                               | None                                                                                                                                                                                                                                                                                                                                                                                                    | **No**                                                        |
| P4  | `BonusCreditPurchase.amountMinor Int?`, `currency String?` + `prisma/migrations/20261005000000_purchase_actual_amount/migration.sql` (`ADD COLUMN IF NOT EXISTS` ×2, no backfill) | `2e3d35a` feat(payments) Stripe Tax and revenue from the actual amount paid; `c910027` made it idempotent and registered it in schema-verify | Real amount paid and currency per purchase | Writers: `src/app/api/webhook/stripe/route.ts:330`, `src/lib/credits/creditService.ts:488-543` (addBonusCredits, with a P2022 fallback). Readers: `src/app/api/admin/revenue/route.ts:30-55`, `src/lib/payments/{money,stripeFees}.ts`. Guards: `scripts/prisma-schema-verify.js` (REQUIRED_SCHEMA entry), `tests/database/migration-idempotency.test.ts:156` (`it.each(['amountMinor','currency',…])`) | **No: money (hard rule).** Ships with #1704's money work      |

No engine file references P4: `grep -rn amountMinor` hits only the money files, the verify script and
tests listed above. Under the engine dirs, `src/lib/calendar-engine/persistence.ts` is the only file that
imports `@/lib/db/prisma`.

## 2. Does the engine PR need any schema or migration change? No.

### DB fields the #1704 engine and its callers read or write: all on main

| Model.field                                                                                   | Used by (#1704)                                                                                                         | On main since                                                               |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `NatalContextCache.{birthKey @unique, engineSignature, data Json, builtAt}`                   | `calendar-engine/persistence.ts:107-125` (natal context, permanent)                                                     | already on main (`persistence.ts:81-95`)                                    |
| `CalendarBuildCache.{birthKey, monthKey, data Json, builtAt, @@unique([birthKey, monthKey])}` | `persistence.ts:153-235` (month cells `YYYY-MM:<opts>` and focus day `day:YYYY-MM-DD:<opts>`)                           | already on main                                                             |
| `UserProfile.birthTimeUnknown Boolean?`                                                       | `app/calendar/loadTierData.ts:273`, `api/cron/keyday-push/route.ts:50` (new select there), integrated report, counselor | migration `20260709000000_birth_time_unknown_flag`                          |
| `SavedPerson.birthTimeUnknown Boolean?`                                                       | compat person picker                                                                                                    | same migration                                                              |
| `UserProfile.{birthCity, latitude, longitude, tzId}`                                          | `loadTierData.ts:275-278`, keyday push, the `resolveBirthTimezone` callers                                              | `20260604000000_add_userprofile_coords` (lat/lon); `birthCity`/`tzId` older |
| `UserProfile.{birthDate, birthTime, gender}`                                                  | everywhere                                                                                                              | original                                                                    |

Values that look like new fields but are **not columns** (no migration needed):

- `birthCityUnknown` / `cityUnknown`: derived from the coordinates being absent or invalid
  (`(main)/integrated-report/page.tsx:92` `!hasValidCoords`, `loadTierData.ts:213` `!hasCoords`).
- "Time unknown" on legacy rows: `birthTimeUnknown = NULL` falls back to the `'00:00'` heuristic in
  `saju/birthTimeAnchor` (the convention already documented in main's schema comment). No backfill.
- Engine versions: folded into cache keys and `NatalContextCache.engineSignature` (an existing `String`).
- New shapes inside `NatalContextCache.data` / `CalendarBuildCache.data` (`sect: null`, `crossParents`,
  `detail.clockStart/clockEnd/centerUtc`, a longer `daeun` list): these are JSON. Old rows are never read,
  because `CALENDAR_ENGINE_VERSION` is part of the hashed `birthKey` (`persistence.ts:44-61`) and the read
  also checks `engineSignature`. `NatalContext.input` holds no `Date` (`context/build.ts:85-94`), so the
  JSON round trip is lossless.

Evidence that main's Prisma client is enough: the engine-split trial compiled the #1704 engine to
**0 tsc errors** against main's generated client (`interface-breaks.md`, `try/tsc-step8.txt`).

### What the engine PR must leave out (the DB side)

- `prisma/schema.prisma`, `prisma/migrations/20261005000000_purchase_actual_amount/` (P1–P4).
- The REQUIRED_SCHEMA hunk in `scripts/prisma-schema-verify.js` (#1704 lines 363-377). That script runs
  in `vercel-build` after `prisma migrate deploy`. For every listed column that is missing, it runs the
  `ALTER TABLE` unconditionally (`prisma-schema-verify.js:445-470`). Copying the hunk would add the
  revenue columns to production with no migration file. That is a stealth money migration.
- `tests/database/migration-idempotency.test.ts`. It asserts that `amountMinor`/`currency` are
  registered in schema-verify, so without P4 it fails.
- The `enabledLocale` hunks in `api/counselor/{chat-history,session/save}/route.ts` and
  `lib/counselor/ensureSessionRecord.ts`. These are the EN-only switch, not the engine.

With `prisma/` unchanged, `prisma migrate deploy` in `vercel-build` is a no-op for the engine PR, and a
rollback needs no DB step.

### If a column is ever forced later

Use the repo convention: an additive nullable `ADD COLUMN IF NOT EXISTS`, no default backfill, a matching
REQUIRED_SCHEMA entry in `prisma-schema-verify.js`, and a separate PR. Nothing in this engine work needs
one. For example, an engine stamp on persisted snapshots can go inside the existing JSON
(`CounselorChatSession.meta.engineVersion`).

---

## 3. Caches: what must change so the old engine's results are not served

### Inventory and required versions

| Store (TTL)                                          | Written by (main file:line)                                                          | Main key today                                      | #1704                                                            | **Engine PR**                          | Why                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redis `saju:` (30 d, `CACHE_TTL.NATAL_CHART`)        | `/api/saju` `route.ts:112-113` via `CacheKeys.saju` (`lib/cache/redis-cache.ts:325`) | **hard-coded `saju:v2`**                            | `saju:v${SAJU_ENGINE_VERSION}` = v5, plus `:tu` for time unknown | **v6** (`saju/constants.ts:197` 5 → 6) | Natal pillars change: E1–E14, **子初換日** (day pillar and hour stem for births between 23:00 and 24:00 solar time) and the ST-2 day boundary. Needs #1704's `CacheKeys` hunk; without it, old results are served for up to 30 days |
| Redis `natal:` (30 d)                                | `/api/astrology` `route.ts:96-97`; `lib/astrology/cached.ts:23-24`                   | **hard-coded `natal:v2`** (`redis-cache.ts:380`)    | `natal:v${NATAL_CHART_CACHE_VERSION}` = v3                       | **v3** (keep)                          | E8 RFC 5545 instant resolver. Main's v2 entries must not be read. The 子 work does not touch astrology                                                                                                                              |
| Redis `ephe:transit:` (30 d)                         | `calendar-engine/ephe-cache.ts:49`                                                   | hard-coded `v2`                                     | `v${TRANSIT_CHART_CACHE_VERSION}` = v3                           | **v3** (keep)                          | E5/F2 `isoToJD` treats a `Z` suffix as an absolute instant. Comes with the engine dir                                                                                                                                               |
| Redis `hellenistic:` (30 d)                          | `destiny/astroFacts.ts:279`                                                          | hard-coded `v1`                                     | `v${HELLENISTIC_CACHE_VERSION}` = v2                             | **v2** (keep)                          | E13 sect by solar altitude, ZR L3/L4                                                                                                                                                                                                |
| Redis `counselor:ctx:stable` (30 d) / `:daily` (1 d) | `destiny/counselorContextCache.ts:89-90`                                             | **hard-coded `v13`**                                | `v14:${ENGINE_VERSION_TAG}:…` = `v14:s5.cv18.n3.t3.h2`           | **`v14:s6.cv19.n3.t3.h2`** (automatic) | Bakes saju and astro judgments into the counselor prompt. #1704's file in the engine dir carries the tag; it also needs `cache/engineVersions.ts`                                                                                   |
| DB `NatalContextCache` (permanent; swept)            | `calendar-engine/persistence.ts` (main: `CALENDAR_ENGINE_VERSION = 'v7'` at `:49`)   | birthKey hash includes `v7`; `engineSignature='v7'` | `'v18'` (constant moved to `cache/engineVersions.ts:125`)        | **`'v19'`**                            | 子 changes natal pillars, so `NatalContext.saju` changes                                                                                                                                                                            |
| DB `CalendarBuildCache` (90 d by `builtAt`)          | same file (month rows and `day:` focus rows)                                         | birthKey includes `v7`                              | `'v18'`                                                          | **`'v19'`** (same constant)            | 子 changes the daily 시진 stems in `saju-hour` and the natal-dependent cells                                                                                                                                                        |

`ENGINE_VERSION_TAG` (`engineVersions.ts:155`) is built from `s{SAJU}.c{CAL}.n{NATAL}.t{TRANSIT}.h{HELL}`,
so bumping SAJU and CAL is enough to invalidate the counselor context.
`src/lib/db/dataRetention.ts:20` imports `CALENDAR_ENGINE_VERSION` from `calendar-engine/persistence`.
#1704 re-exports it there, so the sweep works unchanged.

### Why bump past #1704's numbers, not just take them

- s5/cv18 describe #1704's engine, which still has ST-1/ST-2. The engine PR changes outputs beyond that,
  so by the repo's own rule ("bump when the output for the same input changes",
  `src/lib/cache/CACHE_VERSIONING.md`) it needs s6/cv19.
- There is a defensive reason too. `vercel-build` runs against whatever `DATABASE_URL`/Upstash the
  environment has. If #1704's Vercel **preview** deployments used the production DB or Redis, then
  `saju:v5`, `counselor:ctx:*:v14:s5.cv18…` and `v18` NatalContextCache/CalendarBuildCache rows built by
  the pre-子 engine may already be in the production stores. New numbers can never collide with them.
  (Nothing in the repo documents preview env scoping. See the ops checks in section 4.)
- N/T/H stay at 3/3/2. They are above main's 2/2/1, so main's entries are dead, and any #1704-preview
  entries were computed by identical astrology code. **Condition:** if the engine PR changes anything in
  `astrology/**`, `natalToJD`/`isoToJD` or `astroFacts` relative to #1704 beyond the re-export adapters,
  bump the matching constant too.

### Code the engine PR must carry for this (all logic, no UI)

1. `src/lib/cache/engineVersions.ts` (new leaf module). Set `CALENDAR_ENGINE_VERSION = 'v19'` and add a
   history line for "v19: 子初換日 + day boundary in the mean-solar frame (ST-1/ST-2)".
2. `src/lib/saju/constants.ts`: `SAJU_ENGINE_VERSION = 6`, with a history line.
3. **Only the `CacheKeys` hunk** of #1704's `src/lib/cache/redis-cache.ts`: `saju:v${SAJU_ENGINE_VERSION}`,
   `natal:v${NATAL_CHART_CACHE_VERSION}`, and the default tz from `CALCULATION_STANDARDS` (the same value,
   so the key is unchanged). Leave out the circuit breaker and `upstashTransport` hunks; they are infra.
   It compiles: the trial took this hunk alone.
4. #1704's `calendar-engine/{persistence,ephe-cache}.ts`, `destiny/{astroFacts,counselorContextCache}.ts`.
   They sit inside the engine dirs being copied and already read the constants.
5. #1704's `/api/saju` route (already in the interface-breaks minimal set). It adds the `:tu` key segment
   and re-selects `daeWoon.current` on every request (SAJU-8). Without it, cached v6 values would show a
   `current` frozen for 30 days.
6. Tests that pin the key string: `tests/lib/cache/redis-cache.test.ts:78`,
   `redis-cache-mock.test.ts:66` (`'saju:v5:…'`), `redis-cache-edge-cases.test.ts:447`. Change them to
   `saju:v${SAJU_ENGINE_VERSION}:`. Other version-aware tests to re-run: `tests/lib/calendar-engine/persistence.test.ts`,
   `tests/lib/destiny/counselorContextCache.test.ts`, `tests/lib/db/dataRetention.test.ts`,
   `tests/app/api/cron/keyday-push/birthKeyParity.test.ts`.
7. Suggested guard (cheap): a unit test that `SAJU_ENGINE_VERSION >= 6` and
   `Number(CALENDAR_ENGINE_VERSION.slice(1)) >= 19`. When #1704 is later rebased onto main, a conflict
   resolved toward #1704's `engineVersions.ts` would silently _lower_ the versions back to keys that
   pre-子 results may occupy. The guard turns that into a red build.

### Optional hardening (no schema change)

`NatalContextCache` rows are permanent. A future saju-only change that bumps `SAJU_ENGINE_VERSION` but
forgets `CALENDAR_ENGINE_VERSION` would keep serving old natal pillars on the calendar forever, because the
calendar key folds in only the calendar version. Option: fold `ENGINE_VERSION_TAG` into `birthKeyFor` and
store it as `engineSignature`, with the `dataRetention` sweep comparing against the same value. The column
is already a `String`, and since everything goes cold once in this PR anyway, it costs nothing extra now.
Otherwise, document "bump both" (it is already in the `engineVersions.ts` comments).

### Stores that need no action

| Store                                                                                                                                                        | Why                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1 in-process cache in `redis-cache.ts` (≤5 min), `inFlightBuilds` in `counselorContextCache`, the in-process LRUs in `collectSajuFacts`/`collectAstroFacts` | Per instance. A deploy starts new instances                                                                                                              |
| Next.js / CDN                                                                                                                                                | No `revalidate`, `unstable_cache` or cacheable `Cache-Control` on engine routes or pages (grepped `src/app`). `public/push-sw.js` caches only `/offline` |
| Anthropic prompt cache (compat `cachedUserContext`)                                                                                                          | Keyed by content. New engine text means a new prefix                                                                                                     |
| Unused `CacheKeys` (`destiny:v1`, `grade:v1`, `cal:v1`, `dayCross:dd:v1`, `cal-ai*:v1`, `yearly:v6`, `compat:v1`, `transit:v1`)                              | No caller on main or #1704. `CacheInvalidationPatterns.sajuByBirthDate` is `saju:v*:…`, so profile edits still clear the new keys                        |

### Must NOT be touched (money-adjacent, or already-paid answers)

- `compatTurnResultKey`, `compatReplayResultKey` (`api/compatibility/counselor/route.ts:753-770`) and
  `counselorTurnResultKey` (`api/counselor/realtime/route.ts:509-520`). These hold LLM answers already
  charged for. Replay must return the same paid answer. They are part of the idempotency path, so leave
  them as they are.
- Tarot daily/draw/share keys, social, rate-limit, Stripe event log, `RequestIdempotencyLog`.

### Historical snapshots: keep, not invalidated

| Data                                                                                                          | Behaviour after deploy                                                                                                                                                                                                                                                                                    | Decision                                                                       |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `CounselorChatSession.meta` (compat `person1Saju`/`person2Saju`/`person*Astro`)                               | A resumed past compat chat shows the old chart in `CompatChartModal` (`compatibility/counselor/page.tsx:267-270`, no refetch while a snapshot exists, `:452`). The compat route ignores client charts and recomputes from the birth seeds (`route.ts:374-375`, `:549`), so new answers use the new engine | Keep (display only). Optional: refetch when the snapshot lacks an engine stamp |
| `CounselorChatSession.messages` / `summary` / `keyTopics`                                                     | Old assistant turns may cite the old day or hour pillar. In practice that is only for births between 23:00 and 24:00 solar time (about 2% in KR per the audit)                                                                                                                                            | Keep. This is the user's history                                               |
| `SharedResult.resultData`                                                                                     | Shared cards keep what they showed                                                                                                                                                                                                                                                                        | Keep                                                                           |
| Client `sessionStorage` `destinyChartData_*` (`lib/cache/chartDataCache.ts`, 1 h; key = date, time, lat, lon) | The counselor side panel may show the old chart for up to 1 h in an open tab. The counselor context itself is server-built and new                                                                                                                                                                        | Accept, or (optional, logic only) add the engine version to `CACHE_KEY_PREFIX` |
| Client `localStorage` pending compat draft (`lib/chat/pendingChat.ts`, 2 h)                                   | Same, display only                                                                                                                                                                                                                                                                                        | Accept                                                                         |

---

## 4. Deploy, rollback and cleanup

- **Cold start.** After deploy, each birth rebuilds once: Redis saju/natal/ctx keys, the natal context
  and the month cells (about 0.3 s per month build, per `persistence.ts`). The transit and hellenistic
  caches stay warm, because their versions do not change.
- **Sweep.** The daily `reset-credits` cron (15:00 UTC) calls `sweepDataRetention`. It deletes
  `NatalContextCache` rows whose `engineSignature ≠ 'v19'` (the old `v7` rows plus any preview `v18`
  rows), in batches of up to 100k per run. That job is unchanged and is not money logic. Old
  `CalendarBuildCache` rows age out after 90 days.
- **Optional cleanup, no migration.** `birthKey` is a hash, so the version cannot be read from it.
  Rows with `builtAt` < deploy time are all old-version, because new-version rows are created after
  deploy. Once the rollback window has passed, a batched
  `DELETE FROM "CalendarBuildCache" WHERE "builtAt" < '<deploy ts>'` frees the space early. It is not
  needed for correctness. Old Redis keys expire within 30 days, and an explicit SCAN-DEL is not worth the
  Upstash command cost.
- **Rollback.** Main reads its own `saju:v2`/`natal:v2`/`v13`/`v7` keys. The Redis entries survive until
  their TTL and the `CalendarBuildCache` v7 rows for 90 days. After the first sweep the `v7`
  `NatalContextCache` rows are gone and are rebuilt fail-soft. With no schema change, rollback is
  instant.
- **Ops checks before merging** (they cannot be answered from the repo):
  1. Do Vercel Preview deployments use the production `DATABASE_URL` / `UPSTASH_REDIS_REST_*`? If yes,
     #1704 previews may have run `prisma migrate deploy` and already applied
     `20261005000000_purchase_actual_amount` to production. The columns are nullable and main's client
     never selects them, so that is harmless. Prisma documents that `migrate deploy` does not warn about
     an applied migration missing from the local folder, but confirm with `npx prisma migrate status`
     against production. The shared-store case is also why the versions above must exceed #1704's.
  2. Upstash memory headroom for up to 30 days of double saju/natal/ctx keys. It is normally small;
     check the dashboard if the plan is tight.

## 5. Checklist

- [ ] `prisma/` untouched; `scripts/prisma-schema-verify.js` and `tests/database/migration-idempotency.test.ts` not copied
- [ ] `cache/engineVersions.ts` added; `CALENDAR_ENGINE_VERSION='v19'`, `SAJU_ENGINE_VERSION=6`, both with history lines
- [ ] `redis-cache.ts`: `CacheKeys` hunk only (versioned `saju:` and `natal:`)
- [ ] `persistence.ts`, `ephe-cache.ts`, `astroFacts.ts`, `counselorContextCache.ts` from #1704 (engine dirs)
- [ ] `/api/saju` from #1704 (`:tu` key, per-request `daeWoon.current`)
- [ ] Key-string tests switched to the constant; version-floor guard test added
- [ ] Credit, payment, Stripe and idempotency caches and keys untouched

## Evidence

- `git diff origin/main...HEAD -- prisma/`. Field-level comparison:
  `python3 -I tools/schema-fields.py /home/user/hotfix-wt/prisma/schema.prisma /home/user/saju-astro-chat/prisma/schema.prisma`
  (script in this folder's `tools/`).
- Commits touching `prisma/`: `48a07b0`, `0cb992b`, `f7b1a26`, `2e3d35a`, `c910027`
  (`git log origin/main..HEAD -- prisma/`).
- Cache call sites on main: `grep -rnE "CacheKeys\.|cacheOrCalculate|cacheGet|cacheSet" src`, and the
  versioned-key templates in `src/lib/cache/redis-cache.ts`, `calendar-engine/ephe-cache.ts`,
  `destiny/astroFacts.ts` and `destiny/counselorContextCache.ts` (line numbers cited above).
- Auto-repair behaviour: `scripts/prisma-schema-verify.js:445-470` (#1704). Build order:
  `package.json:16` (`vercel-build` = `prisma migrate deploy && node scripts/prisma-schema-verify.js …`).
