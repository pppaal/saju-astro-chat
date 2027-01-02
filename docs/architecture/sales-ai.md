---
title: 매출 AI (Sales AI)
tags: [architecture, admin, metrics]
status: living
---

# Sales AI

Counts what visitors do with the five products, names the step where a product loses people, and once a week lets a
model choose between cards a person wrote. One page in the admin shows everything and can undo or stop it.

**Code counts and decides what is allowed. The model only explains the numbers and picks from a list.**

## Parts

| File                               | What it does                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `src/lib/sales/types.ts`           | The contract: products, steps, cards, kept state, limits, audit names                 |
| `src/lib/sales/names.ts`           | What products, places and steps are called, for the page and for the model            |
| `src/lib/sales/report.ts`          | Counts people per product and step, out of the two files below                        |
| `src/lib/sales/count.ts`           | The queries. Read only                                                                |
| `src/lib/sales/products.ts`        | Which page, charge, event and purchase belongs to which product                       |
| `src/lib/sales/windows.ts`         | The Eastern days                                                                      |
| `src/lib/sales/leak.ts`            | Where a product loses people, and the chance of a week without a sale                 |
| `src/lib/sales/cards.ts`           | The written cards, English and Korean                                                 |
| `src/lib/sales/run.ts`             | The daily run: count, decide whether to think, apply at most one pick                 |
| `src/lib/sales/allowed.ts`         | Which cards may be picked today                                                       |
| `src/lib/sales/think.ts`           | One call of the model: `prompt.ts` writes the question, `answer.ts` checks the answer |
| `src/lib/sales/spend.ts`           | The money: reserved before a call, settled after it                                   |
| `src/lib/sales/watch.ts`           | Counts payments without credits. The plan names them first                            |
| `src/lib/sales/store.ts`           | What is kept in Redis: card per place, changes, last plan, stop switch                |
| `src/app/api/cron/sales-ai`        | Starts the run once a day                                                             |
| `src/app/api/next-card`            | Public: which card stands at each place                                               |
| `src/components/site/NextCard.tsx` | The card after a free result                                                          |
| `src/app/api/admin/sales`          | `GET` the view; `POST` `stop`, `start`, `analyze`, `undo`                             |
| `src/app/admin/sales`              | The page "매출 AI"; every sentence of it is in `words.ts`                             |

## Counting

- Days are whole US Eastern days that have ended; today is shown apart.
- Every step is a number of people, `sold` a number of purchases. Each step is counted on its own, so the numbers
  stand side by side and are never subtracted on the page.
- A number that is missing says why: `unread` (the query failed), `none` (the product has no such step), `new` (the
  event is younger than the window). The page writes a word for each. Missing is never 0.
- A leak is named only from `LEAK_MIN_PEOPLE` people on, and only when clearly fewer go on than `LEAK_PAIRS` expects.
  Those shares are our own guesses.

## The one lever

The card below a free result: calendar, free couple report, daily card (`CARDS_AT`). The first card of each place is
what stood there before. The model picks an id from the allowed list; it never writes text a visitor sees. Limits:
`PLACE_REST_DAYS`, `CHANGES_PER_DAY`, `CHANGES_PER_WEEK`. An undone card is not offered again.

Out of reach by construction, and checked by `tests/lib/sales/guard.test.ts`: charges, refunds, checkout, prices, pack
sizes, sign-in, consent, legal texts, calculation.

## States of the page

| Mode       | When                   | Thinks and changes | What visitors see |
| ---------- | ---------------------- | ------------------ | ----------------- |
| `on`       | default                | yes                | the chosen cards  |
| `stopped`  | the button on the page | no                 | the first cards   |
| `off`      | `SALES_AI=off`         | no                 | the first cards   |
| `no_store` | Redis does not answer  | no                 | the first cards   |

Counting goes on in all of them. Starting again brings the chosen cards back. An undo works only while the card of that
change still stands. Both reach visitors within minutes, because `/api/next-card` is cached for a short time.

The route answers a refused button with a key as `error.message` (`locked`, `stopped`, `off`, `moved_on`, `not_found`,
`not_saved`); `words.ts` turns it into a sentence. A run that counted but could not think (`no_money`, `ai_failed`) is no
refusal: the new view carries it in `state.lastRun.outcome`.

## Money and traces

`SALES_DAY_CAP_USD` and `SALES_MONTH_CAP_USD` are reserved before a call, so a full limit means no call. Each change,
undo, stop and start has a line in `AdminAuditLog` (`SALES_AUDIT`); changes by the run carry `AI_ACTOR`.
