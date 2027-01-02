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

| File                               | What it does                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `src/lib/sales/types.ts`           | The contract: products, steps, cards, kept state, limits, audit names                   |
| `src/lib/sales/names.ts`           | What products, places and steps are called, for the page and for the model              |
| `src/lib/sales/report.ts`          | Counts people per product and step, out of the two files below                          |
| `src/lib/sales/count.ts`           | The queries. Read only                                                                  |
| `src/lib/sales/products.ts`        | Which page, charge, event and purchase belongs to which product                         |
| `src/lib/sales/windows.ts`         | The Eastern days                                                                        |
| `src/lib/sales/leak.ts`            | Where a product loses people, and the chance of a week without a sale                   |
| `src/lib/sales/cards.ts`           | The written cards, English and Korean                                                   |
| `src/lib/sales/run.ts`             | The daily run: count, decide whether to think, apply at most one pick                   |
| `src/lib/sales/allowed.ts`         | Which cards may be picked today                                                         |
| `src/lib/sales/think.ts`           | One call of the model: `prompt.ts` writes the question, `answer.ts` checks the answer   |
| `src/lib/sales/claims.ts`          | Part of the check: does a number, a date or a leak the text names agree with the report |
| `src/lib/sales/wording.ts`         | Part of the check: promises, prices, pressure, invented facts                           |
| `src/lib/sales/soon.ts`            | Time limits, so that a database or Redis that hangs holds nothing up                    |
| `src/lib/sales/spend.ts`           | The money: reserved before a call, settled after it                                     |
| `src/lib/sales/watch.ts`           | Counts payments without credits. The plan names them first                              |
| `src/lib/sales/store.ts`           | What is kept in Redis: card per place, changes, last plan, stop switch                  |
| `src/app/api/cron/sales-ai`        | Starts the run once a day                                                               |
| `src/app/api/next-card`            | Public: which card stands at each place                                                 |
| `src/components/site/NextCard.tsx` | The card after a free result                                                            |
| `src/app/api/admin/sales`          | `GET` the view; `POST` `stop`, `start`, `analyze`, `undo`                               |
| `src/app/admin/sales`              | The page "매출 AI"; every sentence of it is in `words.ts`                               |

## Counting

- Days are whole US Eastern days that have ended; today is shown apart.
- Every step is a number of people, `sold` a number of purchases. Each step is counted on its own, so the numbers
  stand side by side and are never subtracted on the page.
- A number that is missing says why: `unread` (the query failed), `none` (the product has no such step), `new` (the
  event is younger than the window). The page writes a word for each. Missing is never 0.
- `pressed` is everybody who went on to a next step, free or paid. Who is already at the payment window or used credits
  is in it, also without a press we could count.
- `stopped` is who saw the sign-in window and did not sign in that day. Who may have signed in where we cannot see it is
  `unclear` and left out of the comparison: moved on from an app that blocks Google, or saw the window in the last half
  hour before the visitor mark changes.
- Each question to the database has a time limit, and all of them together have one. What is late is `unread`.
- A leak is named only from `LEAK_MIN_PEOPLE` people on, and only when clearly fewer go on than `LEAK_PAIRS` expects.
  Those shares are our own guesses, so the page says "막힌 것 같은 곳". Tarot has no `got` in this rule, because its card
  of the day is one of two ways into the product.
- `few` (not enough people), `new` (not counted for the whole time yet) and `unread` are never told as good news.

## The one lever

The card below a free result: calendar, free couple report, daily card (`CARDS_AT`). The first card of each place is
what stood there before. The model picks an id from the allowed list; it never writes text a visitor sees. Limits:
`PLACE_REST_DAYS`, `CHANGES_PER_DAY`, `CHANGES_PER_WEEK`. A place whose present card fewer than `LEAK_MIN_PEOPLE` people
saw is left alone. An undone card is not offered again.

Everything the model writes for the admin is checked sentence by sentence (`answer.ts`). A part that fails is replaced by
a sentence from code, and the page says so.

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
`not_saved`); `words.ts` turns it into a sentence. A run that could not think (`unread`, `no_money`, `ai_failed`) is no
refusal: the new view carries it in `state.lastRun.outcome`. Only `analyze` counts again; stop, start and undo answer
without waiting for the database.

## Money and traces

The worst case of a call is reserved before it, within `SALES_DAY_CAP_USD` and `SALES_MONTH_CAP_USD`, so a full limit
means no call. The button has smaller limits on the same counters (`ASKED_DAY_CAP_USD`, `ASKED_MONTH_CAP_USD`), so it
never takes the money of the Mondays. When the numbers cannot be read, nothing is asked and nothing is paid.

Each change,
undo, stop and start has a line in `AdminAuditLog` (`SALES_AUDIT`); changes by the run carry `AI_ACTOR`.
