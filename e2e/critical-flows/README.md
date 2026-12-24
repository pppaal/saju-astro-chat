# Critical flows

Browser tests (Playwright) of sign-in, tarot, Saju, the couple counselor, credits, profile and
payment. They need a running site: `npm run dev`, or set `PLAYWRIGHT_BASE_URL`.

```bash
npm run test:e2e:critical                                              # all
npx playwright test e2e/critical-flows/05-credit-management.spec.ts    # one
```

- On a pull request only `09-stripe-checkout-flow.spec.ts` runs, together with
  `e2e/public-pages-smoke.spec.ts`. The other files can be old: run them before you trust them.
- `npm run test:e2e` is something else: API tests with vitest in `tests/e2e`.
