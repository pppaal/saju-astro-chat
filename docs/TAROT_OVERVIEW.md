# Tarot Subsystem Overview

Last audited: 2026-06-15 (Asia/Hong_Kong)

## Intent

Single reference for the tarot product: which routes exist, where the
shared prompt lives, what the result page renders, and how the card
assets are stored and sized. Pair with `src/lib/tarot/promptShared.ts`
when changing prompt behavior — the doc explains the _why_, the file is
the source of truth for the rules.

## Surfaces

| Surface      | Entry                                              | Purpose                                       |
| ------------ | -------------------------------------------------- | --------------------------------------------- |
| Main reading | `src/app/tarot/[categoryName]/[spreadId]/page.tsx` | Category × spread × question → interpretation |
| Inline modal | `src/components/destiny-map/InlineTarotModal.tsx`  | Tarot inside the destiny counselor flow       |
| History      | `src/app/tarot/history/`                           | Saved readings list                           |

## LLM Routes

These routes share one persona. Output schemas are intentionally route-local.

| Route                                         | Mode                                 | Return shape                   |
| --------------------------------------------- | ------------------------------------ | ------------------------------ |
| `src/app/api/tarot/route.ts`                  | Draw cards (issues single-use nonce) | `{ cards[], drawNonce }`       |
| `src/app/api/tarot/interpret-stream/route.ts` | SSE streaming interpretation         | `{ overall, cards[], advice }` |
| `src/app/api/tarot/followup/route.ts`         | Free text turn on existing reading   | `{ answer: string }`           |

The non-streaming `interpret/route.ts` was removed in the 2026-06 restructure;
`interpret-stream` is now the sole interpretation route (its `result/route.ts`
GET recovers the cached JSON if the stream is interrupted).

## Shared Prompt — `src/lib/tarot/promptShared.ts`

The three routes call `pickTarotRules(lang)` (or `pickTarotFollowupRules`
for followup). The file is intentionally short — the long persona block
that lived in each route pre-PR #210 has been removed; centralization
means future tweaks land in one place.

Current rules (KO/EN parity required):

