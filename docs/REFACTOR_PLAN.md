# Refactor plan

What is still double, too large or confusing, what it costs, and in which order to repair it.
Written on 23 December 2026, every line checked against the code. It is about structure only.

Nothing here is urgent. The open branches come first: most steps touch files that they change too.

## Rules for every step

1. One step, one pull request, no change of behaviour. When a result changes, stop: that is a
   different job.
2. Run the test in the column "Protected by" before you start. It must be green. If the step has no
   test yet, the first commit is that test.
3. Public addresses, database fields and links that people already have stay as they are.
4. A field in a stored chart or month goes only together with a higher number in
   `src/lib/cache/engineVersions.ts`.
5. Money steps are alone in their pull request and use the checks in
   `docs/code-map/guides/money.md`.
6. Take the finished step out of this file, correct `docs/code-map/areas.json`, run
   `npm run docs:sync`.

**The times** are for an AI agent: reading, writing and running the named checks twice. Measured on 4
busy cores: type check 1 to 3 minutes, one group of tests 10 to 60 seconds. The checks on GitHub and
the waiting for a review come on top.

## The list, the most expensive first

"Order" is the safe order, A before B before C; what each letter waits for stands below the table.

| #   | What                                                                | What it costs today                                                               | Protected by                                                     | Order | Time          |
| --- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----- | ------------- |
| 1   | Nobody checks the types in `tests`                                  | A test can stay green with a shape that the code no longer has                    | `npx tsc --noEmit -p tsconfig.test.json`                         | A     | 2 h           |
| 2   | The old calendar behind the switch `CALENDAR_V2`                    | 7,200 lines and 29 test files that every calendar change drags along              | the calendar files in `e2e`, `tests/app/calendar`                | B     | 45 min        |
| 3   | Folders and files with the wrong name                               | The first search of every newcomer ends in the wrong place                        | type check, `tests/docs`                                         | D     | 1.5 h         |
| 4   | The answer of a chat is written twice and read four times           | One repair of a cut-off answer has to be made in several places                   | tests of the routes and hooks, a real answer in the browser      | C     | 1.5 h         |
| 5   | Small tables of the engine typed again                              | A correction reaches one screen and not the next                                  | `tests/lib/saju/tableSsot.consistency.test.ts`, `tests/accuracy` | C     | 1 h           |
| 6   | 11 files too large to read in one go                                | An agent sees only a part and guesses the rest                                    | the golden tests of each file                                    | C     | 2 h           |
| 7   | Library code that takes things from pages                           | A new look can break a calculation or a notification                              | a new lint rule, type check                                      | C     | 45 min        |
| 8   | Two refund routes with one formula                                  | Change one, forget the other                                                      | `tests/app/api/refundRoutes.same.test.ts`                        | A     | 20 min        |
| 9   | Six share routes with the same 80 to 140 lines                      | The same, six times                                                               | `tests/app/api/shareRoutes.same.test.ts`                         | B     | 30 min        |
| 10  | 15 jobs that each start with the same lines, two of them twins      | The same, fifteen times                                                           | `tests/app/api/cron/allJobs.secret.test.ts`                      | B     | 30 min        |
| 11  | The address of the site put together by hand in 37 files            | A preview or a second address needs 37 changes                                    | the tests of titles and addresses                                | C     | 30 min        |
| 12  | The same checks up to three times for one pull request              | Minutes on every pull request, three files to change                              | `tests/workflows`                                                | A     | 45 min        |
| 13  | Two ways to share, two lists of counted steps                       | Each new sharing point has to choose, and the numbers have to be added up by hand | their route tests                                                | E     | 1 h           |
| 14  | Several test files for one module                                   | One small change breaks three files that check the same                           | the coverage limits in `vitest.config.ts`                        | D     | 1.5 h         |
| 15  | Small doubles (list below)                                          | A few minutes of confusion each                                                   | the tests of the module                                          | A–C   | 5–15 min each |
| 16  | Comments and documents that name old files                          | A search that ends nowhere                                                        | `tests/docs/doc-links.test.ts` for documents                     | D     | 30 min        |
| 17  | Left-overs in the database, unused packages, an old API description | A wrong picture of what the site can do                                           | `npm run audit:unused`, a copy of the database                   | E     | 1 h           |

## The safe order

