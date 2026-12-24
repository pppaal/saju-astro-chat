# Guide: calendar

The engine behind /calendar and /destiny. Read this before you touch `src/lib/calendar-engine` or `src/app/calendar`.

## The way of a day

birth -> `buildNatalContext` -> extractors (one kind of signal each) -> derivers (what they mean together) -> cell -> `assembleMonthTiers` in `src/app/calendar/assembleTiers.ts` (asks `reconcileDayTone`, the one verdict, and writes tone, sentence and reasons into each day) -> `buildPlainMonth` (mark and words) -> `FortuneCalendar`

- Want another verdict? `src/lib/calendar-engine/derivers`. Other words? `src/lib/calendar-engine/plain`. Another look? `src/components/calendar/fortune`. Never mix the three in one change.
- One day has several names on this way. A slow day: score below 40 = band `low` (`CALENDAR_BANDS`), tone `caution` (`reconcileDayTone`), kind `easy` (`kindOf` in `src/lib/calendar-engine/plain/buildPlainMonth.ts`), on the page "Take it easy" (`KIND_WORDS` in `src/lib/calendar-engine/plain/plainWords.ts`). A good day, 60 and more: band `good`, tone `positive`, kind `good` or `best`. Between them, or when the reasons speak against the score: tone `mixed`, kind `mixed` ("Uneven") or `ordinary`.

## Three stores, from the engine to the screen

| store                            | key holds                                 | empty it by                                                           |
| -------------------------------- | ----------------------------------------- | --------------------------------------------------------------------- |
| birth and month cells (Postgres) | birth, options, `CALENDAR_ENGINE_VERSION` | raising that number                                                   |
| finished month (Postgres)        | the same, language, deployment            | every deployment does it; a new shape needs `PLAIN_MONTH_ROW_VERSION` |
| browser                          | month and day basis                       | a reload                                                              |

- An option that changes cells and is missing in `makeOptionsKey` shows one person the month of another.
- After a new number the next visitors wait for a cold build: raise it once per release, not per commit.
- A broken cache is only a line in the log and a slow page. Look at the time, not only at the result.

## Rules

- The same day gives the same signals for a range of one day, a month or a year. Only the score depends on the range, so never show the score of a single built day.
- Times of day signals end with "Z" but are local time. Do not turn them into another zone.
- A birth without time or city drops the signals that need it; it never guesses them.
- Good and hard days are a judgement, not a promise: no sentence may say that something will happen.
- The page is English: no Hangul, no Chinese letters, no engine numbers (a test reads every text).

## Old calendar

With `CALENDAR_V2=off` the first calendar comes back. `src/app/calendar/preview/PreviewClient.tsx`, `src/app/api/calendar/day/route.ts`, `src/components/calendar/tiers/DayTier.tsx` and `src/components/calendar/tiers/MonthTier.tsx` serve only that. They are an emergency exit: do not improve them, do not delete them.

Check while you work (1 minute): `npx vitest run tests/golden/calendar tests/golden/cross tests/lib/calendar-engine/rangeInvariance tests/lib/cache`. For words: `npx vitest run tests/golden/dayCross tests/lib/calendar-engine/plain`
