# Scripts

Most scripts have a name in `package.json` (`npm run …`) or belong to a workflow. The part "Scripts"
of `docs/CODE_MAP.md` says which ones matter. This page explains the others: tools that somebody
starts by hand.

- Start them in the root folder of the project. Elsewhere they do not find the star files.
- A script that no command, document or other file names makes `tests/docs/unused-files.test.ts`
  fail. Give it a line here with what it does and what it needs, or delete it.

## Show what the engine says

These change nothing and need no key. The people in them are examples.

- `npx tsx scripts/dump-compat-context.ts`: the facts about two people, written by the same three
  formatters as for the couple counselor (seconds).
- `npx tsx scripts/audit-monthly.ts`: the monthly signals of one day in each of three months, with
  their plus or minus (1 minute). `scripts/audit-monthly-all.ts` counts them for all days (3 minutes).
- `npx tsx scripts/perf/counselorContextTiming.ts`: how long the facts for a counselor take. Ends with
  an error above 1.5 seconds for one person or 3 seconds for a couple.
- `npx tsx --conditions react-server scripts/year-chance-test.mts`: how often Saju and the stars agree
  by chance in the 2027 report. Results: `docs/architecture/year-report.md`.
- `scripts/destiny-counselor-lines-example.ts`, `scripts/saju-synastry-format.ts` and
  `scripts/synastry-format.ts`: first drafts of such lines. The first two hold their own copies of the
  Saju rules. What the site says comes from `src/lib`, never from here.

## Ask Claude (costs money)

`scripts/compare-compat-models.ts` and `scripts/compare-tarot-models.ts` put the same question to two
models and show answers, tokens and price side by side. They need `ANTHROPIC_API_KEY`. In English with
`--lang en`.

## Make files again

- `node scripts/build-pwa-icons.mjs`: app icons and the small icon in the browser tab, from
  `scripts/icons/dp-icon.svg`.
- `node scripts/build-tarot-posters.mjs`: a still picture for every moving card, in
  `public/images/tarot/posters`.
- `python3 scripts/build-cities-min.py` (loads its source from the internet), then
  `python3 scripts/augment-cities-population.py`: the list of cities.
- `node scripts/generate-zone-reference.mjs`: the place of every time zone, from the time zone tables of
  the machine.
- `npx tsx scripts/golden/build-solar-terms.mts`: solar terms of the early years in
  `src/lib/saju/constants.ts`. With `--check` it only compares.
- `node scripts/social/build-ink-font-data.mjs` and `scripts/social/build-ink-tables.py` (Python with
  fontTools): fonts and widths for the Instagram cards, after a change of a font.

## Database, shop, mail

- `npx tsx scripts/backfill-credit-ledger.ts`: compares every balance with the sum of its bookings. Needs
  `DATABASE_URL`. It writes only with `--apply`. More: `docs/architecture/credit-ledger-redesign.md`.
- `node scripts/mirror-credit-packs-to-test.mjs`: makes the credit packs in the test mode of Stripe. Needs
  `STRIPE_SECRET_KEY` and refuses a live one. Its sizes are old: compare them with
  `src/lib/config/pricing.ts`.
- `node scripts/send-test-email.mjs <address>`: sends one test mail. Needs `RESEND_API_KEY`.

## Branches on GitHub

`bash scripts/cleanup-branches.sh` (on Windows `scripts/cleanup-branches.ps1`) lists the branches whose
work is already in main. It deletes them only with `APPLY=1` in front (on Windows `-Apply` behind). It
finds squashed pull requests only when `gh` is signed in.
