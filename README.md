<div align="center">

<img src="public/logo.png" alt="DestinyPal logo" width="112" />

# DestinyPal

**Saju · Astrology · Tarot · AI counseling — built on a deterministic destiny engine, not a prompt wrapper.**

[![CI](https://github.com/pppaal/saju-astro-chat/actions/workflows/ci.yml/badge.svg)](https://github.com/pppaal/saju-astro-chat/actions/workflows/ci.yml)
[![PR Checks](https://github.com/pppaal/saju-astro-chat/actions/workflows/pr-checks.yml/badge.svg)](https://github.com/pppaal/saju-astro-chat/actions/workflows/pr-checks.yml)
[![Security Scan](https://github.com/pppaal/saju-astro-chat/actions/workflows/security.yml/badge.svg)](https://github.com/pppaal/saju-astro-chat/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Claude](https://img.shields.io/badge/AI-Claude-D97757?logo=anthropic&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)

[**Live demo → destinypal.com**](https://destinypal.com) &nbsp;·&nbsp; [Code map](docs/CODE_MAP.md) &nbsp;·&nbsp; [Documentation](docs/README.md) &nbsp;·&nbsp; [Architecture](docs/DESTINY_MATRIX.md)

</div>

---

## Why DestinyPal

Most "AI fortune" apps are a thin wrapper around a single prompt: they paste a birth date into an LLM and hope. DestinyPal is the opposite. The **judgment** — which signals matter, how Saju and astrology reinforce or contradict each other, what the timing is — is computed by a **deterministic engine** in code. The LLM only puts that judgment into warm, readable language.

That split is the whole point:

- **Reproducible.** The same input yields the same verdict — it's code, not vibes.
- **One source of truth, many surfaces.** The same deterministic Saju + astrology facts power the calendar, the counselors, and the reports, so they never disagree with each other.
- **Honest money model.** Credits are charged once per result, failed AI streams refund automatically, and pack sizes have a single source of truth.

## Screenshots

<p align="center">
  <img src="docs/assets/home.jpg"  width="32%" alt="Home — AI destiny chat over a constellation sky" />
  <img src="docs/assets/tarot.jpg" width="32%" alt="Tarot — deck & spread picker with streamed readings" />
  <img src="docs/assets/about.jpg" width="32%" alt="About — Saju, astrology and tarot on one screen" />
</p>

## Features

- **Saju (사주)** — Korean four‑pillars chart, ten gods, luck pillars, and current timing.
- **Western astrology** — natal chart, transits, returns, and advanced techniques.
- **Tarot** — multiple spreads with streamed, personalized interpretations.
- **AI counselors** — a unified **Destiny (운명)** counselor and a **Compatibility (궁합)** counselor that fuse Saju + astrology into one conversation.
- **Fortune calendar** — day‑level "good / neutral / careful" guidance from the same engine.

## Tech stack

| Layer              | Choice                                                       |
| ------------------ | ------------------------------------------------------------ |
| Framework          | Next.js 16 (App Router) · React 19 · TypeScript              |
| AI                 | Claude (Anthropic Messages API over HTTP), streamed over SSE |
| Auth               | Auth.js v5 (NextAuth) — Google sign‑in (JWT sessions)        |
| Payments           | Stripe one‑time **credit packs** (no subscriptions)          |
| Data               | Prisma 7 + PostgreSQL                                        |
| Cache / rate limit | Upstash Redis + in‑memory fallback                           |
| Tests              | Vitest · Playwright E2E · k6 load tests                      |

## Architecture

There is no single "god" engine. Two deterministic calculation cores (Saju and
Western astrology) produce structured **facts**; a cross layer fuses them; and
thin per-surface presenters render those facts for the calendar, counselors, and
reports. Only the conversational surfaces call Claude — and only to turn
already-decided facts into prose.

```mermaid
flowchart LR
    IN[Birth data / question] --> SAJU[Saju core<br/>calculateSajuData]
    IN --> ASTRO[Astro core<br/>calculateNatalChart]
    SAJU --> FACTS
    ASTRO --> FACTS
    subgraph FACTS["Deterministic facts + fusion"]
      direction LR
      SF[sajuFacts / astroFacts] --> CR[cross-activation]
    end
    FACTS --> CAL[Calendar · buildCalendar]
    FACTS --> CNS[Destiny counselor · buildDestinyContext]
    FACTS --> CMP[Couple counselor · buildCompatCounselorContext]
    FACTS --> REP[Free reports · buildReportContext, buildCompatReport]
    CNS --> LLM[Claude · SSE]
    CMP --> LLM
```

| Layer                     | Entry point                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| Saju core                 | `src/lib/saju/saju.ts` — `calculateSajuData()`                                                         |
| Western astrology core    | `src/lib/astrology/foundation/astrologyService.ts` — `calculateNatalChart()`                           |
| Deterministic facts       | `src/lib/destiny/sajuFacts.ts`, `src/lib/destiny/astroFacts.ts`                                        |
| Saju ↔ astrology fusion   | `src/lib/calendar-engine/extractors/cross-activation.ts` (+ `data/saju-astro-mapping.ts`)              |
| Calendar engine           | `src/lib/calendar-engine/index.ts` — `buildCalendar()` over `buildNatalContext()`                      |
| Destiny counselor context | `src/lib/destiny/counselorContext.ts` — `buildDestinyContext()` (cached by `counselorContextCache.ts`) |
| Couple counselor context  | `src/lib/compatibility/compatCounselorContext.ts` — `buildCompatCounselorContext()`                    |
| Free couple report        | `src/lib/compatibility/compatReport.ts` — `buildCompatReport()`                                        |
| Free report               | `src/app/(main)/integrated-report/buildReportContext.ts` — `buildReportContext()`                      |
| Claude streaming          | `src/lib/llm/claude.ts` + `src/lib/llm/claudeSSE.ts` — `streamClaudeAsSSE()`                           |

The cores decide the judgment deterministically; calendar, counselor,
compatibility, and report layers are presentation only. The calendar is rendered
server-side (`src/app/calendar/page.tsx`); the counselor, compatibility, and
tarot surfaces stream Claude output over SSE.

## Quick start

```bash
npm ci                       # install
cp .env.example .env.local   # configure environment
npm run db:migrate           # apply Prisma migrations
npm run dev                  # start the app at http://localhost:3000
```

### Required environment variables

Minimum for local development (`npm run check:env` says what is missing):

```
DATABASE_URL
NEXTAUTH_SECRET
NEXTAUTH_URL
NEXT_PUBLIC_BASE_URL
TOKEN_ENCRYPTION_KEY
PUBLIC_API_TOKEN
ADMIN_API_TOKEN
CRON_SECRET
ANTHROPIC_API_KEY
```

Production additionally needs Stripe (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, credit‑pack price IDs), Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`), and Google OAuth credentials. Optional: `RATE_LIMIT_FAIL_CLOSED=true` denies requests (instead of using the per‑instance in‑memory fallback) when Redis is down — recommended for multi‑instance/serverless. See `.env.example` for the full list.

## Auth & credits

- **Sign‑in:** Google. There is no password login.
- **Credits:** one‑time packs via Stripe Checkout. What a pack holds and costs is defined once, in [`src/lib/config/pricing.ts`](src/lib/config/pricing.ts) (also used by the Stripe webhook); what one use costs in [`src/lib/config/creditCosts.ts`](src/lib/config/creditCosts.ts).
- **Paid surfaces:**
  - **Tarot** — `POST /api/tarot/interpret-stream` and `POST /api/tarot/followup`
  - **Destiny counselor** — `POST /api/counselor/realtime`, billed **per message**
  - **Compatibility counselor** — `POST /api/compatibility/counselor`, billed **per message**
  - **2027 report** — `POST /api/year-report`, once per report
- **Refunds:** an answer that fails or comes back empty refunds the charged credits by itself.

## Numbers

They change every week, so they stand in documents that are made from the code (`npm run docs:sync`):

- [`docs/CODE_MAP.md`](docs/CODE_MAP.md) — every part of the code: where to start, how big it is, which pages and routes use it, how to check a change
- [`docs/reference/health-dashboard.md`](docs/reference/health-dashboard.md) — routes, tests, services
- [`docs/reference/api-routes.md`](docs/reference/api-routes.md) — the list of all API routes

## Quality engineering

The deterministic-engine claim is enforced, not aspirational:

- **Determinism goldens** lock the Saju and astrology verdicts (same birth data ⇒ the same judgment), and four pillars are compared with an independent library.
- **Every pull request** runs types, lint, all unit tests with coverage floors (auth, credits, payments and security have their own), the production build, the engine release gate, a few Playwright files, an accessibility check, a scan for secrets and a check of the packages. What runs when: [`.github/workflows/README.md`](.github/workflows/README.md).
- **Money paths are locked**: Stripe webhook idempotency and replay tests, refund rules, refund after a failed answer, races between two tabs.
- **Docs drift gate**: the generated documents and the code map fail the tests when they no longer fit the code.

```bash
npm run check:changed   # only the checks that belong to your change
npm run check:all       # lint, encoding, types, all tests: run before a pull request
```

## Documentation

- [`CLAUDE.md`](CLAUDE.md) — start here: orientation for contributors and AI agents
- [`docs/CODE_MAP.md`](docs/CODE_MAP.md) — which file to open for which change, what must not break, how to check it
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — setup, branch/PR workflow, required checks
- [`docs/README.md`](docs/README.md) — documentation hub
- [`docs/DESTINY_MATRIX.md`](docs/DESTINY_MATRIX.md) — destiny engine architecture
- [`docs/CALCULATION_SPEC.md`](docs/CALCULATION_SPEC.md) — calculation spec
- [`docs/TAROT_OVERVIEW.md`](docs/TAROT_OVERVIEW.md) — tarot routes, prompts, and assets
- [`docs/API_AUDIT_REPORT.md`](docs/API_AUDIT_REPORT.md) — generated per‑route audit

## License

[MIT](LICENSE) © 2026 DestinyPal
