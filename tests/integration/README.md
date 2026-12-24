# Integration tests

`npm run test:integration` needs a real database that may be emptied: `TEST_DATABASE_URL` in
`.env.local`. Make its tables with `scripts/setup-test-db.sh` (Windows: `scripts/setup-test-db.ps1`).
Without it `DATABASE_URL` is used, so set the first one. Without any database the tests are left out.

- `npm test` never runs this folder.
- The five files load `setup.ts` and Prisma, not the code of the product. They prove that the tables
  work, not that credits, sign-in or referrals do. For those: `tests/lib/credits`, `tests/app/api`.
