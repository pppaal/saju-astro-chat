# GitHub workflows

What runs when, and what it needs. The files are short enough to read: open the one that failed.
`tests/workflows/workflows-smoke.test.ts` fails when a workflow names a command or a file that is gone.

## On a pull request

| File                    | What it checks                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pr-checks.yml`         | Title (`feat: …`), eslint on changed files, no `console.log`, types, unit and integration tests, build, size of the pages, destiny release gate, coverage. Skips drafts. |
| `ci.yml`                | Settings, lint, broken letters, types, destiny gates, smoke set, accessibility, build, API tests against a running server.                                               |
| `e2e-browser.yml`       | Pages in a real browser. The mobile layout job may fail without stopping the merge.                                                                                      |
| `security.yml`          | Packages with a published fault, secrets in the code.                                                                                                                    |
| `owasp-zap.yml`         | A scanner looks at the running dev server.                                                                                                                               |
| `accessibility.yml`     | Only when `src/components`, `src/app` or `tests/a11y` change.                                                                                                            |
| `performance-tests.yml` | Only when `src`, `tests/performance` or the packages change.                                                                                                             |

There is no workflow for previews: Vercel makes them.

## After the merge

- Vercel deploys main by itself (`vercel.json`); its build runs the database migrations first
  (`npm run vercel-build`).
- `deploy-production.yml` runs the checks and a build once more. Its own deploy, migrations and the
  look at the live address run only if the secret `VERCEL_TOKEN` is set. `[skip-deploy]` in the last
  commit message stops this workflow, not Vercel.
- `ci.yml`, `e2e-browser.yml` and `accessibility.yml` run again on main.

## By the clock (UTC)

| File                    | When                                                        |
| ----------------------- | ----------------------------------------------------------- |
| `destiny-nightly.yml`   | every day 18:00: all tests in shards, the full destiny gate |
| `accessibility.yml`     | every day 02:00                                             |
| `security.yml`          | Sunday 00:00                                                |
| `owasp-zap.yml`         | Sunday 00:00                                                |
| `slo-report.yml`        | Monday 02:00                                                |
| `performance-tests.yml` | Monday 02:00                                                |

By hand only: `build-city-names-kr.yml` (Korean city names from GeoNames).

## Secrets (Settings, Secrets and variables, Actions)

Without a secret the checks use a harmless stand-in. These have none:

| Secret                    | Without it                                     |
| ------------------------- | ---------------------------------------------- |
| `VERCEL_TOKEN`            | `deploy-production.yml` only checks and builds |
| `PRODUCTION_DATABASE_URL` | with a `VERCEL_TOKEN`: its migration job fails |
| `CODECOV_TOKEN`           | no coverage upload                             |

The API tests of `ci.yml` use the database that the job starts itself, never `DATABASE_URL`: one of
them runs the job that resets credits.
