# Verification plan: engine-only PR (live design kept)

Scope: a new PR from `origin/main` (14c367f) that carries #1704's engine (calculation, judgment, and what the
counselor, report and calendar receive) plus the 子初換日 fix (ST-1), the day-boundary fix (ST-2) and an
external cross-check test. The UI must look exactly as live. This plan says how to prove both halves, and
reports what was already measured today (2026-12-06) on scratch copies. Nothing in either checkout was
modified; nothing was committed.

Base dir for every path below: `/tmp/claude-0/-home-user-saju-astro-chat/b50c90e3-b035-55d9-ad18-d071314dea8b/scratchpad/v19/engine-split/`

## 0. What was measured today

| Check                                                                  | Result                                                                                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| External cross-check, 3,014 births, #1704 engine                       | 198 unexplained mismatches, all ST-1 (131) or ST-2 (67). Year and month: 0 failures (7 allowed term-minute cases)                                      |
| Same sample, #1704 engine + 子初換日 prototype                         | **0 unexplained mismatches**; 24 allowed sub-minute cases (0.8%)                                                                                       |
| Same sample, main engine                                               | 693 throws (every pre-1940 birth, ST-7), 246 year/month failures (21% of near-節 births it could compute, ST-3), 101 ST-1, 151 other day/hour failures |
| CI-size test (314 births) with vitest                                  | prototype passes in 1.1 s; #1704 fails as designed (16 ST-1, 14 ST-2, named case R_zi_1990)                                                            |
| lunar-javascript 1.7.3 vs 1.7.8 on 3,014 births                        | identical (0 rows differ)                                                                                                                              |
| #1704 engine suites (saju, golden, calendar-engine, destiny) on a copy | 161 files, 3,605 tests, all pass (57 s)                                                                                                                |
| Same + compatibility + report, with the prototype                      | 210 files, 4,164 tests: 29 fail, every one a golden or oracle that encodes the old 子 rule (list in 3.7)                                               |
| Counselor context, main vs #1704, 4 demo births                        | changes in every case: wrong daily ten-gods fixed (5/8 rows), LA day master 壬→辛, time-unknown fake hour pillar removed; details in section 4         |
| main production build with the dummy env                               | builds in 49 s; calendar, Life, report, preview, counselor and zodiac pages all render with no database (section 1.3)                                  |
| Capture determinism: main vs main, two runs, 13 states (390 px, EN)    | **0 differing pixels, identical DOM skeletons and text on all 13**, so "0 px" is a usable pass criterion                                               |

---

## 1. (a) Proof that the UI is unchanged

Three layers. The static gate is the cheapest and the strongest; the pixel runs confirm it at runtime.

### 1.1 Static gate (before any build)

`ui-probe/ui-freeze-gate.sh` (draft) runs `git diff --name-only origin/main...HEAD` and fails on:

- any `*.css`, `*.scss`, `tailwind.config.*`, `postcss.config.*`, `next.config.*`, `public/**`, `src/i18n/locales/**` change;
- any change under `src/components/**`, `src/app/**/*.tsx`, `src/hooks/**`, `src/contexts/**` outside a 15-file
  logic-only allowlist (the caller edits in `interface-breaks.md` S1–S13: `IntegratedReport.tsx` null-sect guard,
  `toHourCrossings.ts`, `toUser.ts`, `loadTierData.ts`, `assembleTiers.ts`, `useCounselorData.ts`, the report page and
  context builder, the compat pages, helpers and form hook).

For the allowlisted `.tsx` files it prints every added or removed line containing `className`, `style=`, a JSX tag,
`aria-` or `data-`, and a reviewer signs each one off. Expected: only the two `sect === null` guards in
`IntegratedReport.tsx` (`:922`, `:1427` on main).

