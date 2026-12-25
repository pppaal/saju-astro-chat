# Destiny Engine Architecture

Last audited: 2026-12-06 (§2–§4 engine sections synced with the engine audit and the
子初換日 day boundary; calculation rules in `CALCULATION_SPEC.md`)

> Historical note: an earlier `src/lib/destiny-matrix` engine (the
> "Feature -> Rule -> Pattern -> Scenario -> Verdict -> Evaluation" matrix
> core, `runDestinyCore`, canonical/adapter layers, typed snapshots, the
> GraphRAG sidecar, and the premium themed AI report) was removed around
> 2026-06-05. None of that code exists anymore. The routes `/api/destiny-map`,
> `/api/destiny-matrix`, and `/api/calendar` were removed with it. This
> document describes the architecture that actually ships today.

## 1. System overview

There is no monolithic "core" engine. The destiny stack is a set of small,
separately testable deterministic modules that feed streaming LLM surfaces:

1. Deterministic calculation — Saju core and Astrology core produce raw
   structured facts.
2. Cross fusion — Saju <-> Astrology correspondences are looked up and ranked.
3. Calendar engine — facts become time-windowed signals, cells, and patterns.
4. Context builders — facts/signals are assembled into prompt text.
5. LLM layer — Claude writes the streamed answer (counselor, compatibility, tarot).

The deterministic layers own every placement, every date, what helps or weighs on
a person, and which times are good or hard. The LLM computes none of this. In the
two counselors it reads what those facts mean for the person who asks (owner
decision, see section 6).

## 2. Deterministic calculation

### Saju core

- Entry: `src/lib/saju/saju.ts` -> `calculateSajuData(birthDate, birthTime,
gender, calendarType, timezone, lunarLeap?, longitude?, now = new Date(),
opts?)`. Returns `CalculateSajuDataResult` (four pillars, `daeWoon`, `unse`,
  `fiveElements`, `timeUnknown`, `meta`). Internally LRU-cached. `now` is the
  injectable clock for 대운/세운/age; `opts.timeUnknown` (or a blank time) gives
  the three-pillar reading. The day pillar changes at 23:00 local mean solar time
  (子初換日), in the same mean-solar frame as the hour pillar (`CALCULATION_SPEC.md`
  §1, `src/lib/saju/CONVENTIONS.md` §1/§4).
- Analysis helpers (imported from their source modules): `computeStrengthScore`
  / `strengthBandOf` / `strengthClassOf` (`strengthScore.ts`),
  `calculateTonggeun` / `calculateDeukryeong` (`tonggeun.ts`),
  `determineGeokguk` (`geokguk.ts`), `determineYongsin`
  (`yongsin.ts`), `getTwelveStagesForPillars` and `annotateShinsal`
  (`shinsal.ts`), `analyzeRelations` (`relations.ts`), `currentDaeun`
  (`daeunAge.ts`), and the cycle helpers `getAnnualCycles` / `getMonthlyCycles`
  / `getIljinCalendar` (`unse.ts`). The 대운 list comes only from
  `calculateSajuData` (`unse.getDaeunCycles` was removed in 2026-06).
- Supporting data/util: `constants.ts`, `tonggeun.ts`, `dayPillar.ts`,
  `cycles.ts`, `johuYongsin.ts`.

### Astrology core

- Entry: `src/lib/astrology/foundation/astrologyService.ts` ->
  `calculateNatalChart(input): Promise<NatalChartData>` and
  `toChart(natal): Chart`.
- Aspects: `aspects.ts` (`findNatalAspects`, etc.). Houses: `houses.ts`.
  Extra points: `extraPoints.ts`. Dignities: `dignities.ts`.
- Advanced techniques live in sibling files:
  `calculateSecondaryProgressions` (`progressions.ts`),
  `calculateSolarReturn` / `calculateLunarReturn` (`returns.ts`),
  `calculateComposite` (`composite.ts`), `calculateSynastry` (`synastry.ts`),
  plus profections, zodiacal releasing, eclipses, fixed stars, midpoints,
  arabic parts, almuten figuris.