- Question is the center; weave card name/imagery into the question's situation
- Multiple cards → name the relationship in `overall` at least once (continuation / reversal / echo / contrast) — no isolated lists _(added 2026-05-17, PR #260)_
- Reversed = blockage / delay / internalization / immaturity / excess (never plain "negative")
- Answer weight matches question weight
- Wrap key phrases in `*asterisks*` — 1–2 per card depending on length, 1–2 in overall _(loosened from "1 per card" in PR #260)_
- Never reveal model identity

Followup rules are tighter: 3–6 sentences, no new cards, close with one
concrete action + time anchor.

## Look

The start page, the reading and the daily card stand on the shared parts of
`src/components/site`; letter sizes and colours come from `tokens.css` there. The page's own rules
are in `[spreadId]/reading.module.css` (deck, result, follow-up) and
`src/components/tarot/picking.module.css` (the row of cards), the words in `[spreadId]/words.ts`.

## Card Assets

| Folder                             | Format        | Frames | Resolution | Per-file | Total            | Use                           |
| ---------------------------------- | ------------- | ------ | ---------- | -------- | ---------------- | ----------------------------- |
| `public/images/tarot/*.webp`       | animated WebP | 125    | 280×420    | ~0.9MB   | ~73MB (79 files) | Card faces — all readings     |
| `public/images/tarot/backs/*.webp` | static WebP   | 1      | 280×420    | ~28KB    | ~215KB (8 files) | Deck back (active when drawn) |

Total assets ≈ **73MB** (from 591MB before 2026-05-17).

Compression history:

- PR #263 — card faces 572.7MB → 73.1MB (-87.2%): kept 125-frame
  animation, resized 320×480 → 280×420, WebP q=32 effort=5
- PR #265 — deck backs 18.2MB → 215KB (-98.8%): PNG → WebP at 280×420,
  q=80 effort=6 (static single frame, so quality kept high)

Card display sizes top out around 220px (full-spread detailed view),
typically 120–180px. 280px source covers up to ~1.3× retina at the
largest size; acceptable trade-off for the ~8× asset shrink.

## Known Improvement Items

Tracked but not yet shipped:

1. **Card detail modal** — clicking a card to drill into upright/reversed
   meanings, archetype, element. Card data exists in
   `src/lib/tarot/data/`; no UI surface
2. **Same-question redraw** — `handleReset` currently routes to
   `/tarot` (full restart); a "redraw with same question" button is
   debated philosophically (tarot purists argue against re-drawing)
3. **Zod schemas for LLM JSON parsing** — current `as unknown[]` casts
   in chunk-merging logic can drop tail cards silently on partial
   parse failure

## Related Files

- `src/lib/tarot/promptShared.ts` — the only source of truth for the rules
- `src/lib/tarot/tarot.types.ts` — `DECK_STYLES`, `DECK_STYLE_INFO`, `getCardImagePath`
- `src/lib/tarot/data/` — per-suit card meaning data
- `src/app/api/tarot/{interpret-stream,followup}/route.ts` — LLM endpoints (plus `src/app/api/tarot/route.ts` for the draw)
- `docs/EVAL_TAROT_PROMPTS.jsonl` — routing/safety evaluation cases

## The Tarot Table — `TAROT_TABLE`, on by default

The screens of `/tarot` and `/tarot/daily`, with ink-drawn cards. `TAROT_TABLE=off`
(or `0`, `false`) brings back the older screens and the painted cards, which
everything above describes and the table leaves as they are. The switch is read
in one place, `src/lib/tarot/table/flag.ts`, also by the pages made at build
time (`/tarot`, the card pages, the link previews): redeploy after changing it.

- **Where** — state machine, wording of the question back, seats, prompt and
  stream parser in `src/lib/tarot/table/`; screens in
  `src/components/tarot/table/`; the deck in `src/lib/tarot/inkDeck/`. The two
  LLM routes get small hooks and treat a request as the table's only when the
  switch is on and it carries a `table` field.
- **Flow** — question → one question back → mix, cut, choose → sign-in → turn
  one card at a time → answer → reply → keep or share. `machine.ts` is a pure
  reducer, `useTable.ts` is the only place that talks to the server, and the
  whole state lives in this tab's `sessionStorage` for two hours, counted from
  the draw. It carries the user id: another person, or nobody signed in after a
  sign-out, gets a clean table. When such a tab comes back (sign-in, reload),
  `ComingBack.tsx` shows one line in place of the server's start screen until
  the page is alive. The phone's Back button goes one step back
  wherever the arrow in the top bar would, and otherwise leaves the page
  (`useBackButton.ts`).
- **Menu** — sound (silent until switched on, made in code, no files), less
  motion (follows the phone until someone chooses) and, once the first card is
  paid for, straight to the answer. The first two live in `feel.ts` and last as
  long as the tab.
- **Money** — same prices, same order (use up the draw key, charge, write). A
  paid request leaves only after a press on a button that shows its cost. A
  reload, a lost line or an expired sign-in first asks for the answer of the
  same `turnId`, which is free. If the server has none, the cards go face down
  again under a new `turnId` and wait for a press: nothing that costs a credit
  is ever sent by itself. "Your credit is back" appears only when the server
  said so.
- **Safety** — `care.ts` runs on every box, here and in both routes, before the
  model: the site's list for self-harm plus the table's own check for violence
  at home. Either one puts the cards away and shows the help lines. One step
  below that the cards stay: the reader (`UNEASY`) answers what was asked, names
  the help line once at the end of that answer, keeps every card to the person's
  own situation and asks whether they ever feel unsafe.
- **Share picture** — no question unless switched on, and never a name: the
  sign-in name and the name saved in the account (the one the reader hears) are
  both taken out of the line (`callerNames.ts`). A line that repeats what the
  visitor told the reader before the draw is left out (`answerPage.ts`). The
  reader's `opening` speaks to the visitor's own story, so it is never drawn; a
  saved reading starts with `hook`, the one line written for others, because the
  shared link shows its first sentence.
- **Reader** — `prompt.ts` (ko/en) gives each card's seat, a line about what
  the drawing shows and the names of its spots. The reader answers with `looks`
  (spot + words), which become the red pencil circles; a spot the drawing does
  not have, or words that name nothing in it, stay plain text. How to talk is
  two short paragraphs that say what to think about first and leave the rest to
  the reader: no fixed order, length or closing task, because each of those was
  seen again in every reading. The sizes are held by a test; to add a line,
  shorten another. The safety lines are counted apart. Policies: `tarot.table`,
  `tarot.table.followup`.
- **One text per language** — each language has one text and no switch. The
  Korean one says less about how to talk than the English one, and its card
  lines hold no keywords: read side by side, the shorter Korean text did as well
  as the longer one, and the English one did not.
- **Answer first** — the JSON starts with `opening`, the answer: the parser
  sends it as an event of its own, the reading screen puts it above the first
  card's words while they are still being written, and the answer page leaves it
  out unless the visitor skipped that screen or came back later. The other keys
  are `cards`, `overall`, `ask` (it opens the box for a reply) and `hook` (the
  one line others may see). The reader writes nothing the screens do not show.
- **What the code adds** — `days.ts` gives today in the visitor's own zone and
  the holidays around it (`holidays.ts`), said the way people say it (yesterday,
  this coming Friday). It goes into the request for the reading and for every
  reply after it. The code gives no verdict of its own about which way the cards
  point: the reader had already answered, and the line was said a second time at
  the end. A question about someone who has died, is very ill or may be (a lump,
  a test, results still to come) carries a note to be gentle (`isHeavy` in
  `topic.ts`), and so does one from somebody whom the moods or the temper of a
  person at home keep on guard (`isUneasyAtHome`).
- **Cards** — one file per card in `inkDeck/cards/`, loaded when it is shown and
  written by `scripts/tarot/ink-card-to-ts.mjs` from the drawing plus
  `scripts/tarot/ink-facts.json` (descriptions and spots).
- **Browser spec** — `npm run test:e2e:tarot:table`, and
  `npm run test:e2e:tarot:table:off` for the older screens.