- **A, at once.** No open branch changes these files. Start with 8, 12 and the A items of 15, then 1.
- **B, after one or two branches.** 2 waits for claude/calendar-speed and claude/site-calendar. 9 waits for claude/tarot-live-fixes and claude/spread. 10 waits for claude/admin-honest.
- **C, after the big ones.** 4, 5, 6, 7 and 11 wait for claude/calc-fixes, claude/counselor,
  claude/tarot-experience, claude/seo-geo, claude/site-unify and the page branches that follow it.
- **D, last.** 3, 14 and 16 rename, join or touch many files. They clash with everything that is
  open, so do them on a day without open branches, one after the other.
- **E, after a decision of the owner.** See the last part.

To see who still works on a file: `git log --oneline origin/main..origin/<branch> -- <file>`.

## The steps

**1. Types in tests.** `tsconfig.json` leaves the tests out, `tsconfig.test.json` takes the
`.ts` files in and reports more than 1,000 errors. First a gate that allows no new ones, the way `ops:typecheck:gate` does it for
`src`. Then folder by folder, money and calculations first.

**2. The old calendar.** Nobody sees it unless `CALENDAR_V2` is off. When the owner agrees to give up
this emergency exit, go: `src/app/calendar/preview/PreviewClient.tsx`, `DayTier.tsx` and
`MonthTier.tsx` in `src/components/calendar/tiers` with their styles, the two share buttons, the
streak chip, `src/app/api/calendar/day/route.ts`, and `dayDomains.ts`, `dayDeepRead.ts` and
`dayStrength.ts` in `src/lib/calendar-engine/derivers`. `LifetimeTier.tsx` stays, /destiny uses it.
Careful, the live page stands on files with old names: `assembleMonthTiers` in
`src/app/calendar/assembleTiers.ts` builds every month, with `reconcileCellOneLine` in `toDay.ts`, with
`toMonth.ts` (both in `src/components/calendar/adapters`) and with `dayActions.ts` in `derivers`. Out of
`assembleTiers.ts` goes only the function `assembleTiers`, together with `assembleDayTier.ts`.

**3. Names.** One commit for each, made by a script (move, change the imports, type check):

| Today                                                         | What it is                                                                 |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `src/components/destiny-map`                                  | the chat of both counselors                                                |
| `src/lib/calendar`                                            | a few old tables; the calendar is `src/lib/calendar-engine`                |
| `src/lib/tarot/shareLink.ts`                                  | all share links, and the address of the site                               |
| `src/lib/report/local-report-generator.ts`                    | one paragraph for the chart window of the couple counselor                 |
| `src/lib/logger.ts`, `src/lib/metrics.ts`, `src/lib/utils.ts` | beside each stands a folder with the same name                             |
| `src/app/api/cron/reset-credits/route.ts`                     | also cleans the caches. The address stays (`vercel.json`), a comment helps |
| `tests/lib/Tarot`                                             | beside `tests/lib/tarot`: on a Mac or Windows the two become one folder    |
| `tests/e2e`                                                   | tests of the API on a running server; the browser tests are in `e2e`       |

**4. The answer of a chat.** The server side: `src/lib/llm/claudeSSE.ts` for both counselors, and an
own writer in `src/app/api/tarot/interpret-stream/route.ts`. The browser side:
`src/lib/streaming/StreamProcessor.ts`, and own readers in `useTarotInterpretation.ts`,
`useInlineTarotAPI.ts` and `src/app/2027/UnlockYearReport.tsx`. Let the tarot route and its two
readers use the shared ones.

**5. Engine tables.** Take them from the first name, delete the others:

| Table                       | Keep                                                | Typed again in                                                                                                                                  |
| --------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Element of a stem           | `src/lib/saju/constants.ts`                         | `plain/dayCross.ts` and `plain/dayCrossWords.ts` in the calendar engine, `viralArchetype.ts`, `src/components/yearReport/ui.tsx`                |
| Korean names of the signs   | `src/lib/saju/ganjiKo.ts`                           | `graphIds.ts`, `extractors/saju-hour.ts`, `derivers/plainLanguage.ts`, `adapters/toHourCrossings.ts`, `calendarView.ts` and `buildNarrative.ts` |
| Pairs that clash or combine | `src/lib/saju/relationTables.ts`                    | `derivers/lifetimeFlow.ts`, `derivers/lifeCurve.ts`, `src/lib/compatibility/sajuSynastryData.ts`                                                |
| Korean particles            | `src/lib/i18n/koParticle.ts`                        | 13 files; search for `0xac00`                                                                                                                   |
| Is this a time zone?        | `isValidTimeZone` in `src/lib/datetime/timezone.ts` | `isValidTimezone` in the same file and in `src/lib/api/zodValidation/common.ts`; they are not equally strict, so compare them first             |
| Files for a phone calendar  | `src/lib/calendar-engine/plain/ics.ts`              | `src/lib/destiny/yearReport/ics.ts`                                                                                                             |

