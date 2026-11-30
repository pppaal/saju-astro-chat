---
title: API Audit Report
tags: [reference, api, security, auto]
status: auto-generated
---

# API Audit Report

> ⚙️ 자동 생성 (`npm run audit:api`). 라우트 **인벤토리**는 [[api-routes]],
> 여기는 **보안 감사**(미들웨어·인증·검증·public mutation) 관점.

## Summary

- Total Next.js API routes: 92
- Uses middleware/guards: 87 (94.6%)
- Has validation signals: 63 (68.5%)
- Rate limited (guard or option): 86 (93.5%)
- Credit consumption configured: 8 (8.7%)
- Requires auth: 58 (63.0%)
- Requires token: 27 (29.3%)
- skipCsrf enabled: 3 (3.3%)
- Flags with a hand-checked reason: 15/15
- Undocumented flags: 0

## Method Distribution

- GET: 55
- POST: 58
- PUT: 0
- PATCH: 6
- DELETE: 5

## Missing Middleware (5)

- src/app/api/auth/[...nextauth]/route.ts [GET,POST] — Auth.js (NextAuth v5) handlers: Auth.js runs its own CSRF token and OAuth state/PKCE checks (the proxy skips CSRF for /api/auth on purpose). Sign-in is Google OAuth only, so there is no password endpoint to brute-force.
- src/app/api/compatibility/counselor/result/route.ts [GET] — Reconnect poll for a dropped stream: session required (401), the cache key is scoped to the session userId so another user's turnId finds nothing (ownership test with the real key function), turnId is zod-validated; read-only cache lookup.
- src/app/api/counselor/realtime/result/route.ts [GET] — Reconnect poll for a dropped stream: session required (401), the cache key is scoped to the session userId so another user's turnId finds nothing (ownership test with the real key function), turnId is zod-validated; read-only cache lookup.
- src/app/api/social/card/route.tsx [GET] — Public OG card image for social posts (no auth by design): direct IP rate limit 60/min, query is whitelisted (v) or length-capped (t, h, g), bg must be our own Blob store URL (isAllowedCardBg, no SSRF).
- src/app/api/tarot/interpret-stream/result/route.ts [GET] — Reconnect poll for a dropped stream: session required (401), the cache key is scoped to the session userId so another user's turnId finds nothing (ownership test with the real key function), turnId is zod-validated; read-only cache lookup.

## Missing Validation (4)

- src/app/api/admin/reconcile-activity/route.ts [GET] — Admin-only (createAdminGuard). days/limit are parsed as numbers and clamped to 1..90 / 1..20000 (pinned by adminReconcileActivity.route.test.ts); read-only report.
- src/app/api/social/card/route.tsx [GET] — Public OG card image for social posts (no auth by design): direct IP rate limit 60/min, query is whitelisted (v) or length-capped (t, h, g), bg must be our own Blob store URL (isAllowedCardBg, no SSRF).
- src/app/api/webhook/sentry/route.ts [POST] — The HMAC-SHA256 of the raw body (sentry-hook-signature, timing-safe) is the check; parseSentryIssue reads the signed payload and skips hooks without an issue.
- src/app/api/webhook/stripe/route.ts [POST] — stripe.webhooks.constructEvent verifies the signature and timestamp over the raw body; the signed event is the input. Event handling is a money path and is not changed by audits.

## Public Mutations (No Auth/Token) (6)

- src/app/api/auth/[...nextauth]/route.ts [GET,POST] — Auth.js (NextAuth v5) handlers: Auth.js runs its own CSRF token and OAuth state/PKCE checks (the proxy skips CSRF for /api/auth on purpose). Sign-in is Google OAuth only, so there is no password endpoint to brute-force.
- src/app/api/csp-report/route.ts [POST,GET] — Browser-sent CSP violation reports cannot carry auth: IP rate limit 100/min, 16KB cap (content-length and measured), zod schema, writes one log line only (no DB). GET is a health check.
- src/app/api/track/funnel/route.ts [POST] — Anonymous funnel beacon: IP rate limit 120/min, 4KB body cap, event allowlist (z.enum) plus optional fixed-value labels (pack id, surface, 1-10 cards; per-event allowlist) feeding an in-memory counter only.
- src/app/api/track/visit/route.ts [POST] — Anonymous page-view beacon: IP rate limit 240/min, 16KB body cap, zod; each row is bounded (path <=200, referrer host <=120, country <=8 chars) and PageView rows are swept by dataRetention.
- src/app/api/webhook/sentry/route.ts [POST] — Server-to-server webhook: authenticated by the raw-body HMAC, 200 skipped when not configured, listed in the proxy CSRF skip list (tests/app/api/webhook/sentry).
- src/app/api/webhook/stripe/route.ts [POST] — Server-to-server webhook: Stripe signature over the raw body, livemode check in production, eventId idempotency log (StripeEventLog).

## Notes

- This report uses static pattern detection. Manual verification is required.
- Guard usage implies rate limiting by default, but custom overrides may change behavior.
- Validation detection includes Zod imports, validation helpers, and stream schemas; some manual validation may be missed.
- Missing validation only flagged when the route parses body or query input.
- Inline auth (getServerSession + a 401 response) counts as requiring auth for routes that bypass withApiMiddleware.
- Each flag shows its hand-checked reason from `documentedExceptions` in scripts/audit-api-routes.mjs, or UNDOCUMENTED. `node scripts/audit-api-routes.mjs --check --dry` fails on undocumented flags or stale exceptions (tests/scripts/auditApiRoutes.test.ts).
