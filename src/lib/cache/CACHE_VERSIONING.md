# Cache Versioning Strategy

Last synced with the code: 2026-12-11 (calendar day facts and grade fix on top of the engine-only
release: `SAJU_ENGINE_VERSION` 6, `CALENDAR_ENGINE_VERSION` `'v21'`).

## Overview

Every cache key that stores an engine result carries a version. When a change alters what the
engine returns for the same input, the version goes up, the key changes, and the old entries are
never read again. They expire through their TTL.

Engine versions live in one dependency-free leaf module,
[`engineVersions.ts`](./engineVersions.ts) (`SAJU_ENGINE_VERSION` itself sits in the even smaller
leaf [`src/lib/saju/engineVersion.ts`](../saju/engineVersion.ts), which `engineVersions.ts`,
`saju/constants` and `saju/saju` re-export). Bump them there, never by editing a key string by hand.

## Engine versions (`src/lib/cache/engineVersions.ts`)

| Constant                      | Key it versions                                                                       | Bump when                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `SAJU_ENGINE_VERSION`         | `saju:v{N}:…` (`CacheKeys.saju`, `/api/saju`)                                         | `calculateSajuData` output changes (pillars, 대운, strength, …). Defined in `src/lib/saju/engineVersion.ts` |
| `CALENDAR_ENGINE_VERSION`     | calendar `birthKey` → `NatalContextCache`, `CalendarBuildCache`, `day:` focus entries | any extractor or deriver output changes (`'v21'` today; history in the file)                                |
| `NATAL_CHART_CACHE_VERSION`   | `natal:v{N}:…` (`CacheKeys.natalChart`)                                               | the natal chart for the same input changes                                                                  |
| `TRANSIT_CHART_CACHE_VERSION` | `ephe:transit:v{N}:…` (`calendar-engine/ephe-cache.ts`)                               | the transit chart behind an ISO key changes (e.g. `isoToJD` instant rules)                                  |
| `HELLENISTIC_CACHE_VERSION`   | `hellenistic:v{N}:…` (`destiny/astroFacts.ts`)                                        | lots, ZR, sect, almuten or other hellenistic output changes                                                 |
| `ENGINE_VERSION_TAG`          | `counselor:ctx:stable` / `counselor:ctx:daily` (`destiny/counselorContextCache.ts`)   | never by hand: it is built from the five values above, e.g. `s6.cv21.n3.t3.h2`                              |

Rules:

- **One constant per cached computation.** A cache that bundles several engine results (the
  counselor context bakes saju, calendar, natal, transit and hellenistic facts) folds in
  `ENGINE_VERSION_TAG`, so a bump in any engine invalidates it too. The counselor key's own `vN`
  (`COUNSELOR_CTX_FORMAT_VERSION`, `v22` today) only versions the context _format_ — see the table
  below.
- **One bump per release.** Several unreleased engine changes can ride the same bump; the comment
  next to the constant records each one (see `CALENDAR_ENGINE_VERSION` v8).
- **Write the reason next to the bump.** Every value has a dated history comment.
- `dataRetention` deletes `NatalContextCache` rows whose `engineSignature` is not the current
  `CALENDAR_ENGINE_VERSION`, and `CalendarBuildCache` rows whose `monthKey` does not start with the
  current `CALENDAR_ROW_PREFIX`. So a bump clears the old rows of both tables the next night.

Keys that vary by request state carry that state too: `/api/saju` adds `:tu` for time-unknown
requests, the calendar `birthKey` folds the time-unknown and city-unknown flags, and the in-process
saju LRU key includes the birthplace-local date of `now` (대운/세운 depend on it). `/api/saju`
re-selects `daeWoon.current` with `currentDaeun` on every request, because the cached value is the
one computed at cache time.

### Counselor context format versions (`COUNSELOR_CTX_FORMAT_VERSION`)

`counselor:ctx:stable:{vN}:{ENGINE_VERSION_TAG}:…` and `counselor:ctx:daily:{vN}:…`
(`src/lib/destiny/counselorContextCache.ts`). Bump `vN` when the assembly rules in
`counselorContextCache.ts` / `counselorContext.ts` change the text for the same engine output.