The first table lives there as `STEM_ELEMENT_KO` and `STEM_ELEMENT_KEY`. The copy in `viralArchetype.ts`
is on purpose: `constants.ts` is too heavy for the browser. Move the small tables to
`src/lib/saju/elementNames.ts`, which pages may load, before you take that copy out.

`graphId` in every pillar and planet belongs to a search that is gone; nothing reads it. It is part of
the stored charts, so rule 4 applies.

**6. Large files.** An agent reads about 80 KB at once. Above that, and written by hand:
`buildNarrative.ts` (167 KB) and `content.ts` in `src/lib/compatibility/freeReport`,
`src/lib/report/natalCrossEvaluators.ts`, `src/lib/prompts/destinyCounselorPrompt.ts`,
`src/lib/destiny/counselorContext.ts`, `dayDomains.ts` (goes with step 2) and `lifetimeFlow.ts` in
`src/lib/calendar-engine/derivers`, `src/lib/calendar-engine/plain/dayEvidence.ts`,
`src/lib/social/generateDrafts.ts` and `publicTextRules.ts`,
`src/components/report/integrated/IntegratedReport.tsx`. Split them by subject, not by size: the
prompt by mode, the counselor facts by block, the couple text by chapter. The card texts in
`src/lib/tarot/data` and the font data may stay as they are.

**7. Library and pages.** Nine files in `src/lib` and `src/hooks` import 15 times from `src/app` and
`src/components`: `loginPrompt.ts`, `keyDay.ts`, `useCounselorChat.ts`, `buildPlainMonth.ts`,
`src/lib/astrology/localization.ts`, `storySafe.ts` and three hooks. Move the function or the type down
into `src/lib`, then add a lint rule that forbids the way back.

**8. to 10. Routes that are copies.** The three tests hold the copies together until they are one:
one `refundCreditPack` in `src/lib/payments`, one `shareRoute({ schema, kind, limit })`, one
`cronRoute(name, job)`, and one token refresh for Instagram and Threads (`igToken.ts`,
`threadsToken.ts`). The three routes that fetch a finished answer
(`counselor/realtime/result`, `compatibility/counselor/result`, `tarot/interpret-stream/result`)
differ in one line each.

**11. The address of the site.** `siteBaseUrl` stands in `src/lib/tarot/shareLink.ts`. Move it to
`src/lib/config`, then use it wherever `process.env.NEXT_PUBLIC_BASE_URL ||` stands today.

**12. Checks on GitHub.** `ci.yml` and `pr-checks.yml` both run the types gate, the star-chart gates
and a build; `deploy-production.yml` runs lint, types and build again after the merge. The names of the
checks that must be green are kept in the settings of GitHub: change both together.

**14. Tests.** 37 files are called `comprehensive` or `mega`, and 25 modules have two or three test files in
one folder. Join them, keep each case once, compare the coverage before and after.

**15. Small doubles**

| What                                  | Where                                                                                                                            | Order |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Title of a chat, 30 letters           | `src/lib/counselor/chatTitle.ts` is the one; again in `ensureSessionRecord.ts`, `chat-history/route.ts`, `session/list/route.ts` | A     |
| `CREDITS_BYPASS` and `BYPASS_CREDITS` | `creditService.ts` and `withCredits.ts`, both only outside production                                                            | A     |
| First drafts of chart lines           | Three in `scripts/README.md`, two with own copies of the Saju rules. Delete them when nobody misses them                         | A     |
| Birth data in the browser             | `src/app/(main)/birthInfoStorage.ts` and `src/lib/userProfile.ts`, two keys                                                      | C     |
| Kinds of relation                     | `relationConfig.ts` has all eleven, `src/app/profile/components/CircleAddModal.tsx` its own seven                                | C     |
| Helpers of the couple pages           | `unwrapSaju`, `unwrapAstro`, `sajuToPillars`, `withNeun` in `CompatChartModal.tsx` and `src/app/compatibility/free/page.tsx`     | C     |
| Saved tarot readings                  | `src/lib/tarot/tarot-storage.ts` and `src/app/tarot/history/historyClientUtils.ts`                                               | C     |
| The token header by hand              | `X-API-Token` in five places; `apiFetch` adds it                                                                                 | C     |
| Self-harm words                       | `src/lib/safety/crisis.ts` decides; a short English list in `src/lib/textGuards.ts` runs after it                                | C     |
| Two types with one name               | `DayTone` in `derivers/reconcile.ts` and `plain/dayCross.ts`                                                                     | C     |
| Two scales from score to grade        | `scoreToGrade` and `CALENDAR_BANDS`: different on purpose? Ask before joining                                                    | C     |

