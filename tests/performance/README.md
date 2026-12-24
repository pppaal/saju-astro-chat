# Load tests

All of them need a running site (`npm run dev`, or a build) and never the live one.

- `k6/`: load with [k6](https://k6.io), which is installed separately. `npm run test:load:basic`
  (4 min), `stress`, `spike`, `endurance` (35 min), `realistic`, `event`. What each one does:
  `k6/README.md`.
- `check-server.js`: is the site up? `npm run test:performance:check`.
- `web-vitals.test.ts`: `npm run test:performance`. It compares typed numbers with each other and
  loads no code of the product.
- By itself: `.github/workflows/performance-tests.yml`, every Monday and on pull requests.
