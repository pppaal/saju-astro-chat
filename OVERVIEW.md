# System Overview

To find the file for a change, use [`docs/CODE_MAP.md`](docs/CODE_MAP.md). This page explains how the
parts fit together.

## Current Stack

- Web and API: Next.js App Router + TypeScript (`src/app`, `src/lib`)
- Database: Prisma + PostgreSQL (`prisma/schema.prisma`)
- AI: Claude via the Anthropic Messages API, called over raw HTTP (`fetch`) from
  Next.js API routes and streamed over SSE — no `@anthropic-ai/sdk`, no separate
  Python backend

## Runtime Topology

```text
Browser
  -> Next.js UI (App Router, server + client components)
  -> Next.js API routes
      -> Prisma / PostgreSQL
      -> Upstash Redis (cache + rate limit, with in-memory fallback)
      -> Claude (Anthropic Messages API over HTTP)
      -> Product outputs
          - deterministic Saju + astrology facts
          - calendar guidance (server-rendered)
          - SSE counselor / compatibility / tarot responses
```

## Destiny Stack In The Current System

There is no monolithic "destiny core". The system is built from two deterministic
calculation cores, a fact layer, a cross/fusion layer, and per-surface presenters.

Computation order for a request:

- `Birth data -> Saju core + Astrology core -> Facts -> Cross/fusion -> Surface presenter -> (optional) Claude prose`

Main entry points:

- Saju core: `src/lib/saju/saju.ts` (`calculateSajuData`)
- Astrology core: `src/lib/astrology/foundation/astrologyService.ts` (`calculateNatalChart`)
- Deterministic facts: `src/lib/destiny/sajuFacts.ts` (`collectSajuFacts`), `src/lib/destiny/astroFacts.ts` (`collectAstroFacts`)
- Saju ↔ astrology fusion: `src/lib/calendar-engine/extractors/cross-activation.ts` over `src/lib/calendar-engine/data/saju-astro-mapping.ts`
- Calendar engine: `src/lib/calendar-engine/index.ts` (`buildCalendar`) over `src/lib/calendar-engine/context/build.ts` (`buildNatalContext`)
- Destiny counselor context: `src/lib/destiny/counselorContext.ts` (`buildDestinyContext`), cached by `src/lib/destiny/counselorContextCache.ts` (`ensureCounselorContext`)
- Couple counselor context: `src/lib/compatibility/compatCounselorContext.ts` (`buildCompatCounselorContext`)
- Free couple report: `src/lib/compatibility/compatReport.ts` (`buildCompatReport`)
- Free report: `src/app/(main)/integrated-report/buildReportContext.ts` (`buildReportContext`)
- LLM streaming: `src/lib/llm/claude.ts` (`callClaude`, `callClaudeStream`) and `src/lib/llm/claudeSSE.ts` (`streamClaudeAsSSE`)

## Role Split

- Saju core: structural flow, element balance, long-cycle (대운/세운/월운/일진) pressure.
- Astrology core: natal chart, transits, returns, progressions, timing windows.
- Facts + cross layer: turn both cores into structured, deterministic facts and
  fuse them into shared meanings (`SAJU_ASTRO_MAPPINGS`).
- Calendar / counselor / compatibility / report: presentation only. They format,
  shape tone, and (for conversational surfaces) hand the facts to Claude for prose.

This split keeps surfaces from re-judging the same input differently: the same
birth data yields the same deterministic facts everywhere.

## Product Surfaces

### Calendar

- Server page: `src/app/calendar/page.tsx`
- Screen: `src/components/calendar/fortune/FortuneCalendar.tsx`
- Engine: `src/lib/calendar-engine/index.ts` (`buildCalendar`)

The first view is rendered on the server from `buildCalendar` output. Other months
come from `src/app/api/calendar/month/route.ts`; the words on the page are made in
`src/lib/calendar-engine/plain`. `CALENDAR_V2=off` brings the first calendar back.

### Destiny counselor

- API route: `src/app/api/counselor/realtime/route.ts` (POST, SSE)
- Context preload: `src/app/api/counselor/warm/route.ts`
- Session persistence: `src/app/api/counselor/session/{save,load,list}/route.ts`
- Prompt: `src/lib/prompts/destinyCounselorPrompt.ts` (`buildDestinyCounselorPrompt`)

The counselor builds (and caches) a stable + daily context via
`ensureCounselorContext`, assembles the system prompt, then streams Claude over
SSE. Billed per message; failed/empty streams auto-refund the charged credit.

### Compatibility counselor

- API route: `src/app/api/compatibility/counselor/route.ts` (POST, SSE)
- Result recovery: `src/app/api/compatibility/counselor/result/route.ts` (GET)
- Builders: `compatSajuFacts.ts`, `compatAstroFacts.ts`, `compatReport.ts`
- Prompt: `src/lib/prompts/compatibilityCounselorPrompt.ts`

### Tarot

- API route: `src/app/api/tarot/interpret-stream/route.ts` (POST, SSE)
- Result recovery: `src/app/api/tarot/interpret-stream/result/route.ts` (GET)

Long-form surfaces (compatibility, tarot) use
`src/lib/llm/claudeWithContinuation.ts` (`streamClaudeWithContinuation`) to
auto-continue when the model hits `max_tokens`.

## LLM Models

Which feature uses which model, how long its answers may be and how hard it thinks
stands in one table: `src/lib/config/llm-policy.ts`. A route passes the name of the
feature, never a model. The system prompt and the facts that do not change with the
day are cached at Anthropic for about an hour.

## Verifying The Current State

Run against the same revision rather than trusting any cached snapshot:

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # eslint
npm test            # vitest run (full suite)
```

The destiny release gate is `npm run ops:destiny:release`
(`typecheck` + `test:destiny:release`). See `docs/TESTING_AND_GUARDRAILS.md`
for the full set of CI gates and determinism goldens.

## Key Runtime Flags

- `ANTHROPIC_API_KEY`
- `DATABASE_URL`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- `RATE_LIMIT_FAIL_CLOSED` (deny when Redis is down; recommended for multi-instance)

See `.env.example` for the full list.

## Removed / Superseded

The following were part of an older "destiny-matrix" engine and have been removed.
Docs that referenced them have been rewritten or archived:

- `src/lib/destiny-matrix/*` (`runDestinyCore`, `buildCoreEnvelope`, `canonical`,
  `adapters`, `nextGenPipeline`, `counselorEvidence`, etc.)
- GraphRAG evidence (`graphRagEvidence`)
- Premium/themed AI report service (`ai-report/aiReportService`) and PDF report generation
- Routes `/api/destiny-map`, `/api/destiny-matrix`

## Reading Order For Engineers

1. `README.md`
2. `docs/CODE_MAP.md`, and the guide of the part you change (`docs/code-map/guides`)
3. `docs/DESTINY_ENGINE_ARCHITECTURE.md`
4. `docs/CALCULATION_SPEC.md`
5. `docs/TESTING_AND_GUARDRAILS.md`