## 3. Deterministic facts (the SSOT)

The fact collectors are the single source of truth that downstream surfaces
read from. They return raw structured JSON with no text formatting.

- `src/lib/destiny/sajuFacts.ts` -> `collectSajuFacts(input): SajuFacts`.
  Runs `calculateSajuData()` and flattens it into `SajuFacts`: `pillars`,
  `dayMaster` (with `rooted`/통근), `fiveElements`, `strength` (신강/중화/신약),
  `geokguk`, `yongsin`, `relations`, `gwansalHonjap`, `daeun`, `johuYongsin`,
  `gongmang`, plus a `_raw` escape hatch carrying the original
  `calculateSajuData` result.
- `src/lib/destiny/astroFacts.ts` -> `collectAstroFacts(input, now?):
Promise<AstroFacts | null>`. Runs `calculateNatalChart()` and returns
  `natal` (planets, ascendant, mc, `placeUnreliable`), `aspects` split into
  `strong` (orb 0-2 deg) / `mid` (orb 2-5 deg), `profection`, and (when
  `includeHellenistic` is set) the richer Hellenistic dataset. Returns `null`
  on failure.

`placeUnreliable` (driven by `birthTimeUnknown` / `birthCityUnknown`) is the
defense-in-depth flag that stops downstream surfaces citing house/ASC/MC when
the chart cannot be trusted.

## 4. Cross fusion

- The correspondence dictionary lives at
  `src/lib/calendar-engine/data/saju-astro-mapping.ts` (`SAJU_ASTRO_MAPPINGS`,
  `CrossMapping` with grade A or B and ko/en meanings; `lookupCrossMapping(sajuKey,
astroKey)` is the lookup). It maps a saju side key (ten-god or shinsal name) to
  a single planet name.
- The calendar post-pass `extractCrossActivations`
  (`src/lib/calendar-engine/extractors/cross-activation.ts`) pairs co-active
  signals. A cross is signed only when both parents agree with the mapping, it
  takes the narrowest parent layer, and `CROSS_LAYER_BAND` gates it
  (`CALCULATION_SPEC.md` §4 has the generated truth table).
- The day's "why this day" reason is `pickDayReason` in
  `src/app/calendar/crossPair.ts`.
- Natal cross synthesis for the report lives at
  `src/lib/report/natalCross.ts`.

## 5. Calendar engine

- Entry: `src/lib/calendar-engine/index.ts` -> `buildCalendar(natal, range,
options): Promise<CalendarCell[]>`.
- `src/lib/calendar-engine/context/build.ts` -> `buildNatalContext(input,
preComputed?)` builds the `NatalContext` the engine consumes. It reuses
  `collectSajuFacts()` (via the `_raw` escape hatch) so all raw saju goes
  through the same fact processor.
- Around 25 extractors live in `src/lib/calendar-engine/extractors/`
  (`saju-*`, `astro-*`). `buildCalendar` runs them in parallel, flattens
  signals, then runs the `cross-activation` post-pass that synthesizes
  Saju x Astrology co-active pairs from `SAJU_ASTRO_MAPPINGS`.
- Signal model (`src/lib/calendar-engine/types.ts`):
  - `ActiveSignal` — `id`, `source`, `kind`, `name`, ko/en meaning,
    `polarity` (-3..+3), `layer` (time scale), `active` window, `weight`
    (0..1), and `evidence`.
  - `CalendarCell` — a `(datetime)` bucket holding all active signals plus
    derived values: `derivedScore` (0..100 favorability), `salience`
    (how notable the day is, orthogonal to favorability), `matchedPatterns`,
    and `topReasons` / `cautions` (+ `*En`).
