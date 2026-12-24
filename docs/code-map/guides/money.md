# Guide: money

Credits, Stripe, refunds. Read this before you change a price, a charge, a refund or the webhook.

## What hangs together

- The balance is the smaller of two numbers: the counter (UserCredits) and the lots that are still valid (BonusCreditPurchase). They change together, in one transaction, only in `src/lib/credits`.
- Bought credits come in through two doors: the webhook (`src/app/api/webhook/stripe/route.ts`), and by hand when the webhook missed a payment (/admin/reconcile with `src/app/api/admin/reconcile-purchase/route.ts`; on the command line `npm run reconcile:stripe`). Both hand `addBonusCredits` the payment number of Stripe, which counts once. Change a rule in all of them. The page /success just waits.
- Reading the balance of a new person writes the sign-up credits: a GET that writes.

## The order in a paid route

1. Look for words of self-harm (chat and tarot). Such a question is never charged.
2. Check the balance (402 when it is empty).
3. `claim()` with a key made of user, turn and `idemContentTag`. Not first = give the kept answer, no charge.
4. `consumeCredits`. When it fails, `release()` the key, so that the next try is charged like the first.
5. Do the work. When it fails, `refundCreditsOnce` with the same key, on every way out.

Copy `src/app/api/year-report/route.ts`; its header explains each case.

## Never

- Never "look first, then write": two tabs do both. Create the row as the lock, then act.
- Never answer "success" to Stripe after a database error: throw, and Stripe sends the event again.
- Never write a pack size or a price outside `src/lib/config/pricing.ts` and `src/lib/config/creditCosts.ts`.
- Never change only one refund route: `src/app/api/me/refund-credit-pack/route.ts` and the one in admin hold the same formula.

## A new paid route also belongs into

`CREDIT_MUTATING_ROUTES` in `src/lib/api/ApiClient.ts` (or the badge shows the old balance), both lists in `tests/paid-routes-money-guards.test.ts`, and `src/lib/admin/ledgerLabels.ts` for each new refund reason.

## Careful

- Read the comments in `src/lib/api/idempotency.ts` before you change `claim()`.
- `scripts/mirror-credit-packs-to-test.mjs` holds old pack sizes: do not trust its amounts.
- What stands twice here, and when to join it: `docs/REFACTOR_PLAN.md`.

Check (about 1 minute): `npx vitest run tests/lib/credits tests/lib/payments tests/lib/stripe tests/app/api/webhook tests/app/api/checkout tests/app/api/me tests/paid-routes-money-guards tests/idempotency-owner-key-consistency`
