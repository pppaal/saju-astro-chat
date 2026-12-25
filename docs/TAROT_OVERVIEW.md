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
