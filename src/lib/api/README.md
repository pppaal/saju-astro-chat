# What every API route uses

- `middleware/`: `withApiMiddleware` wraps a route; `guards.ts` has ready-made rules for who may call
  it and how often. `context.ts` holds the checks in their order.
- `errorHandler.ts`: `createErrorResponse`, for routes without the wrapper.
- `zodValidation/`: input rules, one file per topic. `astrology-validation.ts` and `validator.ts` are
  older and only kept for the routes that use them. New rules go to `zodValidation/`.
- `idempotency.ts`, `chargedRefund.ts`: charge once, give back once.
- `counselorReplayCache.ts`: the same question again gets the stored answer without a new charge.
- `photoHostAllowlist.ts`: which addresses a stored picture may have.
- `ApiClient.ts`: `apiFetch`, with which pages call our own routes. `index.ts` is only for pages.

What must not break and how to check it: `docs/CODE_MAP.md` and `docs/code-map/guides/money.md`.
