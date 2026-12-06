# .engine-split (temporary — remove before the PR is marked ready)

Planning notes for the engine-only PR (PR #1704's engine onto main, live UI unchanged).
Kept in the branch only so the work survives the session container.

- PLAN.md / CRITIQUE.md — the migration plan and its review (apply both)
- manifest.json — every file PR #1704 changes, classified
- expected-text.md — user-visible text changes the engine files cause
- 04-expected-red.json — tests still red, and the step that turns them green
- xcheck/ — 子初換日 prototype patch and the external cross-check test draft
- ENGINE-AUDIT-REPORT.md / engine-audit-findings.json — the audit that motivated this

Status at this commit: PLAN steps 0-4 done (committed). Step 5 (callers) is work in
progress: 5a calendar and 5b counselor/compat/keyday done, 5c report in progress,
5d astrology + H1/H2/M4 not started. Then steps 6-9 and review.