| Version | Change                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v13     | `lang` joined the key (KO and EN contexts differ).                                                                                                                                                                                                                                                                                                                                                                                           |
| v14     | 2026-11 engine alignment (solar-term instants, relations, sinsal, strength/yongsin, profection, cross); engine versions folded in through `ENGINE_VERSION_TAG`.                                                                                                                                                                                                                                                                              |
| v15     | Raw dated timing (daeun/seun/wolun dates, iljin relations, transit windows, eclipses 12-mo, SR in force, ZR, life-cycle passes, meta points): one shared date timeline, iljin rows with relations to natal year/month/day/hour, full luck × natal relation set, natal void pair, year/month/day/hour pillar names, time-unknown flag wording, day-turn note (mean solar time → saju day vs astro civil date), no scores in the climate line. |
| v16     | LEAN+: every printed date is full YYYY-MM-DD; periods print `from … · next … from` (no inclusive ends); slow-transit orb rows uncapped; fast/slow exact and station lists; `## MONTHS AHEAD`; next-annual relations; profection/ZR next periods; time-unknown day-pillar stability line.                                                                                                                                                     |
| v17     | One clock: 'today' = the birth-tz civil date of the request `now` (the viewer's date is printed beside it when different; DAILY starts at the earlier of the two); DAILY 14 days; a month row equal to the next annual pillar points at the annual row; time-unknown `~Moon` range transit windows; Moon range majority-sign share. Compat Timing cache `COMPAT_TIMING_FORMAT_VERSION` v1→v2 for the same row changes.                       |
| v19     | Live hotfix H4: the DAILY `(today)`/`(tomorrow)` tags, the period rows' `(began today)` and the transit Moon row's `(today)` follow the viewer's local date when it differs from the birth-tz date (the Moon row then shows its own date; the `viewer's today` tag is gone). Rows, dates and `# Today` are unchanged; byte-identical when the two dates agree.                                                                               |
| v21     | Time-unknown flag line is source-aware: astrology-only says `ASC, MC and houses are masked; points marked ~ move over the birth day` (no hour pillar / iljin), saju-only drops `ASC, MC and houses`. Both-sources wording unchanged. `v20` skipped (see below).                                                                                                                                                                              |
| v22     | V2 data: engine verdict tails `[supportive/mixed/pressing/steady: reasons]` on the year and month rows (a clash or break on the day pillar makes it pressing); a `saju year turns at Ipchun` line (not Lunar New Year); daeun turns dated from the unrounded start (`from around`); an astrology `today's sky` line; a late-December "this year" tail on `# Today`; no sample cycles in the LEGEND.                                          |

`v22` also carries, in the same unreleased version (one bump per release), verdict tails on the
DAILY rows (reasons on the viewer's today/tomorrow rows only) and a `## AT A GLANCE` block (runs of
month verdicts, months by part of life, partner-sign months). After the third blind round it also
carries: inclusive `A~B` ranges everywhere in that block, plus `year by year` and `hard stretches`
lines and the current ten-year cycle among the partner signs; the decade's own verdict on the
`daeun now` line; the birth season on the `day_master` line; every exact date and the leave-orb date
on the `today's sky` line; a `heavy runs` block (Saturn to Pluto, conjunct/square/opposite a natal
point within 3°, joined per body); and plain KO area words in the verdict tails. After the fourth
blind round (still `v22`): the reasons on each `year by year` item (`nothing helps or pushes against
it` when none), `pressing month`/`pressing year` tails on warm or mixed area items and partner signs,
`no help A~B` spans on the love, work and home lines, the slow planets' heavy runs per part of life
(`sky …`, both sources only), a `next 14 days` line (supportive and pressing days), the first exact
date after each point in `heavy runs`, plain names for a planet opposite the ASC or MC
(`partnership point`/`home point`), the heavy run's end on `today's sky`, and an `In plain words`
day-turn line under the time-unknown flag. After the style-C fact checks (still `v22`): each point's
peak date on the per-area sky items; then the aspect on every heavy-run and sky contact (`[square]
Venus`, `on the partnership point`), `now` on the area items that hold the current month, an `act`
part on the love, work and home lines (warm months that are not pressing and get no friction from
the year, with the slow planets over them), the whole hard stretch on each month run inside one, and
the month the next 14 days fall in on that line's head.

The first deploy of a new `vN` is a one-time cold-cache spike (every stable entry rebuilds once).

`v18` is skipped on purpose: the unmerged branch `claude/counselor-quality-3` uses `v18` for a
different row format. Two branches that pick the _same_ new value merge that line silently, and
Redis then serves contexts built in the other format (30 days for stable entries, 1 day for daily
ones). With different values the constant line always conflicts; resolve it with a value above
both and one table row that describes both changes.

`v20` is skipped too: this note used to name `v20` as that merge-resolution value, so a branch
following it could write `v20` with yet another format. Resolve a later conflict with a value above
every value in the table.

### Current values and why they skip past #1704's

The engine-only release ships `SAJU_ENGINE_VERSION` **6** and `CALENDAR_ENGINE_VERSION` **`'v19'`**
(`ENGINE_VERSION_TAG` `s6.cv19.n3.t3.h2`; the counselor context key becomes
`counselor:ctx:…:v14:s6.cv19.n3.t3.h2`). The calendar fixes that follow it take **`'v20'`**
(`s6.cv20.n3.t3.h2`): eclipse signals now peak on the birth-tz civil date, so cached cells change. PR #1704's engine used `s5`/`cv18` and still had the late-子
day bug, and its preview deployments may have written entries under those keys, so this release
takes the next numbers instead of reusing them. Any later engine change must take at least `s7` /
`'v21'`; `tests/lib/cache/engineVersionFloor.test.ts` keeps the values from going backwards.

**`'v21'`** (`s6.cv21.n3.t3.h2`) is the calendar redesign's engine step: day cells carry the day's
own facts (`dayFacts`: day-pillar relations to the natal pillars, the day ten god, and fast-planet
contacts exact inside the local day) for the day cross; the day grade gets the A+B+C fix (a
combination that forms an avoided element scores negative, element-flow lines take their sign from
yongsin, at most one symbolic star in the day top 8); transit layers follow the real window length
(only the Moon is daily); time-unknown charts drop transits to the natal Moon; moon phases start on
the local date of the exact boundary; and cached eclipse and cross-mapping text was reworded (no
duration promise, no money, health, legal or safety calls). Month cells cached without evidence now
keep the hour-window fields (label, clock span, centre instant, hour pillar, ten god), so a day sheet
can be built from the month cells. Cached cells change shape, text and score, so the cells are rebuilt.

The bump invalidates Redis `saju:`, `natal:` and `counselor:ctx`, and the DB `NatalContextCache` and
`CalendarBuildCache`, all at once. The first requests after the deploy recompute (cold start), and
a rollback is correct but also cold once `dataRetention` has swept the old `NatalContextCache` rows.

### Calendar rows (`CalendarBuildCache`, `src/lib/calendar-engine/persistence.ts`)

Every `monthKey` starts with `CALENDAR_ROW_PREFIX`: the storage form and the engine version, for
example `br1:v21:`. The value is packed (`blobCodec.ts`: brotli inside the same Json column). Code from
before the packing looks for keys without that prefix, so a rolled-back deploy, or the old one that
still runs while a new one starts, never meets a packed value; today's code never reads an unpacked one.
Both simply work the month out again. The version is in the `birthKey` hash too, but the hash cannot be
read back; the prefix can. Change `BLOB_FORM` when the packing itself changes.

Only what somebody reads again is stored:

| Row                 | `monthKey` after the prefix          | Packed  | Stored by                                                                                                      |
| ------------------- | ------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------- |
| finished month      | `plain:YYYY-MM:<locale>:pN:<deploy>` | ~23 KB  | the easy calendar, when there is a deploy tag                                                                  |
| month cells         | `YYYY-MM:<options key>`              | ~111 KB | the key-day notice job; the old screen (`CALENDAR_V2=off`); the easy calendar only when there is no deploy tag |
| day with its proofs | (not stored since December 2026)     |         | rebuilt on each visit of `/destiny` and the old screen                                                         |

`NatalContextCache` rows are not packed: it would save about a fifth.

One address stores at most `KEPT_RESULTS_PER_DAY` new results a day (`src/app/calendar/deferWrite.ts`):
person rows, months and 2027 previews together. After that every result is still shown, it is only not
stored, and the next visit works it out again. The count runs after the response and only when there is
something new to store, so a visit that finds its rows asks nothing and nobody waits for it.

The nightly `dataRetention` job keeps calendar rows for 35 days and deletes at once what today's code
cannot read (another prefix). Deleting rows does not make a Postgres table smaller on disk, so rows from
before the packing are cleared once by emptying the whole table (`src/lib/db/emptyCalendarTable.ts`);
it only stores results that can be worked out again.

The free 2027 preview in Redis uses the same packing under its own key name, `year-preview:v2:`
(`src/app/2027/yearTeaserCache.ts`); unpacked `v1` values run out by themselves after 26 hours.

### Plain month rows (`CALENDAR_V2`, `src/app/calendar/plainMonthServer.ts`)

The easy calendar stores its finished view model (`PlainMonth`) in `CalendarBuildCache` under the same
calendar `birthKey`, with monthKey `<prefix>plain:YYYY-MM:<locale>:pN:<deploy>` (`pN` =
`PLAIN_MONTH_ROW_VERSION`). A hit skips the natal read, the month cells and `assembleTiers`. `PlainMonth`
also bakes in deriver output and the
plain word tables, which `CALENDAR_ENGINE_VERSION` does not cover, so the key carries the deploy tag:
the first 12 characters of `VERCEL_GIT_COMMIT_SHA` (a Vercel system variable). Each deploy starts with
fresh plain rows. When a new deploy writes its row, the same deferred write deletes that person's rows
with the same `<prefix>plain:YYYY-MM:<locale>:` start and another tag, so rows do not pile up per deploy;
any left behind age out through the `dataRetention` `builtAt` sweep. The month cells behind a finished
month are not stored: nobody reads them again. With no deploy tag (local, tests, scripts) finished
months are neither read nor written, and the month cells are kept instead. Bump
`PLAIN_MONTH_ROW_VERSION` only to change the row shape within one deploy. Writes run after the response
(`after()`), like the natal write.

Date basis (where the viewer counts days, `src/lib/datetime/dayBasis.ts`): when that zone differs from
the birthplace, the row is `plain@<IANA zone>:YYYY-MM:<locale>:pN:<deploy>` and its stale-row prefix is
`plain@<zone>:YYYY-MM:<locale>:`, which never overlaps the birthplace prefix. The month cells built for
that zone fold the cell location into the options key (`makeOptionsKey` adds `cellLocation` only when
passed). Birthplace keys and outputs are unchanged. Only zones that pass `strictIanaZone` (tzdata names
or links, canonicalized) reach a key; raw cookie or header values never do.

### Client-side and persisted copies (no server key)

- **`src/lib/cache/chartDataCache.ts`** (sessionStorage, 1 h TTL, counselor UI): `birthKey` ends
  with `_s${SAJU_ENGINE_VERSION}`, so an engine bump makes open sessions recompute instead of
  showing old pillars. Entries written before the suffix existed never match and are not served.
  `SAJU_ENGINE_VERSION` lives in `src/lib/saju/engineVersion.ts` (a dependency-free leaf, so the
  client bundle does not pull in `saju/constants`); `saju/constants` and `saju/saju` re-export it.
- **`CounselorChatSession.meta.person1Saju` / `person2Saju`** (compat counselor, restore of a past
  session): stored with the session and **not** recomputed on restore (the page skips the chart
  fetch when the restored meta already carries pillars). A session saved before an engine bump
  therefore shows its saved pillars in the chart modal, while the counselor's answers are built
  server-side from the birth data with the current engine. Accepted by design: a restore shows
  the session as it was; starting a new session fetches fresh charts (engine-split PR, CRITIQUE M4).

## Usage

```typescript
import { CacheKeys, cacheOrCalculate, CACHE_TTL } from '@/lib/cache/redis-cache'

// The key embeds SAJU_ENGINE_VERSION, e.g. "saju:v6:1990-01-01:10:00:M:solar:Asia/Seoul:N"
const key = CacheKeys.saju(birthDate, birthTime, gender, 'solar', timezone, false, longitude)

const result = await cacheOrCalculate(key, async () => compute(), CACHE_TTL.NATAL_CHART)
```

Non-engine keys (`tarot:v1`, `destiny:v1`, `grade:v1`, `cal:v1`, `dayCross:dd:v1`, `cal-ai:v1`, …)
keep a literal version in `CacheKeys`; bump that literal when their stored shape or meaning changes.

## When to bump

- **Algorithm changes:** a formula or rule changes the result for an existing input.
- **Data format changes:** the stored structure changes.
- **Bug fixes:** cached results contain the bug.
- **External inputs:** ephemeris files, the solar-term table or tzdata regenerate with different
  values.

Do not bump for refactors that keep the output byte-identical; the determinism digest
(`tests/lib/calendar-engine/buildCalendar.determinism.test.ts`) and the golden tests show whether
the output moved.

## TTLs

```typescript
export const CACHE_TTL = {
  TAROT_READING: 60 * 60 * 24, // 1 day (oracle)
  CALENDAR_DATA: 60 * 60 * 24, // 1 day (counselor realtime daily context, calendar route)
  NATAL_CHART: 60 * 60 * 24 * 30, // 30 days (counselor stable context, ephe-cache)
}
```

The process-local L1 layer in front of Redis caps every entry at 5 minutes, so a version bump
reaches every instance within that time even though L1 is not swept.

## Testing

`tests/lib/cache/redis-cache*.test.ts` pin the versioned key formats (for example
`saju:v${SAJU_ENGINE_VERSION}`), and `tests/lib/destiny/counselorContextCache.test.ts` checks that
the counselor keys carry `ENGINE_VERSION_TAG`.