- Rendered server-side: `src/app/calendar/page.tsx` ->
  `src/app/calendar/assembleTiers.ts` (`assembleTiers`) consumes
  `CalendarCell[]` and assembles lifetime/decade/year/month/day tiers using
  the calendar-engine derivers. The day tier is assembled by the shared
  `src/app/calendar/assembleDayTier.ts`, which `GET /api/calendar/day` also
  uses to rebuild the day view for a date picked in the month grid — the
  two views can't drift because they run the same code on the same
  `layered.daily` score scale.

## 6. Context builders

### Counselor sheet (default, `COUNSELOR_FORM=sheet`)

- `src/lib/destiny/counselorSheet.ts` -> `buildCounselorSheet(person, opts)`:
  one short sheet of exact facts in plain words, in two parts. `birth` = the
  birth letters, the planets, what is not known, the ten-year periods and three
  years. `today` = thirteen months, the slow planets, the times our count picked,
  and the holidays people keep. `src/lib/compatibility/coupleSheet.ts` writes the same for two people.
- The sheet says which elements help and which weigh, and names the good and the
  hard times. What this means for the person is left to the model.
- `src/lib/destiny/sheetContext.ts` and `src/lib/compatibility/coupleSheetStore.ts`
  store both parts (`sheetStore.ts`: birth 30 days, today one day; the couple part
  without names) and add the rows a question about another time calls for
  (`sheetExtras.ts`): months, a year month by month and, when a day is asked for,
  the days of at most two months. `askedSpan.ts` reads stretches and seasons, a weekday
  they wish for, one date and a deadline; two people asking for days get up to
  five good ones, with whom each is good for, and the ones to leave out, counted
  like the picked months. A sheet without any chosen system is never sent.
- `tests/accuracy/counselorSheet.real.node.test.ts` and
  `tests/accuracy/coupleSheet.real.node.test.ts` read the sheets back and compare
  them with an independent calculation.

### Counselor context (the way back, `COUNSELOR_FORM=rules`)

- `src/lib/destiny/counselorContext.ts` -> `buildDestinyContext(birth, now,
locale, displayTz?): Promise<DestinyContextSplit>` (`{ stable, daily }`).
  `stable` = birth header + natal saju + natal astrology (cache once per birth
  fingerprint). `daily` = timing (daeun/saeun/transits/profection) + iljin
  window anchored to "today" in the user's timezone (rotates daily).
- `src/lib/destiny/counselorContextCache.ts` -> `ensureCounselorContext(body,
userId, lang): Promise<{ stableContext, dailyContext }>`. Caches both halves
  in Redis — stable keyed by birth fingerprint, daily keyed additionally by
  local date. In the default form the same function returns the sheet.
- Period rows (ten-year cycles, years, months, days, year detail) carry facts
  only, from `src/lib/destiny/periodFacts.ts`: the element the period brings and
  its role in this chart (balancing / helper / burdening / rival / neither), the
  relations to the natal pillars, and love signs. No good/bad label reaches the
  model; `tests/lib/destiny/counselorNoLabels.test.ts` locks that for every mode
  and language. The data legend says what each role and
  relation means; the counselor weighs them itself.
- `src/lib/destiny/loveYears.ts` -> `rankLoveYears()` is the one place where code
  still picks: `## LOVE YEARS` ranks the next twelve years by the love signs in
  the year table, so "when will I marry" gets the same years every time.

### Compatibility facts and report

- `src/lib/compatibility/compatSajuFacts.ts` -> `collectCompatSajuFacts()`.
- `src/lib/compatibility/compatAstroFacts.ts` -> `collectCompatAstroFacts()`.
- `src/lib/compatibility/compatReport.ts` -> `buildCompatReport()` (uses the
  synastry view + saju synastry facts; `calculateSynastry` underneath).
- `src/lib/compatibility/sajuSynastryFormatter.ts` formats the saju synastry
  block for prompts/UI.

### Report context

- `src/lib/report/local-report-generator.ts` -> `generateChartSummary(saju,
astro, lang)` builds the deterministic chart summary text.
- Integrated report page: `src/app/(main)/integrated-report/page.tsx` +
  `buildReportContext.ts`.

