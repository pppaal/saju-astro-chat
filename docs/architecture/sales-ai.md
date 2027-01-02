---
title: 매출 AI (Sales AI)
tags: [architecture, admin, metrics]
status: living
---

# Sales AI

Counts what visitors do with the five products and which way they came in, names the step where a product loses people,
and lets a model choose between things a person wrote: once a week small ones, once a month the page all posts lead to.
Code checks later what a change brought and takes it back when it brought less. One page in the admin shows everything
and can undo or stop it.

**Code counts, decides what is allowed and judges the result. The model only explains the numbers and picks from a
list.**

## Parts

| File                               | What it does                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `src/lib/sales/types.ts`           | The contract: products, steps, places, labels, kept state, limits, audit names                    |
| `src/lib/sales/names.ts`           | What products, places, labels and steps are called, for the page and for the model                |
| `src/lib/sales/report.ts`          | Puts the whole report together out of the counting files below                                    |
| `src/lib/sales/count.ts`           | People per product and step                                                                       |
| `src/lib/sales/products.ts`        | Which page, charge, event and purchase belongs to which product                                   |
| `src/lib/sales/labels.ts`          | Which way people came in and how far they went that day; the page behind the profile link         |
| `src/lib/sales/payWindows.ts`      | Can people pay (price, currency, wallets), and what became of the payment windows. Reads only     |
| `src/lib/sales/answers.ts`         | Paid answers that failed or never came                                                            |
| `src/lib/sales/watch.ts`           | Payments without credits. The plan names them first                                               |
| `src/lib/sales/unread.ts`          | The report before anything is counted: everything `unread`, never 0                               |
| `src/lib/sales/windows.ts`         | The Eastern days and months                                                                       |
| `src/lib/sales/leak.ts`            | Where a product loses people, and the chance of a week without a sale                             |
| `src/lib/sales/cards.ts`           | The written cards and the line on the 2027 page, English and Korean                               |
| `src/lib/sales/levers.ts`          | Which value of a place is served on a day                                                         |
| `src/lib/sales/allowed.ts`         | Which values may be picked today                                                                  |
| `src/lib/sales/verdict.ts`         | Did a change bring more or fewer? By rule, never by the model                                     |
| `src/lib/sales/workOrders.ts`      | The fixed list of bigger jobs for a repair session, and when each of them fits                    |
| `src/lib/sales/run.ts`             | The daily run: count, judge, decide whether to think, apply at most one pick                      |
| `src/lib/sales/month.ts`           | The review on the first Monday of a month                                                         |
| `src/lib/sales/think.ts`           | One call of the model: `prompt.ts` writes the question, `answer.ts` checks the answer             |
| `src/lib/sales/claims.ts`          | Part of the check: does a number, a date or a leak the text names agree with the report           |
| `src/lib/sales/wording.ts`         | Part of the check: promises, prices, pressure, invented facts                                     |
| `src/lib/sales/soon.ts`            | Time limits, so that a database or Redis that hangs holds nothing up                              |
| `src/lib/sales/spend.ts`           | The money: reserved before a call, settled after it                                               |
| `src/lib/sales/store.ts`           | Everything kept in Redis: values, changes, plans, months, stop switch. The only file with the key |
| `src/app/api/cron/sales-ai`        | Starts the run once a day                                                                         |
| `src/app/api/next-card`            | Public: which value stands at the four places on the site                                         |
| `src/components/site/NextCard.tsx` | The card after a free result                                                                      |
| `src/app/2027/YearOffer.tsx`       | The line at the top of the free 2027 result                                                       |
| `src/app/api/admin/sales`          | `GET` the view; `POST` `stop`, `start`, `analyze`, `undo`                                         |
| `src/app/admin/sales`              | The page "매출 AI"; its sentences are in `words.ts` and the files named `...Words.ts`             |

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
- **Ways in.** Every post has one label, which is the `utm_campaign` of its link: `toon_*` (comics), `product_*` (example
  cards). Beside them stand `bio` (the link in a profile), `search`, `other` and `none`. A way in counts people of one UTC
  day, because the visitor mark ends with the day; what somebody did on another day cannot be joined to it. Written posts
  (`text_*`) have no link, so they have no arrivals.
- `few` (not enough people), `new` (not counted for the whole time yet) and `unread` are never told as good news.

## The six places

| Place          | What it changes                                  | Rests   | Picked in        |
| -------------- | ------------------------------------------------ | ------- | ---------------- |
| `calendar`     | The card below the free month                    | 7 days  | the week         |
| `couple`       | The card below the free couple report            | 7 days  | the week         |
| `daily`        | The card below the daily card                    | 7 days  | the week         |
| `year_top`     | The line at the top of the free 2027 result      | 14 days | the week         |
| `post_example` | What the example card of the day shows           | 14 days | the week         |
| `post_goal`    | The page all posts and the profile links lead to | 28 days | the month review |

- The first value of each place (`FIRST_VALUES`) is what stood there before the AI. It is served whenever the AI is off,
  stopped or cannot read what it kept. `START_VALUES` are written once, on the first run.
