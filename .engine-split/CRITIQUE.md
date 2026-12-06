# Critique of PLAN.md (engine-only PR on origin/main)

`SP` = `/tmp/claude-0/-home-user-saju-astro-chat/b50c90e3-b035-55d9-ad18-d071314dea8b/scratchpad/v19/engine-split`.
Evidence lives in `SP/critique/`. Neither checkout was modified. Nothing was committed.

## How this was checked

- **File set.** I built the plan's exact file set in a fresh scratch tree, `SP/critique/wt`. It was made with `git archive origin/main` plus a private git repo whose alternates point at the project objects, so no checkout or `.git` was touched. The script is `SP/critique/apply-step1.sh`. It applies 1.1 and 1.2, `adapters-engine.patch`, and the three main edits (E1, E2 and the partial E5) from `callers-and-deps.patch`.
- **Type check.** I ran `tsc --noEmit` on that tree. The log is `SP/critique/tsc-plan-step3.txt`.
- **Tests.** I approximated step 4 by taking every `engine-test` manifest entry minus the plan's exclusions. I ran the step-4 suites (`SP/critique/vitest-step4.json`), then the rest of the test tree (`SP/critique/vitest-rest.json`, 12,944 tests). The list of failing files is `SP/critique/failing.txt`.
- **子 rule.** I wrote an independent reference, `SP/critique/zi/ref.mjs`:
  - Intl wall clock to UT, RFC 5545 "compatible".
  - **Exact** LMT = UT + lon × 240 s.
  - lunar-javascript 1.7.8 `EightChar.setSect(1)`, with year and month read at UT + 8 h.

  I ran 34 births through it, the prototype engine (`xcheck/eng/fix`) and #1704 (`xcheck/eng/pr`). The cases cover Seoul KST, KDT and KMT, the 1961 gap, Busan, Tokyo with and without longitude, Beijing, Shanghai, Kashgar (including China DST 1988), Madrid CEST, London BST, the New York overlap, New York EDT, LA PDT, Sydney AEDT and AEST, the São Paulo gap, Mumbai, a 立春 day, and month end. Results are in `SP/critique/zi/{ref,ref2,out-fix,out-pr,out2-fix}.json`.

## Bottom line

The 子初換日 rule as written is right. It matches lunar-javascript sect 1 on 33 of 34 births; the one exception is a rounding case at the boundary minute (M3). #1704 matches only 13 of the first 27. Money stays untouched.

Several things stop the plan from running as written:

- It does not compile: 3 tsc errors.
- The golden step cannot work: the generator independently encodes the old rule.
- CI will go red: real-ephemeris tests fail when swisseph is missing; about 10 carried tests are tied to v9 or excluded files; main's own docs-drift test fails.
- One tests rename command is wrong.
- "The UI looks the same" is not true for text: 19 engine files that are copied whole carry copy or v9 commits.
- One natal surface, the daily push, is left on the old day rule.

---

## CRITICAL: breaks the build, CI, or the 子 deliverable

### C1. `npm run golden:build` will not move G09 or G11, so the golden suite goes red after the 子 change

`scripts/golden/build-engine-golden.mts` "imports no engine code". Its own reference rules are:

> 2. Day pillar: JDN of the **civil date** … 3. Hour pillar … 五鼠遁 from the **civil-day stem**

Those rules live in `dayPillar()` (line 209) and the hour reference at about line 255. The fixture labels G08 and G09 as `'civil day 00:01/23:59 (CONVENTIONS §1 golden)'`, lines 375 and 384.

`tests/golden/saju.golden.test.ts` reads its expected values from `engine-golden.json` (line 18), not from inline literals. So:

- the plan's "re-pin G09 and G11 in saju.golden.test.ts" edits the wrong place;
- "Review the diff: only the late-子 rows may change" will show **no** diff;
- the fixed engine will fail G09 (辛未/戊子 against the golden 庚午/丙子) and G11.

**Fix (step 6).**