## 7. LLM layer

- `src/lib/llm/claude.ts` -> `callClaude()`, `callClaudeStream()`,
  `isClaudeAvailable()`.
- `src/lib/llm/claudeSSE.ts` -> `streamClaudeAsSSE()` (counselor/compatibility
  SSE responses).
- `src/lib/llm/claudeWithContinuation.ts` -> `streamClaudeWithContinuation()`
  (auto-continues when `maxTokens` is hit).
- Models: default `claude-haiku-4-5-20251001`; premium/long-form
  `claude-sonnet-4-6`. Prompt caching uses ephemeral (~1h) blocks.

### Prompts

- `src/lib/prompts/destinyCounselorPrompt.ts` ->
  `buildDestinyCounselorPrompt(lang)`.
- `src/lib/prompts/compatibilityCounselorPrompt.ts` ->
  `buildCompatibilityCounselorPrompt(lang)`.
- Both speak by one short instruction, `src/lib/prompts/counselorFree.ts`: three free
  paragraphs, the sentences for the case (two people, one system, no birth time), and
  the safety list. `tests/lib/prompts/counselorFree.test.ts` locks its size.
- With `COUNSELOR_FORM=rules` both speak by the longer rule text,
  `src/lib/prompts/counselorRules.ts` (at most
  2,250 characters in Korean, 4,400 in English). How to answer a follow-up is
  written beside the question instead (`src/lib/destiny/priorDates.ts`). A fault in an answer is fixed by
  changing a line, a data label or code, not by adding a rule;
  `tests/lib/prompts/counselorRules.test.ts` locks the size and the lines that
  must stay.

## 8. Service wiring (real routes)

### Destiny counselor

- `src/app/api/counselor/realtime/route.ts` (POST, SSE). Billed 1 credit per
  message. Flow: auth + rate-limit + credit pre-check ->
  `ensureCounselorContext()` -> `buildDestinyCounselorPrompt()` ->
  `streamClaudeAsSSE()`. The credit is consumed just before the stream starts
  and refunded once on failure.
- `src/app/api/counselor/warm/route.ts` pre-warms the context cache under the
  same key when the user enters the chat.
- `src/app/api/counselor/realtime/result/route.ts` recovers the answer if the
  SSE stream drops.
- Session persistence: `src/app/api/counselor/session/{save,load,list}/route.ts`.

### Compatibility counselor

- `src/app/api/compatibility/counselor/route.ts` (POST, SSE).
  `ensureCoupleSheet()` -> `buildCompatibilityCounselorPrompt()` ->
  `streamClaudeAsSSE()`; credit consume + refund-once like the destiny
  counselor.
- `src/app/api/compatibility/counselor/result/route.ts` (GET) recovers the
  result.

### Tarot

- `src/app/api/tarot/interpret-stream/route.ts` (POST, SSE) +
  `result/route.ts`. Streams Claude token deltas straight through as SSE.

### Calendar

- Server-rendered only via `src/app/calendar/page.tsx` -> `assembleTiers()`.
  No API route.

### Report

- Server-rendered via `src/app/(main)/integrated-report/page.tsx` ->
  `buildReportContext()` -> `generateChartSummary()`. No premium themed AI
  report, no PDF generation.

## 9. Design principles

- Deterministic facts are the single source of truth; the LLM never invents
  saju/astrology values, dates or picks. It reads what they mean for the person.
- `collectSajuFacts` / `collectAstroFacts` are the funnel — counselor,
  compatibility, calendar, and report all read from the same fact shape rather
  than recomputing.
- Unreliable birth data (`placeUnreliable`) is propagated so surfaces suppress
  house/timing claims they cannot support.

## 10. Verification

There is no destiny-specific QA script in this stack anymore. Verify changes
with:

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run ops:destiny:release` (typecheck + the real-ephemeris release gate:
  engine goldens, report cross-row pins, calendar digest, and the external
  four-pillar cross-check)
