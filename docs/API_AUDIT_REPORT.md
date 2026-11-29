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
- Has validation signals: 61 (66.3%)
- Rate limited (guard or option): 86 (93.5%)
- Credit consumption configured: 8 (8.7%)
- Requires auth: 53 (57.6%)
- Requires token: 27 (29.3%)
- skipCsrf enabled: 3 (3.3%)

## Method Distribution

- GET: 55
- POST: 58
- PUT: 0
- PATCH: 6
- DELETE: 5

## Missing Middleware (5)

- src/app/api/auth/[...nextauth]/route.ts [GET,POST]
- src/app/api/compatibility/counselor/result/route.ts [GET]
- src/app/api/counselor/realtime/result/route.ts [GET]
- src/app/api/social/card/route.tsx [GET]
- src/app/api/tarot/interpret-stream/result/route.ts [GET]

## Missing Validation (6)

- src/app/api/admin/reconcile-activity/route.ts [GET]
- src/app/api/admin/social/drafts/route.ts [GET]
- src/app/api/admin/social/generate/route.ts [POST]
- src/app/api/social/card/route.tsx [GET]
- src/app/api/webhook/sentry/route.ts [POST]
- src/app/api/webhook/stripe/route.ts [POST]

## Public Mutations (No Auth/Token) (8)

- src/app/api/auth/[...nextauth]/route.ts [GET,POST]
- src/app/api/counselor/realtime/route.ts [POST]
- src/app/api/counselor/warm/route.ts [POST]
- src/app/api/csp-report/route.ts [POST,GET]
- src/app/api/track/funnel/route.ts [POST]
- src/app/api/track/visit/route.ts [POST]
- src/app/api/webhook/sentry/route.ts [POST]
- src/app/api/webhook/stripe/route.ts [POST]

## Notes

- This report uses static pattern detection. Manual verification is required.
- Guard usage implies rate limiting by default, but custom overrides may change behavior.
- Validation detection includes Zod imports, validation helpers, and stream schemas; some manual validation may be missed.
- Missing validation only flagged when the route parses body or query input.