- Limits (`allowed.ts`): `CHANGES_PER_DAY`, `CHANGES_PER_WEEK` over all places, `REST_DAYS` per place. A value that was
  taken back is never offered again. A sale protects the places on its way for `SALE_PROTECTS_DAYS`. A value that fewer
  than `LEAK_MIN_PEOPLE` people saw is left alone.
- What is served can differ from what is kept (`levers.ts`): after `YEAR_POSTS_UNTIL`, or while the 2027 report is not on
  sale, nothing leads there.
- The line on the 2027 page takes its numbers from `pricing.ts` and `YEAR_REPORT_PRICE_CREDITS`, never buys anything and
  only jumps to the buy card. It is gone once the buy card is on the screen.
- Posts read `postGoal(day)` and `postExample(day)`. They never see the state itself.

## Verdicts

When the rest of a changed place is over, `verdict.ts` compares as many days before as after, once. Hours in which no
button worked are left out. Cards and the 2027 line are judged by presses among the people who saw them, posts only by
how many people came. `fewer` puts the old value back by itself: what stood there before the change. Where that cannot
be served any more (the 2027 page is over or not on sale), the first value, unless that one did worse or was taken back. Most answers are `too_few` or `cannot_tell`, and the page
says so: **with few visitors there are reasons, not proof.** When something else changed in the same days
(`FIXED_CHANGES`, for example more places on Threads), nobody can say which of the two it was.

Likes, followers and new people per network are shown on the page (`SalesView.reach`) and used nowhere: not in the
report, not in the question to the model, not in a verdict. `guard.test.ts` refuses such an import.

## The month

On the first Monday of a month, US Eastern, the same run reviews the last full month instead of thinking about the week.
A review that was missed is made up by the next run. It may pick `post_goal`, names one bigger job, and says what helped,
what did not and what nobody can tell. One small row per month (`MonthRow`) is written once and kept without an end, also
after the raw rows are cleaned up. A month that was not counted from its first day is marked and not compared. A month in
which no run worked at all is never made up: only the month before is reviewed. After two full months without a sale
although enough people came (`EMPTY_MONTHS`) the review has to propose another product or price. January 2027 was not
counted from its first day, so that cannot come before the review in April. The machine never changes a price, a pack or
credits.

## Jobs for a repair session

What no place can change is written down as a job (`workOrders.ts`). Code decides which jobs fit, the model names one by its
number, and the counts beside it come from the report. **The order stands on the page, and nothing starts by itself.** The
store has a field for the time a session last read the orders (`ordersReadAt`). While it is empty or older than
`ORDERS_READ_DAYS`, the page says that nobody has picked the order up and offers to copy it. After that it says when a
session read this order, or that it will find it next time; the same job asked for again is no new one. Only while somebody does read
them does the AI stop offering small changes after 14 days without a sale.

## What the model writes

Everything the model writes for the admin is checked sentence by sentence (`answer.ts`). A part that fails is replaced by
a sentence from code, and the page says so.

Out of reach by construction, and checked by `tests/lib/sales/guard.test.ts`: charges, refunds, checkout, prices, pack
sizes, sign-in, consent, legal texts, calculation.

## The page

The first screen answers four questions: did anything sell, how many people came, what did the AI change, is anything
broken. Under them stand this week and the direction of this month in one line each. Everything else is a closed fold with
its most important number in the heading: products, what changed (with undo), ways in and networks, paying and answers, the
job for Claude, months, the analysis. A payment setup that is wrong stands above all of it, and only then.

Above the folds and inside them a missing number is a word, never 0.

| Mode       | When                   | Thinks and changes | What visitors see | Comics, cards and texts |
| ---------- | ---------------------- | ------------------ | ----------------- | ----------------------- |
| `on`       | default                | yes                | the chosen values | go out by the rules     |
| `stopped`  | the button on the page | no                 | the first values  | new ones wait for a tap |
| `off`      | `SALES_AI=off`         | no                 | the first values  | new ones wait for a tap |
| `no_store` | Redis does not answer  | no                 | the first values  | new ones wait for a tap |

Counting goes on in all of them. Starting again brings the chosen values back. An undo works only while the value of
that change still stands. Both reach visitors within minutes, because `/api/next-card` is cached for a short time.

The route answers a refused button with a key as `error.message` (`locked`, `stopped`, `off`, `moved_on`, `not_found`,
`not_saved`); `words.ts` turns it into a sentence. A run that could not think (`unread`, `no_money`, `ai_failed`) is no
refusal: the new view carries it in `state.lastRun.outcome`. Only `analyze` counts again; stop, start and undo answer
without waiting for the database.

## Money and traces

The worst case of a call is reserved before it, within `SALES_DAY_CAP_USD` and `SALES_MONTH_CAP_USD`, so a full limit
means no call. The button has smaller limits on the same counters (`ASKED_DAY_CAP_USD`, `ASKED_MONTH_CAP_USD`), so it
never takes the money of the Mondays. The month review stays inside the same limits. When the numbers cannot be read, nothing is asked and nothing is paid.

Each change, undo, stop and start has a line in `AdminAuditLog` (`SALES_AUDIT`); changes by the run carry
`AI_ACTOR`. A change of the machine itself that no place can undo is noted once (`noteFixedChange`), too.