Also diff the **label format** of the one rewritten label: `toHourCrossings.ts` must print the hour window exactly as
main does today (`${clockStart}–${clockEnd} (${nameEn})` vs main's `windowEn`). Check it in the text diff (1.5).

### 1.2 Builds and servers

Use two scratch trees, never the checkouts:

```bash
# main (done today): git archive origin/main | tar -x -C ui-probe/main ; cp -al /home/user/hotfix-wt/node_modules ui-probe/main/
# engine branch: same, from the PR branch, with its own `npm ci` (new devDeps: lunar-javascript, astronomy-engine)
export DATABASE_URL=postgresql://u:p@127.0.0.1:5432/db NEXTAUTH_SECRET=local-build-only-not-a-secret-000000 \
       TOKEN_ENCRYPTION_KEY=localbuildonlykey0123456789abcdef NEXT_TELEMETRY_DISABLED=1
NEXTAUTH_URL=http://localhost:3201 npm run build && NEXTAUTH_URL=http://localhost:3201 npx next start -p 3201   # main
NEXTAUTH_URL=http://localhost:3202 npm run build && NEXTAUTH_URL=http://localhost:3202 npx next start -p 3202   # engine
```

Run both servers **at the same time, on the same day**. Calendar month, "today", the counselor's daily block and the
current 대운 all read the server clock, which cannot be frozen without faketime. Capture each page pair back to back.
No Redis means in-memory caches; the DB caches (`natalContextCache`, `calendarBuildCache`) fail and fall back to a
fresh build (`persistence.ts:77-100` catches and logs), so neither server serves stale engine output.

### 1.3 Page and state matrix (all reachable without a database)

Demo births as query strings (the calendar, Life and report pages all read `parseBirthOverride`: `date, time, tu,
lat, lng, tz, gender`):

- **A** Seoul, known: `date=1990-05-15&time=14:30&lat=37.5665&lng=126.978&tz=Asia/Seoul&gender=female`
- **B** LA, city skipped: `date=1990-06-15&time=14:30&tz=America/Los_Angeles&gender=female`
- **C** Seoul, time unknown: `date=1992-03-08&tu=1&lat=37.5665&lng=126.978&tz=Asia/Seoul&gender=male`
- **D** Seoul, 23:59 (子): `date=1990-12-31&time=23:59&lat=37.5665&lng=126.978&tz=Asia/Seoul&gender=male`

| State                                      | URL / how                                                                                                                                    | Data without a DB                                      | Tier |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---- |
| Home                                       | `/`                                                                                                                                          | static                                                 | 1    |
| Pricing                                    | `/pricing`                                                                                                                                   | `pricing.ts` (unchanged)                               | 1    |
| Tarot                                      | `/tarot`, `/tarot/cards`                                                                                                                     | static first screen                                    | 1    |
| Free hub, fortune                          | `/free`, `/fortune`                                                                                                                          | static; fortune uses the unchanged daily 일진 function | 1    |
| Compat landing, free form, counselor shell | `/compatibility`, `/compatibility/free`, `/compatibility/counselor`                                                                          | logged-out shells                                      | 1    |
| Birth gates                                | `/calendar`, `/destiny`, `/integrated-report` with no query                                                                                  | gate only                                              | 1    |
| Sign-in                                    | `/auth/signin`                                                                                                                               | static                                                 | 1    |
| Calendar month + today's day               | `/calendar?A` (also B, C, D)                                                                                                                 | query override; verified 200, 239 KB, 1.9 s            | 2    |
| Calendar other day                         | same page, click day 15 in the grid (client calls `/api/calendar/day?...&day=`)                                                              | anonymous override path                                | 2    |
| Calendar preview                           | `/calendar/preview`                                                                                                                          | fixed sample birth 1995-02-09 in the page              | 2    |
| Destiny / Life                             | `/destiny?A`, `/destiny?C`                                                                                                                   | query override                                         | 2    |
| Integrated report                          | `/integrated-report?A` (also B, C, D)                                                                                                        | query override                                         | 2    |
| Zodiac pair                                | `/compatibility/zodiac/aries-libra`                                                                                                          | static params; compat dir changes (CS-4)               | 2    |
| Counselor with birth from URL              | `/destiny-counselor?birthDate=1990-05-15&birthTime=14:30&gender=female&latitude=37.5665&longitude=126.978&tz=Asia/Seoul`                     | sidebar comes from `/api/saju` (anonymous)             | 2    |
| Counselor with saved birth info            | `/destiny-counselor`, with `localStorage['destinypal:birthInfo:v1']` set by an init script                                                   | same                                                   | 2    |
| Compat free report                         | fill both people and submit on `/compatibility/free` (calls `/api/saju` ×2, `/api/astrology` ×2, `/api/compatibility/report`, all anonymous) | selectors pinned once on main                          | 2    |

Every state is shot at 390×844 and 1280×800, in `en` and `ko` (main is bilingual: `?lang=` plus the `locale` cookie;
the engine PR must not bring the EN-only switch). That is 29 states × 4 = 116 shots per build.

Not reachable without a DB, and not needed: sending a counselor message (login plus credits), `/r/[token]`,
`/shared/[id]`, `/profile`, admin. What the paid counselor receives is covered by section 4 instead. Optional
logged-in shells: mint an Auth.js session cookie with the dummy secret (`encode` from `next-auth/jwt`, salt
`authjs.session-token`); expect DB-backed widgets to show their error state identically on both builds.

### 1.4 Capture protocol (`ui-probe/shoot.mjs`, working against main today)

- Fresh browser context per shot; `deviceScaleFactor: 1`; `reducedMotion: 'reduce'`; `timezoneId: Asia/Seoul`.
- An init script seeds `Math.random` and sets `destinypal-consent=denied` so the cookie banner does not cover content.
- `page.clock.setFixedTime('2026-12-06T03:00:00Z')` freezes the browser `Date` while timers keep running. A first
  attempt with `clock.install` plus a strict `networkidle` wait never settled on the home page.
- `waitUntil: 'load'`, then `networkidle` capped at `IDLE_MS` (default 5 s; Next prefetches keep the network busy), then inject
  `animation:none; transition:none; caret-color:transparent`, wait for `document.fonts.ready` and 2.5 s.
- Per shot it saves a full-page PNG, `innerText`, a DOM skeleton (tag, sorted classes, child structure, text replaced
  by its length) and failed or 5xx requests.

### 1.5 Diff method (`ui-probe/pixeldiff.mjs`)

1. **Noise floor**: main vs main, two runs. Measured today on 13 states (7 tier-1, 6 tier-2; 390 px, EN): 0 px,
   identical skeletons and text on every one (`ui-probe/out/noise/report.json`). Any page that is not 0 px later gets
   a documented mask.
2. **Tier 1**: main vs engine must be **0 differing pixels** (exact RGBA, pngjs; no threshold) and identical skeletons.
3. **Tier 2**:
   - the DOM skeleton must be identical once runs of identical siblings are collapsed (a list can lose or gain items:
     fewer shinsal chips is expected);
   - no request may fail that did not fail on main;
   - every `innerText` line that changed must be on the expected list in 1.6;
   - the pixel diff is reported with 32-px cells and a red overlay, so a reviewer can check that changes sit inside
     engine-fed text boxes and the reflow they cause.
4. Repeat on the PR branch after each rebase; keep `report.json` as the PR artifact.

### 1.6 Differences that are expected (engine-derived only)

- **A (Seoul known)**: shinsal list (SI-10: fewer chips, 삼재/도화 no longer on almost every chart), yongsin wording and
  the added 忌/仇 elements, strength labels (5-step scale), geokguk name, 방합 rows, 대운 timeline closed at the last
  pillar (`93~102`), daily ten-god labels (LLM-2), day grades, scores, best/avoid days and "why this day" lines (E11,
  SYN-1…3), Life milestone dates (AST-02), report cross-row tallies (E6).
- **B (LA, city skipped)**: almost every engine value. The day master changes (ST-4: 壬子 → 辛亥 for this birth), and
  with the S3/S5 caller ports the place-dependent astrology is computed at the zone point or masked.
- **C (time unknown)**: the hour pillar becomes "unknown", fake hour relations, profection and ASC lines disappear,
  and the sect label is hidden instead of reading "night" (ST-9, AST-11).
- **D (23:59)**: day and hour pillars become 辛未/戊子 instead of 庚午/丙子 (ST-1), and everything derived from them.

Must **not** differ on any page: layout, spacing, colours, fonts, icons, static copy, navigation, CTAs, prices, the
language toggle and the KO rendering.

**Decision for the owner (label vocabulary).** Some engine-owned EN strings change wording, not just value. Examples:
shinsal EN names ("Hwagae" becomes "Floral Canopy"), the geokguk label ("Seven Killings structure" becomes "Pyeongwan
(Indirect-officer) structure", while the pillar rows still say "Seven Killings"), and the 12-stage format. Users will
read these as copy changes. Accept them, or keep main's label maps through an adapter. The audit already flagged the
geokguk naming split as #1704-only.

---

## 2. (b) Proof that the engine is correct

### 2.1 Test suites to carry from #1704

| Carry                                                                                                                                                                                                                                                    | Why                                                                                   | Notes                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `tests/golden/*` (`saju.golden`, `sajuDerived.golden`, `astro.golden.node`, `cross.golden`, `goldenMarkers.guard`, `engine-golden.json`) + `scripts/golden/build-engine-golden.mts`                                                                      | independent goldens (astronomy-engine for astronomy)                                  | re-pin G09 and G11 (3.7); regenerate `engine-golden.json` with `npm run golden:build`         |
| `tests/lib/saju/**`                                                                                                                                                                                                                                      | 子, day boundary, 節 frame, tz history, KASI table cross-check, determinism, doc-sync | 9 files need re-pins or oracle rewrites (3.7)                                                 |
| `tests/lib/astrology/**` incl. `real-ephemeris-correctness`, `foundation/*.real.node`, `eclipses`, `astroBugfixes.regression`                                                                                                                            | real Swiss Ephemeris pins                                                             |                                                                                               |
| `tests/lib/calendar-engine/**` incl. `buildCalendar.determinism` (real-ephemeris digest), `rangeInvariance`, `*now-injection.determinism`, `periodPillars`, `extractors/saju-hour.{solar,dst}`                                                           | determinism, range invariance, calendar vs natal parity                               | rewrite the saju-hour oracles to call `calculateSajuData` instead of re-deriving the old rule |
| `tests/lib/destiny/**` (`counselorCalendarParity`, `currentDaeunParity`, `counselorContext.iljinSibsin`, `counselorPlaceMask.real.node`, `counselorTodayTransits.real.node`, `astroAnchorParity`, `counselorTimelineClosed`, `sajuFacts.timeUnknown`, …) | what the paid counselor receives                                                      | `enNoHangul` and `langPurity` must also pass in KO, since main stays bilingual                |
| `tests/lib/compatibility/**` incl. `compatPlaceMask.real.node`                                                                                                                                                                                           | compat facts                                                                          |                                                                                               |
| `tests/lib/report/{integratedReport.real,natalCross.real,crossRows.houseEvidence.real,tallyCrossRows}`                                                                                                                                                   | report judgment                                                                       | `integratedReport.render` only against main's component                                       |
| `scripts/ephemeris-golden.mts` (#1704 version, compared with astronomy-engine) + devDep `astronomy-engine@2.1.19`                                                                                                                                        | main's version is a self-snapshot at lat/lon 0                                        |                                                                                               |
| `tests/helpers/realEphemeris.ts` + CI swisseph build/verify step + `REQUIRE_SWISSEPH=1`                                                                                                                                                                  | a missing native module fails instead of silently skipping                            | main's `ci.yml` has no swisseph step                                                          |
| **New**: `tests/lib/saju/pillars.externalCrossCheck.test.ts` + `tests/helpers/pillarCrossCheck.ts`                                                                                                                                                       | section 3                                                                             |                                                                                               |

Leave out: `tests/lib/calendar-view/**`, `tests/lib/card/**`, `tests/app/home/**`, the v9 component tests and e2e
specs, and `lifeCrossCheck.parity` (all v9 only). Keep main's tests for main's adapters and for the restored derivers
(`monthSummary`, `dayDeepRead`, `dayStrength`).

### 2.2 Release gate for the engine PR

#1704's `test:destiny:release` list minus `tests/lib/card/`, `tests/lib/report/lifeCrossCheck.parity.test.ts` and
`tests/lib/calendar-view/lifetimeViewModel.test.ts`, plus the external cross-check. Run it with `REQUIRE_SWISSEPH=1`
under `ops:destiny:release` (typecheck first) in `ci.yml` and `pr-checks.yml`. Nightly: the same with `XCHECK_SCALE=10`.

Full local sequence: `npm run typecheck` (0 errors) · `npm run lint` · `npm run lint:mojibake` ·
`npx vitest run tests/golden tests/lib/saju tests/lib/astrology tests/lib/calendar-engine tests/lib/destiny tests/lib/compatibility tests/lib/report`
(about 1 min on this machine) · `REQUIRE_SWISSEPH=1 npm run test:destiny:release` · `npm run test:ephemeris-golden` ·
`npm test` · `npm run build` · `ui-freeze-gate.sh` · section 1 shots.

### 2.3 Cache invalidation checks (otherwise the new engine is invisible)

- Redis keys: main hard-codes `saju:v2` and `natal:v2` (`redis-cache.ts:325`, `:380`). Bring the versioned `CacheKeys`
  hunk and assert in a unit test that both keys contain `SAJU_ENGINE_VERSION` and `NATAL_CHART_CACHE_VERSION`.
- DB caches are keyed by `CALENDAR_ENGINE_VERSION`: main `'v7'`, #1704 `'v18'`. Bump to `'v19'` with the 子 fix (hourly
  signals change), and bump `SAJU_ENGINE_VERSION` to 6.
- The counselor context keys fold in `ENGINE_VERSION_TAG` (#1704). Check that main's 30-day stable entries can no
  longer be hit.

### 2.4 Audit re-runs: every live-only finding should disappear

Scripts are in `../v18/engine-audit/work/<area>/`. Point each at the engine branch tree and compare with the main
numbers.

| Finding                                      | Re-run                                                                      | main today                                         | Engine branch must show                             |
| -------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| ST-3 節 instant                              | external cross-check, J set                                                 | 242 of 1,129 near-節 births wrong year/month       | 0 failures (term-minute cases allowed)              |
| ST-7 1900–1939                               | external cross-check                                                        | 693 of 3,014 throw                                 | 0 throws                                            |
| ST-4 Seoul longitude abroad                  | `saju-time/bulk.mjs` with `casesS`/`casesU` through the callers; ctx case B | LA 171/250 wrong day pillar; context day master 壬 | 0 wrong; 辛. Needs the S3/S4/S5/S7 caller ports     |
| ST-5 tz history, DST gaps                    | named cases R_gap_1961, R_gap_sp_2018, R_overlap_ny_2015                    | 2 wrong (1961, São Paulo)                          | exact                                               |
| ST-9 / LLM-3 / AST-11 time-unknown masking   | `llm/dumpCtx*.ts` (section 4, case C)                                       | fake 戊午 hour, 午午刑, profection                 | "unknown (three-pillar reading)", no hour relations |
| LLM-2 daily ten-gods                         | ctx case A                                                                  | 5 of 8 rows wrong                                  | all 8 standard                                      |
| AST-03 `Z` in ISO strings                    | `astro/isoZ.ts`, `astro-verify2/shift9h.ts` on every caller                 | −9 h Seoul / +8 h LA                               | 0 h. Not visible in the counselor dumps (4.1)       |
| AST-04 profection                            | `astro-verify2/prof.py`, `prof2.py`                                         | about half wrong in some years                     | whole-sign                                          |
| SI-10 shinsal frequency                      | `saju-interp/shinsalCount.ts`                                               | 삼재 on every chart, 도화/천라지망 about 80%       | in line with the tables                             |
| SYN-3 day-reason sign                        | `synthesis/reason.ts`, `synthesis-review2/reason2.ts`                       | 46.5% opposite sign                                | about 0. Needs the S9 sign gate                     |
| AST-02 milestones                            | `astro/dumpMainMilestones.ts` vs `ref_timing.py`                            | months to a year off                               | within seconds                                      |
| AST-08 Castor/Pollux, AST-06 planetary hours | `fixedStars.catalogue.real.node`, `astro/phours.ts` vs `ref_phours.cjs`     | 30° / up to 2 h off                                | exact                                               |

---

## 3. (c) External cross-check test

### 3.1 Library

- **lunar-javascript** (6tail): MIT, zero dependencies, 512 KB unpacked, its own 節氣 astronomy (not Swiss Ephemeris,
  not our KASI table). Installable here: `npm view` shows 1.7.8, published 2026-11-06 (a month old). Pin
  `"lunar-javascript": "1.7.8"` as an exact devDependency. 1.7.3 (the audit's version) gives identical output on all
  3,014 births.
- School control: `EightChar.setSect(1)` is 子初換日. The 23:00–23:59 day pillar is the next day
  (`getDayGanIndexExact`). `setSect(2)` is 夜子時 (day stays). The hour stem always uses the next-day index after
  23:00 (`_computeTime` uses `dayGanIndexExact`), so both sects give 戊子 for 1990-12-31 23:59 and differ only on the
  day. Verified in `lunar.js` (`_computeDay`, `_computeTime`, `EightChar.getDay`).
- No TypeScript types ship. Tests are not type-checked (`tsconfig` includes `src/**` and `**/*.d.ts`). The helper uses
  `createRequire`; add `tests/types/lunar-javascript.d.ts` only for editor support.

### 3.2 How the reference is fed (our conventions, applied to the library's input)

| Pillar          | Our convention                                                                    | What lunar-javascript gets                                                                            |
| --------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| year, month     | absolute birth instant vs the 節 instant (OD-1)                                   | the UT instant as a **UTC+8 wall clock** (its 節氣 are in Beijing time)                               |
| day, hour       | local **mean** solar time = UT + longitude × 4 min, no equation of time; 子初換日 | that solar time as the wall clock, `setSect(1)`                                                       |
| no longitude    | zone reference point (OD-2)                                                       | zone1970.tab coordinates **transcribed in the test**, not read from the engine (Asia/Seoul = 126.978) |
| wall clock → UT | IANA tzdata, RFC 5545 "compatible" (gap: forward, overlap: earlier)               | its own `Intl` resolver                                                                               |

The only common-mode dependency is tzdata/ICU. Korean KMT/DST history is pinned separately by named cases.

### 3.3 Sample (seeded mulberry32, 20261206; `tests/helpers/pillarCrossCheck.ts`)

- **U**: 100 uniform instants 1901–2049, 12 cities (Seoul, Busan, Tokyo, Shanghai, Kashgar on Beijing time, Mumbai,
  London, Madrid, New York, LA, São Paulo, Sydney); 20% with the longitude omitted (zone reference).
- **J**: 150 within ±60 min of a 節, with the 節 instant from lunar-javascript's own table.
- **Z1**: 25 with mean solar time 23:00–01:00 (ST-1).
- **Z2**: 25 with clock time 23:00–01:00 where solar time lags the clock by more than 60 min (Korean DST summers
  1948–51, 55–60, 87–88; Madrid summer; Kashgar; London/LA summer) (ST-2).
- **R**: 14 named audit cases, compared exactly with no exceptions: ST-1 ×4, ST-2 ×3, ST-3 ×2, ST-7 ×2, ST-5 ×3. The
  expected values are pinned in the helper and re-derived from the library each run.

Total 314 for CI (the "300" is U+J+Z1+Z2). `XCHECK_SCALE=10` gives 3,014 for nightly.

### 3.4 Allowed exceptions (input resolution, not rules)

An exception is allowed only if the engine's answer **is** the reference answer for an input moved by less than
its resolution:

- **term-minute**: year or month differs, the birth is within 120 s of the library's 節 instant, and the reference at
  X ± 60/120 s equals the engine. Both tables are minute-level; the measured maximum gap is 86 s.
- **shichen-rounding**: day or hour differs, solar time is within 60 s of an odd hour (23:00 included), and the
  reference at LMT ± 60 s equals the engine. The engine rounds the longitude correction to whole minutes. Dropping
  that rounding would remove these but move about 0.6% of hour pillars; it is not recommended in this PR.
- Cap: allowed exceptions must stay under 2% of the sample. Anything else fails, with a cause label: ST-1 late-子,
  ST-2 civil-vs-solar day, year-month, day-hour.

### 3.5 Results (prototype in `xcheck/`)

| Engine           | Sample | All four equal          | Unexplained (cause)                                     | Allowed                  |
| ---------------- | ------ | ----------------------- | ------------------------------------------------------- | ------------------------ |
| main             | 314    | 180 of 245 computed     | 69 throws, 30 year-month, 15 ST-1, 1 ST-2, 18 other     | 3                        |
| #1704            | 314    | 279                     | **35: ST-1 19, ST-2 16**                                | 0                        |
| #1704 + 子初換日 | 314    | **314**                 | **0**                                                   | 0                        |
| main             | 3,014  | 1,801 of 2,321 computed | 693 throws, 246 year-month, 101 ST-1, 4 ST-2, 151 other | 28                       |
| #1704            | 3,014  | 2,795                   | **198: ST-1 131, ST-2 67**                              | 22 (15 rounding, 7 term) |
| #1704 + 子初換日 | 3,014  | 2,991                   | **0**                                                   | 24 (17 rounding, 7 term) |

Details for #1704 on 3,014:

- **U set** (uniform, 12 cities): 3.0% of births wrong (ST-1 2.4%, ST-2 0.6%). The audit's Seoul-only figure is 1.9%.
- **ST-2 has two forms**:
  - west of the zone meridian or in DST (Korea 1987–88, Madrid, Kashgar): the clock passes midnight while solar time
    is still 22:xx;
  - **east** of it: Tokyo or Sydney, clock 23:41–24:00 = solar 00:0x of the next day.
    #1704's `doctrine-dayBoundary` test pins the civil day for the east case. Both schools say next day.
- **main** fails for other reasons too: it throws before 1940, shifts the 節 comparison, and uses the LMT date.

Runtime: engine 0.4–0.7 ms per birth; reference plus classification about 0.7 ms per birth. As a vitest test:
**1.1 s wall at CI size, 5.3 s at nightly size.** It fits in normal `npm test`.

### 3.6 Files

- `xcheck/ci-draft/tests/helpers/pillarCrossCheck.ts`: sample, reference, classifier. Drop-in for the PR.
- `xcheck/ci-draft/tests/lib/saju/pillars.externalCrossCheck.test.ts`: two tests (named cases exact; sample with no
  unexplained mismatch, allowed under 2%).
- `xcheck/{gen-births.mjs, run-engine.ts, compare.mjs}`: offline version with per-cause tallies, used for the tables
  above. Outputs: `xcheck/out/cmp-{300,3000}.json`, `out/ci-draft-runs.txt`.

### 3.7 The 子初換日 fix the test expects (prototype: `xcheck/fix-prototype.patch`, 87 lines)

- `saju/timezone.ts`: new `meanSolarWallMs(instant, lon, tz)` and `ziChuSajuDate(instant, lon, tz)`, the date of
  (mean solar time + 60 min). They live in the same SSOT file as the hour correction.
- `saju/saju.ts`: the day pillar comes from `ziChuSajuDate(birthDateTime, longitude, timezone)` instead of the civil
  Y/M/D. The hour stem then follows from that day (五鼠遁) unchanged. The civil date stays for 만 나이 and the
  solar-term lookup.
- `calendar-engine/extractors/saju-hour.ts`: each segment's stem comes from `ziChuSajuDate(segment.startUtc)`.
  Result: calendar 時柱 = natal 時柱 for any instant. The DST-day parity property test (calendar vs
  `calculateSajuData`) passes with both files patched.
- Not changed: daily 일진 for calendar cells, the counselor DAILY block, social/fortune (civil-day uses, correct).

Blast radius with both files patched: 29 failing tests in 11 files, all re-pins or oracle rewrites. New values, all
equal to lunar-javascript sect 1:

| Test                                   | Case                                                                                                 | Old                             | New                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------- |
| golden G09 (lon, noLon)                | 1990-12-31 23:59 Seoul                                                                               | 庚午/丙子                       | 辛未/戊子                                                     |
| golden G11 (lon, noLon)                | 1957-11-15 23:15 Seoul (KMT)                                                                         | 辛卯/戊子                       | 壬辰/庚子                                                     |
| determinism-golden                     | 1988-12-01 23:45 Seoul; 1990-12-31 23:59                                                             | 庚寅/丙子; 庚午/丙子            | 辛卯/戊子; 辛未/戊子                                          |
| doctrine-dayBoundary (5)               | Tokyo 1995-03-10 23:50 lon 139.69; Tokyo 2010-12-31 23:50 zone; "east of meridian"; 1990-12-31 23:59 | 庚子/丙子; 乙卯/丙子; civil day | 辛丑/戊子; 丙辰/戊子; next day                                |
| saju-time-bugs.regression              | 1990-05-15 23:40 Seoul                                                                               | 庚辰 day                        | 辛巳 day                                                      |
| oneSolarPath                           | 1961-12-20 23:40 Seoul                                                                               | 庚子 hour                       | 壬子 hour (day 戊子)                                          |
| edge-cases A2, birthTimeAnchor         | 23:59:59 and anchor-independence cases                                                               | civil day                       | 子初換日 day                                                  |
| sweep-cardinality                      | a civil day swept by the minute                                                                      | 12 hour pillars                 | 13 (sweep a saju day 23:00–23:00 instead)                     |
| saju-hour.solar (3)                    | 2030-04-19 23:40                                                                                     | 甲子                            | 丙子; rewrite the property oracle to call `calculateSajuData` |
| saju-hour.dst (8 "every clock minute") | test-local oracle with the old rule                                                                  |                                 | rewrite the oracle; the parity property already passes        |
| rangeInvariance                        | 11-02 late 子 piece id                                                                               | `子.戊.late`                    | next-day stem                                                 |

Also: CONVENTIONS §1 and `docs/SOLAR_TIME_CONVENTION.md` text (the doc already claims 정통 자평 / 子初換日);
`SAJU_ENGINE_VERSION` 5→6 (#1704 value, then +1); `CALENDAR_ENGINE_VERSION` v18→v19. The `buildCalendar` digest did not
move in the prototype (the late-子 piece is 28 min a day with split weight), but re-check it after the real change.

---

## 4. (d) Counselor context: what changes for paid answers

Method: `ctxdiff/dumpCtx.ts` calls `ensureCounselorContext` and `buildDestinyCounselorPrompt` in three engine copies
(`xcheck/eng/{main,pr,fix}`; fix = #1704 + 子 prototype). Each case uses the request body that version's **client**
sends; main's client fills Seoul coordinates when the city is skipped. EN, date 2026-12-06, sources saju+astro. Dumps:
`ctxdiff/out/<engine>.<case>.en.txt`.

| Case                                    | main → #1704 (changed lines) | What the LLM now reads differently                                                                                                                                                                                                                                                                                          | #1704 → 子 fix                                                                                                                                             |
| --------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A Seoul, known (1990-05-15 14:30 F)     | 27 of 120                    | DAILY ten-gods: 5 of 8 rows were wrong on main (甲寅 "Direct Wealth" → Indirect Wealth, 丙辰 → Seven Killings/Indirect Resource, 丁巳 branch → Seven Killings, 戊午 → Indirect Resource, 庚申 → Companion); shinsal 13 → 11 (Dohwa gone); yongsin adds foe/rival; 巳午未 방합 added; geokguk relabelled; 대운 closed at 102 | identical                                                                                                                                                  |
| B LA, city skipped (1990-06-15 14:30 F) | 124 of 127                   | day master **壬 → 辛** (main used Seoul's longitude), every ten-god, yongsin Metal → Water, geokguk, ASC Cancer → Libra and all houses, solar return, profection lord, DAILY                                                                                                                                                | identical                                                                                                                                                  |
| C Seoul, time unknown (1992-03-08)      | 42 of 110                    | fake hour 戊午 → "unknown (three-pillar reading)"; fake 未-午 union, 癸-戊 combine, 午午刑 with 대운/세운 removed; strength weak → balanced; yongsin Earth → Metal; geokguk "Mu-gye Fire-transformation" → Siksin; transit-to-ASC line and profection removed                                                               | identical                                                                                                                                                  |
| D Seoul, 23:59 (1990-12-31)             | 26 of 115                    | same pillars 庚午/丙子 on both (ST-1 is in both); shinsal (Dohwa ×4, Gwimun) gone; yongsin Fire → Earth                                                                                                                                                                                                                     | 73 lines: day master **庚 → 辛**, hour 丙子 → 戊子, strength, geokguk Sanggwan → Siksin, 子午 clashes → 子未 harm/resentment, every DAILY and luck ten-god |

System prompt: one line differs (stem romanisation rule). Context sizes: stable 2.5–3.2k chars, daily 1.2–1.6k.

### 4.1 Findings from the dumps

1. **The S4 caller port is required for astrology, not only saju.** `ctxdiff/out/pr.B2_*`: #1704's engine fed main's
   client body (Seoul coordinates + LA zone). The saju side comes out right, because the 60° sanity bound throws the
   Seoul longitude away (warning logged). The houses, ASC and MC are still computed for Seoul's sky and marked
   reliable.
2. **#1704's counselor page never sends `birthCityUnknown`.** It fills zone-reference coordinates instead
   (`useCounselorData.ts:253-258`), so the context says `birthCityUnknown: false` and ships zone-point houses. The
   LLM-3 city masking never activates in the counselor. Decide in the engine PR: send the flag when the city is empty
   (logic-only).
3. **AST-03 does not show in the counselor context.** Main's `isoToJD` bug reads the intended UTC noon as local noon.
   That is exactly #1704's deliberate anchor (`counselorDayAnchor`), so transit lines match line for line in A–D. Its
   customer impact sits in other callers that pass ISO `Z` strings; re-run `isoZ.ts` per caller (2.4).
4. #1704-only vocabulary split, confirmed in A: "geokguk: Pyeongwan (Indirect-officer) structure" next to pillar rows
   that say "Seven Killings". Same decision as 1.6.

---

## 5. Risks and open items

- Server time cannot be frozen. Run both builds the same day, or add an injectable "now" override for preview only
  (not in this PR).
- tzdata is common-mode for engine and reference. Node 22 ships tzdata 2026e. Pre-1970 merged zones (Oslo,
  Stockholm, Amsterdam) are known tzdata losses (audit ST-13).
- The engine-only branch is only as good as its caller ports: S3/S4/S5/S7/S9 decide whether ST-4, ST-9, AST-11 and
  SYN-3 actually reach customers. The section 4 dumps and the 2.4 table must be re-run on the real branch, not on
  #1704.
- Owner decisions: the label vocabulary (1.6), and whether to add the counselor `birthCityUnknown` flag (4.1).
- Never touched here: `src/lib/credits`, `payments`, `stripe`, `api/idempotency`, the Stripe webhook, `pricing.ts`.

## 6. Artifacts

- `verify-plan.md` (this file)
- `ui-probe/{ui-freeze-gate.sh, shoot.mjs, pixeldiff.mjs}` (shoot takes `SHOOT_VIEWPORTS`, `SHOOT_LOCALES`, `IDLE_MS`; about 8 s per shot, so the full 116-shot matrix takes about 15 min per build), `ui-probe/main-build.log`, `ui-probe/out/main-run{1,2}/`, `ui-probe/out/noise/report.json`, `ui-probe/noise.log`
- `xcheck/{gen-births.mjs, run-engine.ts, compare.mjs, fix-prototype.patch, births-300.json, births-3000.json, births-repin.json}`, `xcheck/out/*`, `xcheck/ci-draft/tests/**`
- `ctxdiff/{dumpCtx.ts, cases.json, cases-b2.json}`, `ctxdiff/out/*.txt`