**16. Old names in texts.** 18 files in `src/lib/saju` start with the path "src/lib/Saju/". Comments
speak of a folder "calendar-view" (now `src/components/calendar/adapters`). Behind the code:
`docs/운흐름.md` (parts 0.5, 2.2, 6.2 and 9), `docs/CALCULATION_SPEC.md` (part 5),
`docs/TAROT_OVERVIEW.md`, the numbers in `docs/RAW_DISTRIBUTION.md` and `docs/API_AUDIT_REPORT.md`,
`docs/DOCS_INDEX.md`. `REPAIRED_LATER` in `tests/docs/doc-links.test.ts` lists the documents that an
open branch still changes; empty it at the end. Two comments tell something wrong:
`src/app/api/tarot/followup/route.ts` names another model than `src/lib/config/llm-policy.ts` (the policy
decides, and the limit of 700 tokens stands in both files), and the head of `src/app/api/cron/social-publish/route.ts`
says 4 and 2 posts a day (6 and 3 in `src/lib/social/schedule.ts`).

## What claude/site-unify settles

The doubles of the looks belong to that branch and those that follow it: headers, footers,
backgrounds, screens for errors and waiting, the sharing window, the city field, colour names. Two
things to know when it is done: about 780 of the 956 text keys in `src/i18n/locales` are asked for by
no code, and `src/app/globals.css` with `src/styles` still holds rules for the old looks.

## When an open branch is merged

`docs/CODE_MAP.md` and `docs/reference/health-dashboard.md` are generated. Never join them by hand: take
either side, then run `npm run docs:sync`. `tests/docs/code-map.test.ts` and
`tests/docs/unused-files.test.ts` say in one sentence each what `docs/code-map/areas.json` still needs.
Tried on paper with every open branch on 24 December 2026: git joins each of them with this one without a
clash, except two of one place each. In `src/lib/api/zodValidation/user.ts` (claude/fair-answers) keep only
the new `openTurnSchema`; the other rule in that place has no reader. In
`src/app/(main)/birthInfoStorage.ts` (claude/site-home) keep the words about the main screen, without the
name `buildBirthQuery`. The entries below are left. The branches still grow, so the tests have the last word:

| Branch                                                           | What to correct in `docs/code-map/areas.json`                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| claude/site-unify and what follows                               | take out what the branch deletes: `src/components/marketing`, `src/components/providers`, `src/components/common`, `src/components/ui/ErrorScreen.tsx`, `src/components/ui/ErrorBoundary.tsx`. `src/data/blogPostLoader.ts` then has no reader left: delete it with its test                                                       |
| claude/site-chat                                                 | also take out `src/hooks/useCityAutocomplete.ts` and `src/lib/utils.ts`; `src/hooks/useCompatibilityForm.ts` then has no reader left: delete it with its test                                                                                                                                                                      |
| claude/site-home                                                 | everything of claude/site-chat and claude/seo-geo; add "src/components/home" to "Home and the birth form" and take `MainPageClient.tsx` and its test out, there and in the first list; take out `src/components/PrefetchLinks.tsx`; `src/components/branding/CounselorLoading.tsx` then has no reader left                         |
| claude/site-mine                                                 | add "src/components/personal" to "My account"; in "The free report /integrated-report" put `src/components/report/paper/ReportView.tsx` in the place of `src/components/report/integrated/IntegratedReport.tsx`                                                                                                                    |
| claude/couple-report                                             | the couple report moves to `src/lib/compatibility/coupleReport`: `index.ts` there takes the place of `src/lib/compatibility/freeReport/buildNarrative.ts` in the first list and in "Compatibility: the engine"; the trap about `freeReport/generated.ts` goes, and with it the five files of `freeReport` that then have no reader |
| claude/spread                                                    | add "src/lib/zodiacYear", "src/components/zodiacYear" and "src/app/korean-zodiac" as an area in the group "Reports and free pages"                                                                                                                                                                                                 |
| claude/seo-geo                                                   | add "src/app/og" and "src/app/llms.txt" to "Search engines"; take `src/data/yearly-fortune-generator.ts` out of "Blog"                                                                                                                                                                                                             |
| claude/counselor, claude/counselor-voice and claude/fair-answers | take `src/lib/destiny/monthJudgment.ts` out of "Facts for the counselors and reports"                                                                                                                                                                                                                                              |
| claude/team-links                                                | add "src/app/go" to "Social: schedule, posting once, pause"                                                                                                                                                                                                                                                                        |
| claude/fair-credits                                              | take `STRIPE_FEE_PERCENT` and `STRIPE_FEE_FIXED_KRW` out of `.env.example`: no code reads them then                                                                                                                                                                                                                                |
| claude/admin-honest                                              | take `src/lib/ops/githubIssue.ts` out of "Errors, logs, health checks"                                                                                                                                                                                                                                                             |
| claude/ziwei-engine                                              | the entry waits there. When a page uses the engine, take "src/lib/ziwei" out of "unreached"                                                                                                                                                                                                                                        |

