# Repo Structure

Last updated: 2026-12-23 (Asia/Seoul)

## Intent

Keep the repository readable by separating long-lived source from disposable execution output.

## Top-Level Boundaries

- `src/`: product code
- `tests/`, `e2e/`: automated verification
- `scripts/`: generation, audit, and maintenance entrypoints
- `docs/`: durable human documentation
- `reports/`: curated report outputs worth keeping
- `tests/fixtures/`, `scripts/ops/fixtures/`: checked-in non-product inputs for evaluation and ops examples
- `artifacts/`, `qa-dumps/`, `tmp/`: disposable generated output, ignored by default

## Root Policy

Root should contain only:

- project entry docs such as `README.md`, `BUILD_INSTRUCTIONS.md`, `OVERVIEW.md`, `ROADMAP.md`
- platform and toolchain config
- deployment manifests

Historical writeups and refactor reports should live under `docs/archive/`, not in root.
Top-level `data/` should not be used for mixed test inputs and generated output.

## Reports vs Artifacts

- Use `reports/` for intentional, curated outputs that may be useful to read later
- Use `artifacts/` for raw execution byproducts such as screenshots, audit exports, and coverage files
- Use `qa-dumps/` for raw inventories and temporary audit dumps
- Use `tmp/` for scratch work and local tool output such as Playwright reports, test results, coverage, and lint HTML

## Static Asset Policy

- `public/images/<feature>/`: feature-owned visual assets. Prefer WebP. Resize source to ~1.2× the largest UI render size — don't ship 4× retina source for a 100px card thumbnail.
- Animated WebP is allowed when the animation is intentional UX (e.g. tarot card shimmer). Audit frame count + per-file size annually.
- See `docs/TAROT_OVERVIEW.md` § Card Assets for current sizing and the 2026-05-17 compression baseline.
- `public/ink/v1/`: the ink drawings of the site, written by `scripts/site/ink-art.ts`. Never edit them by hand.
- `public/ink/face/v1/`: the portraits and small things on the first screen of the new reports, written by `scripts/site/face-art.ts`. Which fact gets which picture, and its words: `src/lib/destiny/twoReports/faceArt.ts`.
- `public/fonts/v1/`: the two fonts of the site with their licence texts. Browsers keep both folders for a year, so a changed file goes into a new folder (`v2`).

## One Look

- `src/components/site/`: every part a page is made of (header, menu, footer, buttons, cards, questions, windows, error screens). Which part to use when, and how to convert the next page: `src/components/site/README.md`.
- `src/components/site/convertedPaths.ts`: the pages that already have this look. All other pages still use the old header, footer and dark ground from `src/components/ui/` and `src/app/globals.css`, until they are converted too.
- `tests/components/site/look.test.ts`: fails when a page makes up its own colour, font, header, footer or button.

## Git Policy

- Generated runtime data should be ignored
- CI and local test byproducts should be ignored unless there is a strong reason to preserve them
- If a generated output becomes important, promote a summarized version into `docs/`
