# Guide: calculations

Saju, astrology, dates. Read this before you touch `src/lib/saju`, `src/lib/astrology` or `src/lib/datetime`.

## Whose clock

- Engine code never reads the clock. Take `now: Date = new Date()` as an argument and pass it on.
- A birth goes from local time to a real moment only through `src/lib/datetime/resolveBirthInstant.ts`.
- The day pillar changes at 23:00 mean solar time, the calendar day at midnight. Both are right.
- Year and month pillars change at the solar term, not on the first of the month.
- "Today" differs by product: calendar, zodiac fortune and couple counselor use the visitor's zone, the life page the birth zone. The destiny counselor counts days in the birth zone, but puts the words "today" and "tomorrow" on the visitor's days.

## Not known is a value

- No birth time: noon for the mathematics, but three pillars and no houses for the reader. Carry the flag "time unknown": a real birth at 00:00 exists.
- No city: no ascendant, no houses. Ask `isPlaceUnreliable` in `src/lib/astrology/foundation/placeMask.ts`.

## Golden files

- `tests/golden/engine-golden.json` comes from an independent library and the tables of the Korean astronomy institute. If it is red, the engine is wrong. Renew it only with `npm run golden:build`.
- `tests/golden/calendar-date-basis-golden.json` holds our own output. Renew it only with a new version number and a reason in its `_about` line.

## Version numbers

When a stored result changes, raise its number in `src/lib/cache/engineVersions.ts` (saju: `src/lib/saju/engineVersion.ts`), once per release, and add a floor in `tests/lib/cache/engineVersionFloor.test.ts`. No change in the output, no new number. Two branches that raise the same number merge without a conflict: look after every merge.

## Words in the comments

일간 day master, 대운 ten-year cycle, 세운 year, 월운 month, 일진 day, 용신 helpful element, 신강/신약 strong/weak, 십성 ten gods, 신살 stars, 공망 void, 절기 solar term, 합/충/형 combine/clash/punish.

## What already went wrong

- Everything worked here, and the live site was down: the star files were not in the server bundle. A new page or route that reaches the engine belongs into `ENGINE_TRACE_ROUTES` (`next.config.ts`).
- Ordinary tests use a false star library (`tests/setup.ts`). For real numbers: `tests/helpers/realEphemeris.ts`.
- Two parts of the code sorted by the distance of an aspect only, and small points pushed out the important ones.

Check: `npx vitest run tests/golden tests/determinism-guard tests/lib/saju/pillars tests/lib/saju/conventions` (30 s), then `npm run test:destiny:release` with the real star files (1 to 2 minutes).
