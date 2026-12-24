# Guide: tests

More than 1,100 files. Do not run all of them for a small change: `npm run check:changed` takes the tests that load your change, the nearest first, and all known results when the engine changed. It ends with a list of what it did not check.

## What you must know before you write or trust one

- `tests/setup.ts` replaces the star library, the database and the sign-in with fakes. An ordinary test proves nothing about real positions. For real ones: `tests/helpers/realEphemeris.ts`, or a file that ends with `.real.node.test.ts`.
- The name after `vitest run` is a part of the path, capital letters do not matter. No match at all is an error, but one wrong name among several is skipped without a word.
- Files in tests are not type-checked. A changed function can leave them green and wrong.
- `tests/integration`, `tests/e2e` and `tests/performance` are left out of `npm test`. The first one tests its own helpers, not the product.
- A green route test for the couple chat does not contain the sky: the route leaves it out while tests run.

## Kinds that stop you on purpose

- Guards read the source: money, protected routes, no clock in the engine, models and costs. When one is red, the code broke a rule. Repair the code, not the list.
- Lists of files that must exist: `tests/scripts/scripts-smoke.test.ts`, `tests/api/api-routes-smoke.test.ts`, `tests/app/pages-smoke.test.ts`, `tests/workflows/workflows-smoke.test.ts`. After removing a file, change the list in the same commit.
- Golden files hold known results. How to renew each one: `docs/code-map/guides/calculations.md`.
- `tests/docs`: run `npm run docs:sync` and commit the result.

## What a green pull request proves

- `pr-checks.yml` runs all unit tests, the build and the release gate. The other workflows add little. The SLO report is red every Monday, the load test only in its Monday run.
- A push to main is live at once: Vercel does not wait for the tests. Merge only what is green.
- Database: the test database is made from the schema, not from the migrations. A broken migration is first seen in the Vercel build.
- Pages: only two browser files run and can stop a merge. Open the page you changed yourself, on a phone size too.

## What no guard sees

- An export that nobody uses in a file that is used: `npm run audit:unused` lists it.
- A data or public file that nobody loads. A new folder inside a folder that has an entry in the map.
- A setting whose name comes from another file: add it to `.env.example` yourself.

## Habits

- When other jobs run on the machine, add `--maxWorkers=2`.
- Hand in `now` instead of faking the clock.
- Put a new test next to its brothers (same tree as src). Do not add a file named "comprehensive" or "mega".