## Right after the merge of this branch

Two open branches change `docs/DOCS_INDEX.md`, so this one left it alone. It still names seven documents that
moved to the archive, and it does not know the map. Correct it as soon as those two are in:

| Line in the index                                               | Now                                                 |
| --------------------------------------------------------------- | --------------------------------------------------- |
| "ROADMAP.md"                                                    | `docs/archive/root-history/ROADMAP.md`              |
| "AI_COST_MONITORING.md"                                         | `docs/archive/AI_COST_MONITORING.md`                |
| "CREDIT_ERROR_MESSAGES.md"                                      | `docs/archive/CREDIT_ERROR_MESSAGES.md`             |
| "CEO_TECH_GLOSSARY.md"                                          | `docs/archive/CEO_TECH_GLOSSARY.md`                 |
| "API_POLICY.md", "ERROR_RESPONSE_GUIDE.md", "USAGE_EXAMPLES.md" | `docs/archive/api`; instead `src/lib/api/README.md` |
| new, at the top                                                 | `docs/CODE_MAP.md`                                  |

Then take the index out of `REPAIRED_LATER` in `tests/docs/doc-links.test.ts`.

## Waiting for the owner

- **`CLAUDE.md`.** This branch does not change it. To add: one line that points to `docs/CODE_MAP.md`
  (beside `docs/DOCS_INDEX.md`, twice) and one for `npm run check:changed`. To correct:
  - Node is 22, not 20 (line 32 and 37; `.nvmrc` and `package.json`).
  - There is an app for Android only, no iOS (line 30).
  - Sign-in is not only Google (line 26): Kakao is built, its button is hidden; codes by e-mail are built
    and switched off.
  - The rules for the Stripe webhook stand in `docs/code-map/guides/money.md`, not in
    `docs/architecture/credits.md` (line 113).
  - The couple chat runs the same checks without `withApiMiddleware` (line 115): it calls `initializeApiContext` itself.
  - The line to change for Korean is `KO_SWITCH` in `src/i18n/localeSwitch.ts` (line 124 says `KO_ENABLED`).
  - The schema has 27 models; there are 131 route files, more than 1,130 test files and 54 browser test files.
- **Short `CLAUDE.md` files in six folders.** The texts are ready in `docs/code-map/guides`. One line in
  each folder is enough, for example `@../../../docs/code-map/guides/calculations.md` in
  "src/lib/saju/CLAUDE.md". Then an agent gets the guide without asking when it opens a file there.
- **The old calendar** (step 2): from which day may the emergency exit go?
- **Two ways to share** (step 13): `/r` keeps a link for 90 days in the cache, `/shared` keeps it in the
  database until the date in the row. Both have links out there, so both must stay readable. Which one do new links use?
- **Addresses that nothing in this repository calls.** The map says "Called from: no page in src"
  when that is true for a whole area. Count the calls for some weeks before one goes. `public/openapi.json`, shown on /api-docs,
  describes mostly addresses that no longer exist.
- **Database.** The table UserInteraction and some old credit columns are unused. Removing them needs a
  migration and a backup.
- **Packages without an import**: `npm run audit:unused` lists them. Removing them changes the lock file,
  so do it alone.
- **`AGENTS.md`.** `next dev` writes such a file into the project folder. Commit an own one that points to
  `CLAUDE.md`, or switch it off with `agentRules: false` in `next.config.ts`.