- Edit the builder's references 2 and 3: saju day = the date of (UT + lon × 4 min + 60 min), and the hour stem comes from that day's stem.
- Rename the G08 and G09 labels and update the "current" Seoul table at lines 293–306 the same way.
- Then run `golden:build` and require that exactly the rows with LMT 23:00–24:00 (G09, G11 and any others) change.
- The builder uses exact fractional LMT (`X/60000 + lon*4`) while the engine rounds the correction to whole minutes (M3). Keep golden cases at least 2 minutes from any shichen boundary, or encode the engine's rounding on purpose.

### C2. The plan's file set has 3 type errors (tsc ≠ 0 at step 3)

From `SP/critique/tsc-plan-step3.txt`:

- `evidenceLadder.ts(31)`: TS2305, `SIBSIN_HANJA` is not exported by `@/lib/saju/sibsinLabels`. Section 1.2 keeps main's `sibsinLabels`, saying "SIBSIN_HANJA exists only for the v9 card". That is wrong: the engine's `evidenceLadder.ts:31,731` imports it.
- `assembleTiers.ts(539,547)`: TS2353, `topReasons` is not in `MonthSummaryInput`. The `monthSummary.ts` at `f32c64f^` replaced `topReasons: string[]` with `themes?: MonthTheme[]`.

With #1704's `sibsinLabels.ts` (17 additive lines) and **main's** `monthSummary.ts`, tsc gives **0 errors**. I checked this.

**Fix (1.2).**

- Take #1704's `sibsinLabels.ts`.
- Keep main's `monthSummary.ts`. The `f32c64f^` version also carries `4cd188d` ("fix(copy): EN … 총평 위계어") and new theme sentences. That contradicts O-1, which keeps main's month-summary sentences.
- If the 3fdfdaf/d2dc78b fixes are wanted, port d2dc78b's `themes` hunk into `assembleTiers` in the same step and put the month-summary text change on the G10 expected list.

The trial in `try/wt` compiled only because it used #1704's `sibsinLabels`, `lifePattern`, `personSeed`, `reconcile`, `sibsinRadar`, `tryThis` and the SEO files. So it does **not** prove the plan's file set compiles.

### C3. Real-ephemeris tests fail, not skip, in CI, and main's CI has no swisseph build/verify step

`tests/helpers/realEphemeris.ts` (carried) treats CI as required:

```
ephemerisRequired = CI==='true' || CI==='1' || REQUIRE_SWISSEPH==='1' || npm_lifecycle_event==='test:destiny:release'
```

When the native module does not load, those suites **fail**. R-13 ("real.node tests silently skip in CI") is wrong.

The plan puts these tests into `npm test` (the pr-checks unit job runs under CI) and into `test:destiny:release`, which runs in ci.yml's blocking "Destiny release gate". #1704 added "Build and verify native swisseph" (`node -e "require('swisseph')" || npm rebuild swisseph`) to ci.yml and pr-checks.yml for exactly this reason. The plan says ".github/workflows/\*: No change".

**Fix.** Port only those two workflow steps from #1704, or the first CI run decides whether a missing native module turns the PR red. Also add the devDependencies (`astronomy-engine`) in step 1, not step 7. Ten carried test files fail at import without it:

- `real-ephemeris-correctness`
- `*.real.node`
- `kasiSolarTerms.crosscheck`
- `sajuRoute.engine.route`
- `integratedReport.real`
- …

### C4. Carried tests that will stay red without hand edits; the step-4 "all green" gate cannot pass

My step-4 run had 49 failing files. Most are expected: imports that need retargeting, the missing dependency, the version pins. These are **not** covered by the plan and need explicit edits:

| Test                                                                                       | Why it fails on the split                                                                                                                                                                                       | Fix                                                                                                                          |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `tests/lib/compatibility/noSeoulBirthTzFallback.test.ts`                                   | Scans `src/lib/compatibility/invitePairing.ts` and `src/app/api/compatibility/share/invite/route.ts`. Both are excluded, so it gets ENOENT.                                                                     | Remove those two paths from the list.                                                                                        |
| `tests/golden/goldenMarkers.guard.test.ts`                                                 | Requires `tests/lib/card/`, `tests/lib/report/lifeCrossCheck.parity.test.ts` and `tests/lib/calendar-view/lifetimeViewModel.test.ts` in `test:destiny:release`. The plan's step 7 removes exactly these.        | Remove the three entries from the guard.                                                                                     |
| `tests/counselor-session-regression.test.ts` (manifest: engine-test)                       | #1704's version reads `src/components/birth/BirthInfoModal.tsx` (the v9 move). Main's version asserts `timezone: ${body.timezone`, which the taken counselor code changes to `${tz}`.                           | Hand-merge: main's modal and chat-area assertions plus #1704's `tz` assertions.                                              |
| `tests/app/api/cron/keyday-push/birthKeyParity.test.ts`                                    | Written for `withCronAuth`. Main keeps the inline Bearer check, so it returns 401.                                                                                                                              | Send `Authorization: Bearer ${CRON_SECRET}` and mock `rateLimit`.                                                            |
| `tests/app/integrated-report/page.now.test.tsx`                                            | Mocks a _named_ `ReferralInviteButton`. Main's page uses the default export.                                                                                                                                    | Mock `default`.                                                                                                              |
| `tests/app/calendar/assembleTiers.test.ts`                                                 | Asserts the payload trims (no `lifetime`, no `narrative`). The plan keeps them.                                                                                                                                 | Drop those cases.                                                                                                            |
| `tests/app/compatibility/counselor/CompatChartModal.test.tsx`                              | Asserts the 원진 row (6e760c2), which O-5 defers.                                                                                                                                                               | Drop that case.                                                                                                              |
| `tests/lib/destiny/counselorContextCache.test.ts`                                          | Checks that `CACHE_VERSIONING.md` contains `` `'${CALENDAR_ENGINE_VERSION}'` today `` and `` e.g. `${ENGINE_VERSION_TAG}` ``, **and** that `engineVersions.ts` contains `예: '${ENGINE_VERSION_TAG}'(현재 값)`. | Step 7 must update the `예:` comment to `s6.cv19.n3.t3.h2`, not only add history lines, and update the doc in the same step. |
| `tests/docs/docs-drift.test.ts` (**main's own**, unchanged)                                | `docs:sync:check` fails because `docs/reference/health-dashboard.md` changes from "테스트 파일 700+개" to "780+개" once about 80 test files are added.                                                          | Run `npm run docs:sync` in step 8.                                                                                           |
| `tests/app/calendar/parseBirthOverride.test.ts`, `tests/app/api/calendarDay.route.test.ts` | Import `@/lib/birth/storage` and `@/lib/calendar-view/dayViewModel`.                                                                                                                                            | Add these to the retarget table; drop the `{vm}` cases.                                                                      |

Caller-coupled tests can only pass after 5a–5d. These include `assembleLifetime*` (needs the exported `buildDecadeCross`), `assembleDayTier`, `loadTierData`, `compatibilityReport.route`, `route.sajuBlock`, `frontend-coverage.useCounselorData`, `SajuChart`, `astrology/route` and `zodiacPairPage`.

**Fix.**

- Make the step-4 gate "only the files on an expected-red list fail", using `SP/critique/failing.txt` as the starting list.
- Move the caller-coupled tests into the 5a–5d gates.
- Add the rows above to section 1.5.

### C5. The `tests/lib/Saju` rename command nests the directory

Main already has `tests/lib/saju/` (3 files) next to `tests/lib/Saju/` (54 files). So `git mv tests/lib/saju_tmp tests/lib/saju` moves the folder **into** the existing directory, producing `tests/lib/saju/saju_tmp/*`.

**Fix.** Run `git rm -r -q tests/lib/Saju && git checkout 856593c -- tests/lib/saju`, then delete the SEO tests (`ilganCompat`, `iljuProfile`, `sibsinProfile`). Keep `sibsinLabels.test.ts` now that #1704's `sibsinLabels` is taken. All 54 main files map to #1704 files except `index.test.ts`, which is deleted anyway.

---

## HIGH: silent UI or behaviour change, or inconsistent numbers

### H1. "The UI looks the same" fails on text: 19 engine files copied whole carry copy or v9 commits

R1 keeps main's version only when a file was touched _only_ by non-engine commits. These mixed files ship their copy and v9 changes into live tiers, the report and the counselor (categories from the manifest):

- `calendar-engine/derivers/evidenceLadder.ts`: 5d1095e UI wording, **64eac26 v9 structured rungs**, ed3f81c and 0e7d2cf ENG-COPY.
- `derivers/dayDomains.ts`: ed3f81c, 5d1095e.
- `derivers/dayActions.ts`: 5d1095e.
- `derivers/toneMeaning.ts`: 4cd188d.
- `derivers/signalI18n.ts`: d03bf87, **51d836d**.
- `derivers/lifetimeFlow.ts`: c56df8d.
- `derivers/lifetimePivots.ts`, `lifecycle/astroLifecycle.ts`: **5456f22**, v9 Life structure, the same commit used to justify keeping main's `lifePattern`.
- `data/saju-astro-mapping.ts`, `data/ganjiTransitNarrative.ts`, `extractors/astro-dignity.ts`, `minorSafe.ts`: edf442f.
- `extractors/saju-applied-pattern.ts`: 51d836d.
- `saju/yongsin.ts`: **694c9e3**.
- `destiny/counselorContext.ts`: c56df8d.

Two of these contradict the plan itself. O-5 says 51d836d and 694c9e3 are "deferred UI" while R1 ships their engine-file halves. O-1 says "keep main's copy".

**Fix.** Give the owner one explicit decision:

- **(a)** accept "copy inside engine files ships", and put the full list on the G10 expected-text list; or
- **(b)** hunk-revert those commits inside these files: 5d1095e, 4cd188d, 51d836d, 694c9e3, d03bf87, edf442f, c56df8d, ed3f81c, 0e7d2cf, 64eac26, 5456f22.

Default to (b) for 64eac26 and 5456f22, which are pure v9 payload. Default to (a) for EN polish only if the owner agrees.

### H2. The daily push keeps the old day rule, so it contradicts the chart after 子初換日

`src/lib/push/dailyFortuneMessage.ts:182` computes the natal day master as `computeDayPillarIndices(birth.year, birth.month, birth.day)`. That is the civil date. The cron (`api/cron/daily-fortune/route.ts`) selects only `profile.birthDate` and `tzId`.

After the fix, about 2–4% of births disagree with the chart on 일간, and so on 십신 and the 충/합 advice: those with LMT 23:00–24:00, plus the ST-2 group (KDT years, Madrid, Kashgar). The plan's "Unchanged: … fortune" overlooks that this is a _natal_ computation. It is the only out-of-band natal day computation in `src`; I grepped `computeDayPillarIndices(` and `calculateSajuData(`.

**Fix.** Select `birthTime`, `longitude` and `birthTimeUnknown` (all columns exist on `UserProfile`). When the time is known, use `sajuDayOfInstant(resolveBirthInstant(...), lon ?? defaultLongitudeFor(tz), tz)`; otherwise use the civil date. Add a parity test between the push's natal day and `calculateSajuData` for Seoul 1990-12-31 23:59 and KDT 1987-07-20 00:15.

### H3. The golden builder and CI both read `engine-golden.json` with no gate on what changes

This is related to C1. `scripts/ephemeris-golden.mts` (taken; pr-checks "Ephemeris golden" step) reads `tests/golden/engine-golden.json` astro charts. Regenerating the JSON for 子 must not touch the `astro.*` sections.

**Fix.** Diff-gate the regeneration: `git diff --stat tests/golden/engine-golden.json` must show only `saju.cases[*]` rows with LMT 23:00–24:00, plus `provenance.generatorCommit`.

---

## MEDIUM

### M1. `/api/saju` (taken whole) applies main's legacy `'00:00' ⇒ unknown` heuristic when the flag is absent

`isBirthTimeUnknown('00:00', undefined)` returns true. Main's `/api/saju` currently computes `00:00` as a known time. Main's clients send the anchored `'00:00'` for real midnight births **without** `birthTimeUnknown`, until 5b ports S4 and S7. They then get `time: null` and a noon-anchored chart. External API-token callers are hit the same way.

**Fix.** Either make every caller send an explicit boolean, and add a test "known 00:00 birth keeps its 時柱" per caller (free compat, compat counselor, `useCounselorData`), or treat `'00:00'` as known in `/api/saju` when the flag is absent.

### M2. Cold start after the bump

All of these are invalidated at once:

- Redis `saju:`, `natal:` and `counselor:ctx`
- DB `NatalContextCache` and `CalendarBuildCache`

Effects:

- **keyday-push.** The cron has `maxDuration = 60`, runs at 22:10 UTC and rebuilds every subscriber's month cells, so its first run can time out partway and skip pushes.
- **Rollback.** "Rollback is instant" is correct, but `dataRetention` deletes rows where `engineSignature ≠ current`, so after a sweep, rolling back is fully cold too.

**Fix.** Deploy just after the 22:10 UTC run. Optionally warm caches for active subscribers. Say "rollback = correct but cold" in the runbook note.

### M3. Correction rounding now flips the day pillar at the boundary minute

The engine computes LMT = floor(UT, minute) + round((lon − meridian) × 4) + offset. In Seoul, 23:32 KST is exact LMT 22:59:54.7:

|                         | Day / hour  |
| ----------------------- | ----------- |
| lunar-javascript sect 1 | 庚午 / 丁亥 |
| prototype               | 辛未 / 戊子 |

Evidence: `SP/critique/zi/ref2.json` and `out2-fix.json`. Before, this minute changed only the hour; now it also changes the day. It is consistent with "the same frame as the hour pillar", which is what the owner asked for, and the cross-check's `shichen-rounding` exception covers it. But no test pins it, so a refactor could flip it silently.

**Fix.**

- Pin two named cases: Seoul 1990-12-31 23:31 gives 庚午/丁亥 and 23:32 gives 辛未/戊子.
- Document in CONVENTIONS §1 that the correction is rounded to whole minutes, so the boundary minute takes the rounded side.
- Keep the golden and named cases at least 2 minutes from boundaries elsewhere.

### M4. Stale client and persisted copies of old pillars

- `src/lib/cache/chartDataCache.ts` is a sessionStorage cache with a 1 h TTL and a key without an engine version. The counselor UI keeps showing old pillars for open sessions. Fix: put `SAJU_ENGINE_VERSION` in `birthKey` (one line, no UI change).
- `CounselorChatSession.meta` persists `person1Saju`/`person2Saju` for past-compat restore. Restored sessions show old pillars in the modal while new answers use new ones. Fix: recompute on restore, or accept and document.

### M5. Preview deployments and version numbers (R-12)

If previews share production Redis/DB, any engine fix pushed **after** the s6/cv19 bump (during review) is written under the final keys by a preview. Production then serves preview output.

**Fix.** Confirm preview isolation before the first push. Otherwise make the version bump the last commit, and bump again after any review-driven engine change. Also reserve the numbers: tell #1704 now that its next bump must be at least s7/v20. The floor test only checks `>=`, not that two engine states never share one number.

### M6. Working-copy hygiene

Step 0 (`git -C /home/user/saju-astro-chat worktree add -b …`) writes a branch and worktree metadata into the project checkout's `.git`. That conflicts with "do not modify either checkout".

**Fix.** Work in a scratch repo with `objects/info/alternates` (as I did) or `git clone --shared`, and create the branch only when the owner approves pushing.

### M7. Numbers that disagree inside PLAN.md

Line 21 says #1704 fails with "16 ST-1 and 14 ST-2"; line 416 says "19 ST-1 and 16 ST-2". Re-measure on the CI-size sample and use one figure.

---

## LOW

- **L1.** knip runs in pr-checks with `continue-on-error`; madge is not in main's CI. Neither gates. Record the knip output once anyway, because #1704's engine files export symbols that only v9 used.
- **L2.** The 60° longitude sanity bound uses the _DST_ meridian. Kashgar 75.99° against China DST 1986–91 (meridian 135°) is 59.01°, just inside the bound; 74.9° would flip to the zone reference only in summer. This is not new; note it in the docs.
- **L3.** `toHourMoon` keeps the nominal 23–01 windows while hour rows show real LMT windows on the same Day screen (O-2). Main's `DayTier` re-sorts hour rows by the first number in the KO label (`hourSorted`, DayTier.tsx:562). The new labels (`00:00–01:32`, `01:32–03:32`, …, `23:32–24:00`) sort correctly, and `HourGraph` scales to n rows, so 13 rows is fine. No change needed; just keep the KO label starting with the clock hour.
- **L4.** `daily-fortune` cron: #1704 also replaced `tzId || 'Asia/Seoul'` with `resolveViewerTimezone` (69f1010). The plan leaves it. Optional, but it decides "today" for non-Korean subscribers.

---

## Verified OK (no change needed)

- **子初換日 rule.** The prototype matches the independent reference on every birth except the M3 boundary minute.
  - It matches all 27 cases in `births.json`, including the KDT, KMT, 1961-gap, São Paulo gap, NY overlap, China DST, Madrid, London, Sydney, Mumbai, 立春 and month-end cases.
  - It matches 6 of 7 in `births2.json`, covering every re-pin value in the PLAN table. The one miss is M3.
  - #1704 is wrong on 14 of 27.
  - `HOUR_RANGES` is `[start, end)`, so minute 1380 is 子 and the next day, consistent with `date(LMT + 60)`.
  - The time-unknown noon anchor stays within 08:00–16:00 LMT, because of the 60° bound.
  - Under 子初換日 the two midnight pieces of a split branch are always on different saju days (24 h apart in LMT), so per-piece stems are correct.
- **Money.**
  - The G13 grep is empty on both route diffs.
  - In the compat counselor route, the new 422 sits at line 156, before `idemStore.claim` (250) and `consumeCredits` (273).
  - In realtime, the new age-anchor code runs inside the refund-protected `try` (refunder at 364, catch at 588).
  - No engine-directory diff touches credits, Stripe, idempotency or pricing.
  - The 422s in `/api/calendar/day`, `/api/astrology` and `/api/compatibility/report` sit behind guards that carry no credit (`createSimpleGuard`/`createAstrologyGuard`).
- **Schema and imports.**
  - No Prisma change is needed: `birthTimeUnknown`, `birthCity`, `latitude`, `longitude` and `tzId` exist on `UserProfile` and `SavedPerson`.
  - Nothing in `src`, `scripts` or `e2e` imports the deleted `@/lib/saju` barrel.
  - #1704's engine deletes only 5 files, and all are handled.
  - No taken file imports `@/lib/birth`, `@/lib/calendar-view`, `@/lib/v9`, `@/lib/card` or `localeSwitch`, apart from the 3 the plan already rewrites (`crossPair`, `keyDay`, `counselorRequest`).
- **Tests outside the engine directories.** 12,944 tests ran; the only main-owned failure is `docs-drift` (C4).
- **CI gates.**
  - `ops:typecheck:gate` passes at 0 errors.
  - `ops:destiny:gate:quick` is only mojibake plus tsc.
  - `test:destiny-map` touches only `destiny-map-sanitize`.
- **Redis keys.** Main's `CacheKeys.saju` already separates lunarLeap and timezone; E9 only needs the version and `:tu`.
