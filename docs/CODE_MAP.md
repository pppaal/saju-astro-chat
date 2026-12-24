# Code map

Where things are, what must not break, and how to check a change. Written for people and AI
agents who open this repository for the first time.

**How to use it.** It is too long for one read. Look for your subject in the first list, or print
the names of the areas and then only the one you need:

```bash
grep -n '^### ' docs/CODE_MAP.md
sed -n '/^### Saju/,/^### /p' docs/CODE_MAP.md
```

**How to check a change**, from quick to sure:

1. While you work: the command under "Check" in the area. Seconds to a few minutes. It says nothing
   about types.
2. Before every commit: `npm run check:changed`. Lint, format, types, the guards, the tests that
   load your change, and all known results (`tests/golden`) when the change is in the calculations.
   3 to 8 minutes on a busy machine. At the end it lists what it did not check.
3. Before a pull request: what step 2 listed, or `npm run check:all`. The pull request runs the
   tests, the types and the build again.

How to read an entry:

- `path` and then a name means: open the file and look for that name. There are no line numbers,
  because they get old in a day.
- Times are from a machine with 4 busy cores and two workers. Add `--maxWorkers=2` when other jobs
  run on yours.
- The text below is made by `npm run docs:sync` from `docs/code-map/areas.json` (written by hand:
  correct it there) and from the imports in the code (measured: "Addresses", "Called from",
  "Loaded by", "Tests that load it"). `tests/docs/code-map.test.ts` fails when a folder has no
  entry, when an entry names something that is gone, when a file is used by nobody, or when a
  setting is missing in `.env.example`.
- What is still double, too large or confusing, and in which order to repair it:
  `docs/REFACTOR_PLAN.md`.

## I want to change X, go to Y

<!-- gen:code-map-wants -->

**Money**

- What one use costs in credits → `src/lib/config/creditCosts.ts`. The screens and the server read the same number.
- What a pack holds or costs → `src/lib/config/pricing.ts`, plus the price at Stripe behind `STRIPE_PRICE_CREDIT_*`. A pack whose price is not set disappears from the shop without a message.
- The free credits at sign-up → `SIGNUP_BONUS` in `src/lib/credits/creditService.ts` and its copy for the screens, `src/lib/config/signupBonus.ts`
- The reward for inviting a friend → `src/lib/referral/rewards.ts`
- What happens when Stripe says "paid" or "refunded" → `src/app/api/webhook/stripe/route.ts`
- Somebody paid and got no credits → /admin/reconcile looks first and then gives them: `src/app/api/admin/reconcile-purchase/route.ts`; the same on the command line: `npm run reconcile:stripe`
- The rule for giving real money back → it stands twice, change both: `src/app/api/me/refund-credit-pack/route.ts` and `src/app/api/admin/refund-credit-pack/route.ts`
- A new route that costs credits → copy the order in the header of `src/app/api/year-report/route.ts`, then add the route to `CREDIT_MUTATING_ROUTES` in `src/lib/api/ApiClient.ts` and to the lists in `tests/paid-routes-money-guards.test.ts`

**What the AI writes**

- How the destiny counselor talks → `src/lib/prompts/destinyCounselorPrompt.ts`; which facts it gets: `src/lib/destiny/counselorContext.ts`
- How the couple counselor talks → `src/lib/prompts/compatibilityCounselorPrompt.ts`; its facts: `src/lib/compatibility/compatCounselorContext.ts`
- How a tarot reading is written → `src/lib/tarot/promptShared.ts` (rules) and `src/lib/tarot/promptBuild.ts`; the daily card has its prompt in `src/app/api/tarot/daily/route.ts`
- How the 2027 report is written → `src/lib/prompts/yearReportPrompt.ts`; what is refused: `src/lib/destiny/yearReport/validate.ts`
- Which Claude model, how many words, which effort → `src/lib/config/llm-policy.ts`, one entry per feature. Never name a model in a route.
- In which language it answers → `chatReplyLang` in `src/i18n/localeSwitch.ts`, `src/lib/prompts/replyLanguage.ts`
- What happens when someone writes about self-harm → `src/lib/safety/crisis.ts` decides, `src/lib/safety/crisisPhrases.ts` holds the words; comments on social posts add their own in `src/lib/social/replies/classify.ts`
- The text of an error in a chat → `src/lib/counselor/errorMessage.ts`

**Calculations and calendar**

- A pillar, the change of day at 23:00, solar time → `src/lib/saju/saju.ts` and `src/lib/saju/timezone.ts`
- A planet, a house, an aspect → `src/lib/astrology/foundation`, one file per subject
- Birth time or city not known → `src/lib/saju/birthTimeAnchor.ts`, `src/lib/astrology/foundation/placeMask.ts`
- The exact moment of a birth → `src/lib/datetime/resolveBirthInstant.ts`, the only way
- Which day is "today" for the visitor → calendar: `src/lib/datetime/dayBasis.ts`; zodiac fortune: `src/lib/fortune/viewerZone.ts`
- City search → `src/lib/cities/searchEngine.ts`
- Why a day is good or hard in the calendar → `src/lib/calendar-engine/derivers/reconcile.ts`, the one verdict; `assembleMonthTiers` in `src/app/calendar/assembleTiers.ts` writes it with its sentence and reasons into each day
- The words on /calendar → `src/lib/calendar-engine/plain/plainWords.ts`; engine words made simpler: `src/lib/calendar-engine/plain/plainGloss.ts`
- A result changed but people still see the old one → `src/lib/cache/engineVersions.ts`: raise the version of what you changed

**Pages (address → first file)**

- `/` → `src/app/(main)/MainPageClient.tsx`; birth data in the browser: `src/app/(main)/birthInfoStorage.ts`
- `/calendar` → `src/app/calendar/plainMonthServer.ts` builds it out of `src/app/calendar/assembleTiers.ts`, `src/components/calendar/fortune/FortuneCalendar.tsx` shows it
- `/destiny` (life flow) → `src/app/calendar/assembleLifetime.ts` builds it, `src/components/calendar/tiers/LifetimeTier.tsx` shows it
- `/destiny-counselor` → `src/app/destiny-counselor/page.tsx`, the chat itself in `src/components/destiny-map/Chat.tsx`
- `/compatibility/counselor` → `src/app/compatibility/counselor/page.tsx`
- `/compatibility/free` → `src/app/compatibility/free/page.tsx`; numbers: `src/lib/compatibility/compatReport.ts`; sentences: `src/lib/compatibility/freeReport/buildNarrative.ts`
- `/integrated-report` → `src/app/(main)/integrated-report/buildReportContext.ts`, then `src/components/report/integrated/adapter.ts`
- `/tarot` and the reading → `src/components/tarot/TarotChatScreen.tsx`, then `src/app/tarot/[categoryName]/[spreadId]/hooks/useTarotGame.ts`
- `/2027` and `/year-report/[id]` → `src/app/2027/page.tsx`, `src/lib/destiny/yearReport/calendarView.ts`
- `/fortune` → `src/app/fortune/fortuneToday.ts`, `src/lib/fortune/zodiacDaily.ts`
- `/pricing`, `/success` → `src/app/pricing/PricingPageClient.tsx`, `src/app/success/page.tsx`
- `/about`, `/faq`, `/contact` → the folder of that name in `src/app`: `src/app/about`, `src/app/faq`, `src/app/contact`
- `/r/[token]` (shared links) → `src/app/r/[token]/page.tsx`; the links are made in `src/lib/tarot/shareLink.ts` for every product
- The frame of every page → `src/app/layout.tsx`, `src/app/ClientProviders.tsx`, `src/components/ui/GlobalHeader.tsx`

**Sign-in, messages, links**

- The ways to sign in → `src/lib/auth/authOptions.ts`; the panel with the buttons: `src/components/auth/GoogleLoginPanel.tsx`; the sentence above it: `src/lib/auth/loginPrompt.ts`
- What goes when somebody deletes the account → `src/app/api/me/account/route.ts`
- The menu, the links at the bottom → `src/components/ui/MenuDrawerPanel.tsx`, `src/components/ui/Footer.tsx`
- The window "no credits left" → `src/contexts/CreditModalContext.tsx` opens it, `src/components/ui/CreditDepletedModal.tsx` shows it
- The cookie question → `src/components/consent/ConsentBanner.tsx`
- A push message → words: `src/lib/push/keyDay.ts` (a big day) and `src/app/api/cron/winback-push/route.ts` (come back); sending: `src/lib/push/sender.ts`; times: `vercel.json`
- The page without a network → `src/app/offline/route.ts`, then raise `OFFLINE_CACHE` in `public/push-sw.js`
- The picture a friend sees for a shared link → `src/app/r/[token]/opengraph-image.tsx`; pictures for stories leave out what `src/lib/share/storySafe.ts` names
- Count a new step → on the way to paying: `FUNNEL_EVENT_TYPES` in `src/lib/metrics/funnelEventTypes.ts`; on the free pages: `src/lib/metrics/trackFunnel.ts` and `FUNNEL_EVENTS` in `src/app/api/track/funnel/route.ts`

**Words, language, search engines**

- A text on a page → mostly beside the part itself as a Korean/English pair; shared words: `src/i18n/locales`
- Korean on or off → `KO_SWITCH` in `src/i18n/localeSwitch.ts`
- Title and description of a page → `layout.tsx` or `page.tsx` of that page; shared builders in `src/components/seo/SEO.tsx`; list of addresses: `src/app/sitemap.ts`
- A blog article → `src/data/blog/posts`, then `npm run blog:index` and commit both
- Terms, privacy, refund rules → `src/app/policy`; raise `LEGAL_VERSION` in `src/lib/legal/consentVersion.ts` when people must agree again

**Routes, jobs, data**

- A new API route → copy `src/app/api/me/purchases/route.ts` (signed in) or `src/app/api/cities/route.ts` (open), then `npm run docs:sync`
- A new scheduled job → copy `src/app/api/cron/ig-token-refresh/route.ts`; add it to `vercel.json` (UTC), to `eslint-rules/api-route-protection.mjs`, to `tests/route-protection-guard.test.ts` and to `jobs` in `docs/code-map/areas.json`
- An outside service that calls us → both lists: `CSRF_SKIP_ROUTES` in `src/proxy.ts` and `skipCsrf` in the route
- A page or route that needs the star files → `ENGINE_TRACE_ROUTES` in `next.config.ts`, or it works here and fails in production
- A table or column → `prisma/schema.prisma`, a new migration, and `scripts/prisma-schema-verify.js`; never edit a migration that has run
- How many requests are allowed → `rateLimit` in the options of the route; presets in `src/lib/api/middleware/guards.ts`
- An address that is gone → `src/config/enabledServices.ts` (goes to the home page), or `redirects` in `next.config.ts`
- A setting from the environment → `.env.example`; the switches are listed below

**Social posts and the owner's console**

- What the daily posts say → `src/lib/social/generateDrafts.ts`, subjects in `src/lib/social/topicPlan.ts`
- Which words may never be posted → `src/lib/social/publicTextRules.ts`
- When posts go out → `src/lib/social/schedule.ts` together with `vercel.json`
- How much Claude may cost for social → `src/lib/social/spend.ts`
- The pictures → `src/lib/social/cardDesign/ink/layouts.tsx`
- Answers to comments → `src/lib/social/replies/runReplies.ts`
- A new admin page → a folder in `src/app/admin` and one line in `NAV_GROUPS` in `src/app/admin/AdminNav.tsx`; its route needs `createAdminGuard`
- Who is an admin → `isAdminUser` in `src/lib/auth/admin.ts`
- A number in the admin looks wrong → `src/lib/admin/realUser.ts` (who counts), `src/lib/admin/businessDay.ts` (when a day begins)

<!-- /gen:code-map-wants -->

## Names that mislead

<!-- gen:code-map-names -->

- `src/components/destiny-map`: the chat of the destiny counselor. There is no map any more.
- `src/lib/calendar`: leftovers of the first calendar. The calendar is `src/lib/calendar-engine`.
- `src/lib/tarot/shareLink.ts`: every shared link of the site (`/r/[token]`), not only tarot.
- `src/lib/report`: the free report and the life page. The paid 2027 report is `src/lib/destiny/yearReport`.
- `src/components/report`: three things in one folder. The charts belong to the couple counselor. `CounselorCTA.tsx` is the button to the counselor on /calendar, /destiny and /integrated-report. The free report is the folder `integrated` and one file outside it, `src/components/report/atoms/interpretations.ts`.
- `src/components/calendar/adapters`: server code without React, and not only for the old calendar: `toDay.ts` gives the live one the sentence and tone of a day, `toMonth.ts` its best day. The push job uses it too.
- `src/app/calendar/assembleTiers.ts`: an old name on a living file: `assembleMonthTiers` in it builds every month of /calendar. Only the function `assembleTiers` belongs to the old calendar.
- `src/components/calendar/tiers/DayTier.tsx`, `src/components/calendar/tiers/MonthTier.tsx`: the old calendar. Nobody sees it unless `CALENDAR_V2` is off.
- `@/lib/logger`, `@/lib/metrics`, `@/lib/utils`: the FILES `src/lib/logger.ts`, `src/lib/metrics.ts`, `src/lib/utils.ts`. The folders of the same name are something else: a test that fakes one does not fake the other.
- `/api/cron/reset-credits`: resets nothing. It ends credits that are too old and cleans old rows.
- `src/components/ui/ScrollRestoration.tsx`: jumps to the top on every page change. It restores nothing.
- `src/components/ui/ErrorBoundary.tsx` and `src/components/ErrorBoundary.tsx`: two different parts with one name.
- `src/app/admin/refunds` and `src/app/admin/grant-credits`: the pages only send on to /admin/credits, but their `*Client.tsx` files are the living money forms.
- The spread ids `celtic-cross`, `general-cross` ...: old names on purpose (celtic-cross has 7 cards). Saved readings and links use them.
- `isValidTimeZone` and `isValidTimezone`: two checks in `src/lib/datetime/timezone.ts`; the second is stricter.
- `CREDITS_BYPASS` and `BYPASS_CREDITS`: two switches for free use while developing. Both do nothing in production.
- `tests/lib/tarot` and `tests/lib/Tarot`: two folders for one subject. vitest does not look at capital letters and runs both.
- `public/openapi.json`: names many addresses that do not exist. The true list is `docs/reference/api-routes.md`.
<!-- /gen:code-map-names -->

## Switches that change what people see

<!-- gen:code-map-switches -->

- `KO_SWITCH` (false, in the code): the site is English only; `/ko` goes to the English page. The rest of the code reads it as `KO_ENABLED`. Read in `src/i18n/localeSwitch.ts`.
- `CALENDAR_V2` (on): off = the old calendar, as an emergency exit. Read in `src/lib/config/calendarV2.ts`.
- `YEAR_REPORT_2027` (on): off = the 2027 report is not sold and `/2027` is gone; reports already sold still open. Read in `src/lib/destiny/yearReport/config.ts`.
- `AUTH_EMAIL_CODE` (off): on = sign-in with a code by e-mail; needs the Resend key, the sender and Redis too. Read in `src/lib/auth/emailCode/config.ts`.
- `HIDE_KAKAO_LOGIN` (true, in the code): hides the Kakao button; the sign-in itself works when its keys are set. Read in `src/components/auth/GoogleLoginPanel.tsx`.
- `SOCIAL_AUTO_PUBLISH` (off when not set): posts the approved drafts to Threads and Instagram. Read in `src/lib/social/publish/index.ts`.
- `SOCIAL_LLM` (on, but only with Redis): off = no social text is written by Claude. Read in `src/lib/social/spend.ts`.
- `SOCIAL_AUTO_REPLY` (off when not set): answers comments. The search for people in danger runs anyway. Read in `src/lib/social/replies/runReplies.ts`.
- `SOCIAL_AUTO_HIDE` (shadow): shadow = only writes down what it would hide. Read in `src/lib/social/replies/autoHide.ts`.
- `SOCIAL_IG_STORIES` (on): off = no Instagram Stories; the posts go on. `SOCIAL_IG_STORIES_PER_DAY` says how many (0 to 3). Read in `src/lib/social/schedule.ts`.
- `SOCIAL_AI_IMAGES` (off, owner decision): pictures made by a model. Read in `src/lib/social/aiImage.ts`.
- `RATE_LIMIT_FAIL_CLOSED` (see `.env.example`): on = no Redis means "no" for every route. The meaning of each value stands in `.env.example`. Read in `src/lib/cache/redis-rate-limit.ts`.
<!-- /gen:code-map-switches -->

## What runs by itself

Times are UTC. The day of the social posts is the day of New York.

<!-- gen:code-map-jobs -->

- `/api/cron/social-publish` at 12:05 13:05 15:05 17:05 19:05 21:05 23:05 01:05 03:05: takes the best approved draft and posts it, plus Stories. If it fails: nothing is posted.
- `/api/cron/social-insights` at 22:30: reads how the posts did. If it fails: no new numbers.
- `/api/cron/year-report-settle` at 00:50 06:50 12:50 18:50: gives the credits back for 2027 reports that never finished. If it fails: someone paid and has nothing.
- `/api/cron/anomaly-check` at 06:00: looks for strange credit use and opens a GitHub issue (no names, no mail addresses in it). If it fails: nobody is warned.
- `/api/cron/social-drafts` at 08:35 09:05 09:35 10:05 10:35: writes and judges the posts of the day, several runs because one is too short. If it fails: empty slots.
- `/api/cron/social-learn` at Mon 10:20 Thu 10:20: writes a short playbook from the results. If it fails: the old playbook stays.
- `/api/cron/daily-fortune` at 13:00: web push with the fortune of the day. If it fails: no message.
- `/api/cron/keyday-push` at 13:10: web push when today is a big day for this person. If it fails: no message.
- `/api/cron/social-replies` at 13:40 15:40 17:40 19:40 21:40 23:40 01:40 03:40: reads comments, answers the harmless ones, warns the owner about people in danger. If it fails: a cry for help is not seen.
- `/api/cron/reset-credits` at 15:00: ends credits that are too old, cleans old locks and old rows. If it fails: old rows pile up; the balance people see stays right.
- `/api/cron/reconcile-activity` at 17:00: looks for charges without a result and reports them to Sentry. If it fails: nobody is warned.
- `/api/cron/winback-push` at 17:00: web push to people who stayed away. If it fails: no message.
- `/api/cron/threads-token-refresh` at Mon 20:30: renews the Threads login. If it fails: posting stops within 60 days.
- `/api/cron/ig-token-refresh` at Mon 20:40: renews the Instagram login. If it fails: posting stops within 60 days.
- `/api/cron/indexnow` at 22:30: tells search engines about new pages; does nothing without `INDEXNOW_KEY`. If it fails: pages are found later.
<!-- /gen:code-map-jobs -->

<!-- gen:code-map-areas -->

## How a request travels

### The way in: proxy, redirects, deployment settings

`src/proxy.ts`, `src/config`, `src/app/api/csp-report`, `next.config.ts`, `vercel.json` (medium)

The first code every request meets (language, removed pages, cross-site check for /api, content security policy), and the settings of the build and the server.

- **Start here**
  - `src/proxy.ts` `proxy`, `CSRF_SKIP_ROUTES`: Next 16 calls the old middleware file "proxy"
  - `next.config.ts` `ENGINE_TRACE_ROUTES`: pages and routes that get the star files in production
  - `vercel.json`: jobs (times in UTC), region, headers, build command
  - `src/config/enabledServices.ts` `REMOVED_PUBLIC_SERVICE_PREFIXES`: addresses that are gone and lead to the home page
- **Must not break**
  - A page or route that reaches the star library stands in `ENGINE_TRACE_ROUTES` as an address (`/calendar`), never as `/app/calendar`. A wrong key is ignored without a word: in December 2026 the calendar and the reports were down in production only (#1730).
  - Stripe, Auth.js, the jobs and the CSP reports stay in `CSRF_SKIP_ROUTES`.
  - Every decision about language goes through `enabledLocale` in `src/i18n/localeSwitch.ts`.
- **Check**
  - `npx vitest run tests/proxy tests/middleware tests/config tests/route-protection-guard` (20 s)
  - After a build: `node scripts/verify-engine-traces.mjs`. After a deployment: /api/health/engine answers 200.
- **Traps**
  - A new outside caller needs both: its address in `CSRF_SKIP_ROUTES` here and `skipCsrf` in its route. With only one of them it gets 403.
  - A job that runs more often than the Vercel plan allows stops the whole deployment, not only the job (#1700).
  - src/app/layout.tsx reads request headers, so every page is built on each visit; the long cache times in `next.config.ts` do not work on the live site.
- Addresses: `/api/csp-report`
- Called from: no page in src
- Loaded by: every page
- Tests that load it: `tests/app/api/csp-report`, `tests/config`, `tests/docs`, `tests` and more

### The API wrapper: guards, limits, answers, "do it once"

`src/lib/api` (large)

One wrapper guards the API routes; jobs and webhooks ask for their own secret or signature instead. Also here: the input rules, the locks against charging twice, and the fetch of the browser.

- **Start here**
  - `src/lib/api/middleware/index.ts` `withApiMiddleware`, `apiSuccess`, `apiError`: wrap a route with it
  - `src/lib/api/middleware/guards.ts` `createSimpleGuard`, `createAuthenticatedGuard`, `createAdminGuard`, `createPublicStreamGuard`: ready-made options
  - `src/lib/api/middleware/context.ts` `initializeApiContext`: the checks in their order, also called by hand from the chat routes
  - `src/lib/api/zodValidation`: input rules, one file per subject
  - `src/lib/api/idempotency.ts` `createIdempotencyStore`, `idemContentTag`: claim before a charge, release when the charge failed
  - `src/lib/api/ApiClient.ts` `apiFetch`: the fetch for our own pages
- **Must not break**
  - Order: size, cross-site check, limit per address, site token, session, admin, limit per person, credits, handler.
  - Routes that cost us money use `failClosed: true`: no Redis means no answer.
  - Pages call our API with `apiFetch`. It opens the "no credits" and "please sign in" windows on 402 and 401, and tells the credit badge to look again.
- **Check**
  - `npx vitest run tests/lib/api tests/apiMiddleware tests/route-protection-guard tests/paid-routes-money-guards` (50 s)
- **Traps**
  - `apiSuccess` and `apiError` give plain objects that only the wrapper turns into an answer. A route without the wrapper uses `createErrorResponse`.
  - When a handler throws, the status is guessed from words in the message ("auth" = 401, "invalid" = 422, "not found" = 404).
  - The cross-site check is off in tests: try a new outside caller against a running server.
  - `credits.checkOnly` is left over and does nothing: a route that sets it charges all the same.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/compatibility`, `tests/lib/api/zodValidation`, `tests/lib/api`, `tests` and more

### Security helpers

`src/lib/security` (small)

Origin check, encryption of sign-in tokens, secrets kept out of logs, comparing secrets safely.

- **Start here**
  - `src/lib/security/csrf.ts` `validateOrigin`: who may change something
  - `src/lib/security/tokenCrypto.ts` `encryptToken`, `decryptToken`
  - `src/lib/security/logRedaction.ts` `redactSecrets`
  - `src/lib/security/timingSafe.ts` `timingSafeCompare`
- **Must not break**
  - `encryptToken` throws in production when `TOKEN_ENCRYPTION_KEY` is missing. Never store a token in plain text instead.
  - A request without Origin and without Referer is refused.
- **Check**
  - `npx vitest run tests/lib/security` (18 s)
- **Traps**
  - While developing, only a few ports may call the API without an Origin; on another port set `ALLOWED_ORIGINS`.
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/admin`, `tests/app/api/track`, `tests/lib/auth`, `tests/lib/security` and more

## Money

### The credit ledger

`src/lib/credits` (medium)

Gives, takes, gives back and ends credits. Every purchase or gift is one lot (BonusCreditPurchase) with an end date; the balance is what can really be spent.

- **Start here**
  - `src/lib/credits/creditService.ts` `getCreditBalance`, `consumeCredits`, `addBonusCredits`
  - `src/lib/credits/refundOnce.ts` `refundCreditsOnce`: give back after a failed answer
  - `docs/architecture/credits.md`: the whole story
- **Must not break**
  - One transaction per charge. A database error is thrown; "not enough" is returned.
  - A route gives credits back only through `refundCreditsOnce`, with the same key for every try.
  - One lot per Stripe payment (`stripePaymentId` is unique).
- **Check**
  - `npx vitest run tests/lib/credits tests/paid-routes-money-guards tests/idempotency-owner-key-consistency` (30 s)
- **Traps**
  - The free credits are made when the balance is read for the first time, not at sign-up: GET /api/me/credits writes.
  - `addBonusCredits` calls every gift a "purchase" unless told otherwise; only a `stripePaymentId` proves real money.
  - `consumeCredits` ignores its `type`. The columns monthlyCredits, usedCredits and the like are left over from old plans.
  - How long credits last is typed in `creditService.ts`. `BONUS_CREDIT_EXPIRATION_MONTHS` and `src/lib/config/signupBonus.ts` are only the copies for the texts; a test compares them.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Loaded by: `/2027`, `/admin/*`, `/calendar/*`, `/destiny`, `/year-report/*`; most API routes
- Tests that load it: `tests/app/api`, `tests/lib/api`, `tests/lib/credits`, `tests/lib/referral` and more

### Packs, prices and the Stripe client

`src/lib/payments`, `src/lib/stripe`, `src/lib/config` (medium)

What we sell and what each use costs. The folder src/lib/config also holds the choice of Claude models, two feature switches and the support address.

- **Start here**
  - `src/lib/config/pricing.ts` `CREDIT_PACKS`: the only place with pack sizes and prices
  - `src/lib/config/creditCosts.ts` `CREDIT_COSTS`: what one use costs
  - `src/lib/payments/prices.ts` `getCreditPackPriceId`, `allowedCreditPackIds`: Stripe price numbers from the environment
  - `src/lib/config/llm-policy.ts` `LLM_POLICY`, `resolveLlmPolicy`: model, length and effort per feature
  - `src/lib/config/calculationStandards.ts`: what the doctrine pages print
- **Must not break**
  - Never write a pack size or a price anywhere else, not even in a text.
  - Charge and refund read the same number.
- **Check**
  - `npx vitest run tests/lib/config tests/lib/payments tests/lib/stripe tests/llm-cost-policy-guard` (15 s)
- **Traps**
  - A pack without its `STRIPE_PRICE_CREDIT_*` value disappears from the shop without a message.
  - A model that Anthropic had retired once made every answer fail and refund for days (#1710). A test names the retired ones.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/admin`, `tests/app/api/checkout`, `tests/lib/config`, `tests/lib/llm` and more

### Checkout and the Stripe webhook

`src/app/api/checkout`, `src/app/api/webhook` (medium)

Checkout opens the payment page of Stripe. The webhook gives the bought credits and takes them back after a refund at Stripe. When it missed a payment, the owner gives them by hand on /admin/reconcile.

- **Start here**
  - `src/app/api/webhook/stripe/route.ts` `handleCheckoutCompleted`, `handleChargeRefunded`
  - `src/app/api/admin/reconcile-purchase/route.ts`: the second door for bought credits, by hand; its twin for the command line is `scripts/reconcile-stripe-purchases.ts` (`npm run reconcile:stripe`)
  - `src/app/api/checkout/route.ts`
  - `src/app/api/webhook/sentry/route.ts`: an error at Sentry becomes a GitHub issue
- **Must not break**
  - The signature is checked on the raw body.
  - One event is handled once (StripeEventLog).
  - An error of the database is thrown on, so that Stripe sends the event again. Never turn it into "success".
  - The starter pack is checked again on the server.
  - Whoever gives bought credits hands `addBonusCredits` the payment number of Stripe. The database takes each number once, so both doors together pay once.
- **Check**
  - `npx vitest run tests/app/api/webhook tests/app/api/checkout tests/app/api/me tests/app/api/admin/reconcile-purchase` (25 s)
- **Traps**
  - A refund may arrive before the payment; it waits in PendingCreditRevocation.
  - The door by hand does less than the webhook: it skips a payment that was refunded, even in part, and gives no reward for an invited friend.
  - A new kind of event needs its branch here and its name in `HANDLED_STRIPE_EVENT_TYPES` (`src/lib/admin/stripeEvents.ts`).
  - Stripe and Sentry send no Origin: see `CSRF_SKIP_ROUTES` in "The way in".
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Addresses: `/api/checkout`, `/api/webhook/sentry`, `/api/webhook/stripe`
- Called from: the frame of every page, `/compatibility/counselor`, `/destiny-counselor`, `/pricing`, `/tarot/[categoryName]/[spreadId]`
- Tests that load it: `tests/app/api/checkout`, `tests/app/api/webhook`

### Pages: prices and after the payment

`src/app/pricing`, `src/app/success`, `src/components/pricing`, `src/components/marketing` (large)

The shop window with the consent before paying, and the page people see after Stripe.

- **Start here**
  - `src/app/pricing/PricingPageClient.tsx`
  - `src/components/pricing/RefundConsentModal.tsx`: the tick about refunds, before every payment
  - `src/app/success/page.tsx`: waits until the webhook has done its work; it gives nothing itself
- **Must not break**
  - Packs and prices come from `src/lib/config/pricing.ts`.
  - The success page never says "done" before the balance has risen.
- **Check**
  - `npx vitest run tests/app/pricing tests/app/success tests/components/pricing` (15 s)
- **Traps**
  - The server hands the texts over by position: `src/app/pricing/pricingCopyKeys.ts` is a contract.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Addresses: `/pricing`, `/success`
- Tests that load it: `tests/app/pricing`, `tests/app/success`, `tests/components/pricing`

### Invite a friend

`src/lib/referral`, `src/app/api/referral`, `src/components/referral` (medium)

A code, a cookie, and credits for both people after the first purchase of the friend.

- **Start here**
  - `src/lib/referral/referralService.ts` `linkReferrer`, `grantReferralRewardOnFirstPurchase`
  - `src/lib/referral/rewards.ts` `REFERRER_CREDITS`, `REFEREE_CREDITS`
  - `src/components/referral/ReferralLinker.tsx`: runs on every page and keeps the code of the inviter
- **Must not break**
  - The reward comes once, at the first purchase, and goes back when that purchase is refunded.
- **Check**
  - `npx vitest run tests/lib/referral tests/app/api/referral tests/components/referral` (10 s)
- **Traps**
  - When giving the reward fails after the claim, nobody gets it and nothing tries again.
  - `claimReferralReward` and /api/referral/claim belong to an older kind of reward that nothing creates any more.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Addresses: `/api/referral/claim`, `/api/referral/create-code`, `/api/referral/link`, `/api/referral/me`
- Called from: the frame of every page, `/calendar`, `/calendar/preview`, `/compatibility/free`, `/destiny`, `/integrated-report`, `/tarot/daily`
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/referral`, `tests/app/api/webhook`, `tests/app/api`, `tests/lib/referral` and more

## Sign-in and the person

### Sign-in

`src/lib/auth`, `src/app/api/auth`, `src/app/auth`, `src/components/auth`, `src/components/AuthProvider.tsx`, `src/types/next-auth.d.ts` (large)

Who somebody is and whether they are the admin. Google sign-in; Kakao works but its button is hidden; a code by e-mail is built and switched off.

- **Start here**
  - `src/lib/auth/session.ts` `getServerSession`: the only way to read a session on the server
  - `src/lib/auth/authOptions.ts`: the ways to sign in, cookies, events
  - `src/lib/auth/admin.ts` `isAdminUser`
  - `src/lib/auth/createAuthUser.ts`: the only place that makes a user row
  - `src/lib/auth/emailCode/config.ts` `isEmailCodeLoginEnabled`: the e-mail code; read docs/architecture/email-code-login.md first
  - `src/components/auth/GoogleLoginPanel.tsx`: the sign-in panel of every page
  - `src/lib/auth/loginPrompt.ts`: which text stands in the "please sign in" window
- **Must not break**
  - `isAdminUser` says no when the database fails.
  - The tick for the terms comes before any sign-in.
  - The e-mail code gives the same answer whether the address exists or not, and gives no codes without Redis.
  - Google refuses sign-in inside the browsers of Instagram and the like: people must be sent to a real browser.
- **Check**
  - `npx vitest run tests/lib/auth tests/app/api/auth tests/publicToken tests/components/auth` (35 s)
- **Traps**
  - A session that cannot be read looks like "not signed in": the error is swallowed in `src/lib/api/middleware/context.ts`.
  - `src/components/auth/SessionSync.tsx` tells the other tabs only about a real sign-in or sign-out; it once sent tabs into an endless loop.
  - Something personal that a page keeps in the browser also goes into `LOCAL_USER_DATA_KEYS` (`src/lib/auth/clearClientCache.ts`), so that signing out removes it.
- Addresses: `/api/auth/[...nextauth]`, `/api/auth/email-code/request`, `/api/auth/revoke`, `/auth/error`, `/auth/signin`
- Called from: the frame of every page, `/`, `/2027`, `/auth/signin`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report` and more
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/admin`, `tests/app/api/astrology`, `tests/app/api/me`, `tests/lib/auth` and more

### My account: profile, people, purchases, delete

`src/app/api/me`, `src/app/profile`, `src/lib/user`, `src/lib/userProfile.ts` (large)

Everything about the signed-in person: birth data, saved people, credits, purchases, refund, photo, push, consent, deletion.

- **Start here**
  - `src/app/profile/page.tsx`
  - `src/app/api/me/profile/route.ts`
  - `src/app/api/me/refund-credit-pack/route.ts`: real money back
  - `src/app/api/me/account/route.ts`: deletes the account
  - `src/lib/user/displayName.ts`: cleans a name before it goes into a prompt
- **Must not break**
  - `birthTimeUnknown` travels together with the birth time; without it midnight and "I do not know" are the same.
  - Deleting an account keeps the purchase rows for the books.
  - Refund and deletion ask first.
- **Check**
  - `npx vitest run tests/app/api/me tests/lib/user tests/userProfile` (25 s). The page itself has no test: open it.
- **Traps**
  - Five of these routes (profile, streak, purchases, legal-consent, credit-rewards) answer "success" when a table or column is missing in the database (codes P2021, P2022).
  - The form "Edit" saves gender, birth time and place together: it must be filled with the stored values first.
- Addresses: `/api/me`, `/api/me/account`, `/api/me/circle`, `/api/me/credit-rewards`, `/api/me/credits/*`, `/api/me/email`, `/api/me/legal-consent`, `/api/me/profile` and more
- Called from: the frame of every page, `/`, `/2027`, `/admin/push`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report` and more
- Loaded by: `/`, `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`; `/api/compatibility/*`, `/api/counselor/*`, `/api/tarot/*`
- Tests that load it: `tests/app/api/me`, `tests/app/api`, `tests/i18n`, `tests` and more

### Consent and legal texts

`src/app/policy`, `src/components/consent`, `src/components/legal`, `src/lib/legal`, `src/contexts/ConsentContext.tsx`, `src/contexts/consentStorage.ts` (medium)

Terms, privacy and refund pages, the cookie banner, and the window that asks people to agree again.

- **Start here**
  - `src/app/policy/_components/PolicyDocument.tsx`
  - `src/lib/legal/consentVersion.ts` `LEGAL_VERSION`
  - `src/components/consent/ConsentBanner.tsx`
- **Must not break**
  - Google Analytics and Clarity start only after a yes.
  - The banner is a bottom card (`data-bottom-card`): it steps aside while someone types or a window is open.
  - Raise `LEGAL_VERSION` together with the date on the pages, never for a typing error: everybody is asked again.
- **Check**
  - `npx vitest run tests/app/policy tests/components/consent tests/components/legal tests/contexts` (15 s)
- **Traps**
  - Names of people stand only on the policy pages: never in code, tests or documents.
- Addresses: `/policy/privacy`, `/policy/refund`, `/policy/terms`
- Loaded by: every page; `/api/me/legal-consent`
- Tests that load it: `tests/a11y`, `tests/app/api`, `tests/app/policy`, `tests/contexts` and more

## Calculations

### Saju: the four pillars

`src/lib/saju`, `src/app/api/saju` (very large)

Pure mathematics on a birth: pillars, luck cycles, strength, helpful element, clashes and stars. It feeds the calendar, the reports, both counselors, the pushes and /api/saju.

- **Start here**
  - `src/lib/saju/saju.ts` `calculateSajuData`: the whole calculation; `now` can be handed in
  - `src/lib/saju/timezone.ts` `sajuDayOfInstant`: which day a birth belongs to
  - `src/lib/saju/birthTimeAnchor.ts`: birth time not known
  - `src/lib/saju/strengthScore.ts` `computeStrengthScore`, `strengthBandOf`: the one strength score
  - `src/lib/saju/relationTables.ts`: the one table of clashes and pairs
  - `src/lib/saju/constants.ts`: solar terms 1900 to 2050 and the element tables
  - `src/lib/saju/CONVENTIONS.md`: the decisions and their reasons
- **Must not break**
  - The day changes at 23:00 mean solar time, not at midnight.
  - Nothing here reads the clock: take `now` as an argument (a test looks for it).
  - No birth time means three pillars, never a guessed fourth.
  - Raise `SAJU_ENGINE_VERSION` in `src/lib/saju/engineVersion.ts` when a result changes.
- **Check**
  - `npx vitest run tests/golden tests/determinism-guard tests/lib/saju/pillars tests/lib/saju/conventions` (30 s) after every step
  - `npx vitest run tests/lib/saju` (1 minute): all tests of the folder
- **Traps**
  - `tests/golden/engine-golden.json` is made from other sources with `npm run golden:build`. Never change it by hand to make a test green.
  - `getSolarTermKST` gives a moment in UTC in spite of its name.
  - The fields `graphId` are left over from a search that is gone, but they stand in stored results: leave them.
- **Read before you change it:** [docs/code-map/guides/calculations.md](code-map/guides/calculations.md)
- Addresses: `/api/saju`
- Called from: `/compatibility/counselor`, `/compatibility/free`, `/destiny-counselor`
- Loaded by: `/`, `/2027`, `/blog/[slug]`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/fortune/*` and more; most API routes
- Tests that load it: `tests/lib/calendar-engine`, `tests/lib/destiny`, `tests/lib/saju`, `tests` and more

### Astrology: planets, houses, aspects

`src/lib/astrology`, `src/app/api/astrology`, `src/components/astrology`, `src/swisseph.d.ts` (large)

Birth chart, transits, returns, progressions, eclipses and lots, computed with the Swiss Ephemeris.

- **Start here**
  - `src/lib/astrology/foundation/ephe.ts` `getSwisseph`, `swissEphemerisHealth`: the only door to the star library
  - `src/lib/astrology/foundation/astrologyService.ts` `calculateNatalChart`, `toChart`
  - `src/lib/astrology/cached.ts` `cachedCalculateNatalChart`: the same with a 30-day cache
  - `src/lib/astrology/foundation/aspectCore.ts`: the one aspect rule
  - `src/lib/astrology/foundation/placeMask.ts` `isPlaceUnreliable`: what may not be shown without time or city
  - `src/lib/astrology/foundation/shared.ts` `UNKNOWN_HOUSE`
- **Must not break**
  - Birth time or city not known: no ascendant, no houses, no lots; the house is `UNKNOWN_HOUSE` (0).
  - Server only. A page that reaches this code stands in `ENGINE_TRACE_ROUTES` (`next.config.ts`).
  - Raise `NATAL_CHART_CACHE_VERSION` in `src/lib/cache/engineVersions.ts` when a chart changes.
- **Check**
  - `npx vitest run tests/lib/astrology tests/golden` (20 s)
- **Traps**
  - When the star files are missing, the library quietly uses a rougher model and Chiron disappears; only the log and /api/health/engine tell.
  - Ordinary tests get a false star library from `tests/setup.ts`. Real numbers only in files that use `tests/helpers/realEphemeris.ts`.
  - Above 66.5 degrees latitude houses switch to Whole Sign.
  - The five routes in src/app/api/astrology/advanced have no caller in this repository.
- **Read before you change it:** [docs/code-map/guides/calculations.md](code-map/guides/calculations.md)
- Addresses: `/api/astrology`, `/api/astrology/advanced/eclipses`, `/api/astrology/advanced/fixed-stars`, `/api/astrology/advanced/lunar-return`, `/api/astrology/advanced/progressions`, `/api/astrology/advanced/solar-return`
- Called from: `/compatibility/counselor`, `/compatibility/free`, `/destiny-counselor`
- Loaded by: `/2027`, `/calendar`, `/calendar/preview`, `/destiny`, `/integrated-report`, `/year-report/[id]`; `/api/calendar/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/health/engine`, `/api/year-report/*`
- Tests that load it: `tests/app/api/astrology`, `tests/lib/astrology/foundation`, `tests/lib/astrology`, `tests/lib/calendar-engine` and more

### Dates, clocks and time zones

`src/lib/datetime` (medium)

Whose clock counts: the moment of a birth, the zone of the visitor, the age.

- **Start here**
  - `src/lib/datetime/resolveBirthInstant.ts` `resolveBirthInstant`: local time and zone to a real moment
  - `src/lib/datetime/resolveTimezone.ts` `resolveBirthTimezone`, `resolveViewerTimezone`
  - `src/lib/datetime/dayBasis.ts` `resolveDayZone`, `strictIanaZone`: on whose clock the calendar counts
  - `src/lib/datetime/currentAge.ts` `currentManAge`: the one rule for age
- **Must not break**
  - A zone that comes from a cookie goes through `strictIanaZone`: it ends up in cache keys.
  - An hour that exists twice means the first one.
- **Check**
  - `npx vitest run tests/lib/datetime` (7 s)
- **Traps**
  - When no zone is known, Seoul is used and the log says so. `resolveBirthTimezoneStrict` answers null instead.
- **Read before you change it:** [docs/code-map/guides/calculations.md](code-map/guides/calculations.md)
- Loaded by: `/`, `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/fortune/*`, `/integrated-report` and more; `/api/admin/year-report`, `/api/astrology/*`, `/api/calendar/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/saju`, `/api/year-report/*`
- Tests that load it: `tests/app/2027`, `tests/app/api`, `tests/components/calendar/fortune`, `tests/lib/datetime` and more

### Cities

`src/lib/cities`, `src/app/api/cities` (medium)

The city field: search on the server, names and countries in the browser.

- **Start here**
  - `src/lib/cities/searchEngine.ts` `CitySearchIndex`
  - `src/lib/cities/index.ts` `searchCities`
  - `src/app/api/cities/route.ts`
- **Must not break**
  - The order: how well the name fits, then population, the own country first.
- **Check**
  - `npx vitest run tests/lib/cities tests/app/api/cities` (25 s)
- **Traps**
  - `public/data/cities.min.json` is made by Python: `scripts/build-cities-min.py`, then `scripts/augment-cities-population.py`, always in this order. Do not edit it by hand.
  - The workflow build-city-names-kr.yml would undo a later step (population); read the scripts before you run it.
- Addresses: `/api/cities`
- Called from: `/`, `/2027`, `/calendar`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/profile`
- Loaded by: `/`, `/2027`, `/calendar`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/profile`
- Tests that load it: `tests/app/api/cities`, `tests/hooks`, `tests/lib/cities`

### Words for chart signs, and old calendar tables

`src/lib/chart-dictionary`, `src/lib/calendar` (medium)

Names and meanings of signs, planets and pillars for the screens. src/lib/calendar holds a few tables of the first calendar that others still read.

- **Start here**
  - `src/lib/chart-dictionary`
  - `src/lib/calendar/constants.ts` `SIPSIN_RELATIONS`, `ELEMENT_RELATIONS`
  - `src/lib/calendar/utils.ts` `normalizeElement`
  - `src/lib/calendar/streak.ts`: days in a row
- **Check**
  - `npx vitest run tests/lib/calendar/ tests/app/api/me/streak tests/lib/push` (10 s)
- **Traps**
  - Nothing in src/lib/calendar draws the calendar. Go to `src/lib/calendar-engine`.
- Loaded by: `/2027`, `/blog/[slug]`, `/calendar/*`, `/compatibility/counselor`, `/destiny`, `/integrated-report`; `/api/calendar/day`, `/api/calendar/month`, `/api/cron/daily-fortune`, `/api/cron/keyday-push`, `/api/cron/reset-credits`, `/api/me/streak`
- Tests that load it: `tests/lib/calendar`, `tests/lib/report`, `tests/lib/saju`

## Calendar and life flow

### Calendar engine: signals, cells, verdict

`src/lib/calendar-engine` (very large)

Turns a birth and a range of days into cells. Each file in extractors/ finds one kind of signal; derivers/ say what the signals mean together.

- **Start here**
  - `src/lib/calendar-engine/index.ts` `buildCalendar`, `makeOptionsKey`: the whole order of work
  - `src/lib/calendar-engine/context/build.ts` `buildNatalContext`: the birth
  - `src/lib/calendar-engine/persistence.ts` `getOrBuildMonthCells`, `getFocusDayCell`: stored months and days
  - `src/lib/calendar-engine/derivers/reconcile.ts` `reconcileDayTone`, `reconcileMonthTone`: the one verdict
  - `src/lib/calendar-engine/derivers/constants.ts` `CALENDAR_BANDS`: the cut points
  - `src/lib/calendar-engine/signalTaxonomy.ts` `STATIC_NATAL_KINDS`: signals that never count for a day
- **Must not break**
  - The same birth and day give the same signals and patterns, whatever range was asked. Only the score depends on the range.
  - Colour and tone of a day come only from `CALENDAR_BANDS` through `reconcileDayTone`.
  - A new option that changes cells goes into `makeOptionsKey`, or two people share a stored month.
  - Raise `CALENDAR_ENGINE_VERSION` in `src/lib/cache/engineVersions.ts` when cells change.
  - A birth without time or city drops every signal that needs it.
- **Check**
  - `npx vitest run tests/lib/calendar-engine` (2 minutes); while working: `npx vitest run tests/lib/calendar-engine/rangeInvariance tests/golden/calendar`
- **Traps**
  - The score of a range of one day is worthless: rarity is measured inside the range.
  - The times of day signals are local time with a "Z" glued on, not UTC.
  - `scoreToGrade` is another scale and must never colour a day.
  - A broken cache shows up as slowness, never as an error.
- **Read before you change it:** [docs/code-map/guides/calendar.md](code-map/guides/calendar.md)
- Loaded by: `/2027`, `/calendar`, `/calendar/preview`, `/destiny`, `/integrated-report`, `/year-report/[id]`; `/api/calendar/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/year-report/*`
- Tests that load it: `tests/app/calendar`, `tests/lib/calendar-engine/derivers`, `tests/lib/calendar-engine/extractors`, `tests/lib/calendar-engine` and more

### Calendar in plain words

`src/lib/calendar-engine/plain` (large)

Makes from the cells what a visitor reads on /calendar: marks, the one line of a day, "Why this mark", the file for a phone calendar.

- **Start here**
  - `src/lib/calendar-engine/plain/buildPlainMonth.ts` `buildPlainMonth`
  - `src/lib/calendar-engine/plain/plainWords.ts`: every label of the screen
  - `src/lib/calendar-engine/plain/dayCross.ts`: the rule for the one line; the sentences are in `src/lib/calendar-engine/plain/dayCrossWords.ts`
  - `src/lib/calendar-engine/plain/dayEvidence.ts`: the reasons shown for a mark
  - `src/lib/calendar-engine/plain/plainGloss.ts`: last step: engine words into simple English
- **Must not break**
  - This folder adds no judgement of its own.
  - No Korean or Chinese letters and no engine numbers on the English page.
  - Saju and sky agreeing on a day is never called proof: random skies agree on about 39 percent of days.
- **Check**
  - `npx vitest run tests/lib/calendar-engine/plain` (50 s)
- **Traps**
  - A new engine wording fails a test until its simple pair stands in `tests/lib/calendar-engine/plain/plainGloss.pairs.json`.
  - A change of words needs no new version: finished months are kept per deployment.
- **Read before you change it:** [docs/code-map/guides/calendar.md](code-map/guides/calendar.md)
- Loaded by: `/2027`, `/calendar`, `/calendar/how`, `/calendar/preview`, `/destiny`, `/r/[token]`; `/api/calendar/*`, `/api/compatibility/*`, `/api/counselor/*`
- Tests that load it: `tests/app/api`, `tests/app/calendar`, `tests/golden`, `tests/lib/calendar-engine/plain` and more

### The page /calendar

`src/app/calendar`, `src/app/api/calendar`, `src/components/calendar/fortune`, `src/types/calendar` (very large)

The month calendar with a verdict for each day, the example without own data (/calendar/preview), the explanation (/calendar/how), sharing.

- **Start here**
  - `src/app/calendar/plainMonthServer.ts` `loadPlainMonth`: builds or fetches a month
  - `src/app/calendar/assembleTiers.ts` `assembleMonthTiers`: writes tone, sentence and reasons into each day
  - `src/app/calendar/page.tsx`
  - `src/components/calendar/fortune/FortuneCalendar.tsx`: the screen; `src/components/calendar/fortune/calendarView.ts` holds its rules
  - `src/app/api/calendar/month/route.ts`: other months
  - `src/app/calendar/dayBasisRequest.ts`: whose day it is
- **Must not break**
  - "Today" is the day of the visitor (cookies dp_tz and dp_basis, else the zone of the address).
  - Two births never share a cache key.
  - Good and hard days come from the engine; the screen only words them.
- **Check**
  - `npx vitest run tests/app/calendar tests/app/api/calendar tests/components/calendar` (3.5 minutes; run one file while working)
  - In a browser: `npm run test:e2e:calendar`
- **Traps**
  - With `CALENDAR_V2` off, the old screen comes back. `src/app/calendar/preview/PreviewClient.tsx`, `src/app/calendar/assembleDayTier.ts` and `src/app/api/calendar/day/route.ts` serve only that: a change there changes nothing people see. The folder share beside that route is alive ("Share this day").
- **Read before you change it:** [docs/code-map/guides/calendar.md](code-map/guides/calendar.md)
- Addresses: `/api/calendar/day/*`, `/api/calendar/month`, `/api/calendar/share`, `/calendar`, `/calendar/how`, `/calendar/preview`
- Called from: `/calendar`, `/calendar/preview`
- Loaded by: `/2027`, `/destiny`, `/fortune`, `/fortune/[animal]`
- Tests that load it: `tests/app/api`, `tests/app/calendar`, `tests/components/calendar`, `tests/lib/calendar-engine/plain` and more

### The life flow page /destiny, and the old calendar

`src/app/destiny`, `src/components/calendar` (very large)

Long periods of a life as a curve, free. The folders tiers, shell and adapters come from the old five-level calendar. Of its screens only the life level is still shown, but adapters also works for the live calendar.

- **Start here**
  - `src/app/calendar/loadTierData.ts` `loadLifetimeData`
  - `src/app/calendar/assembleLifetime.ts` `assembleLifetime`
  - `src/lib/calendar-engine/derivers/lifeCurve.ts`: the curve
  - `src/components/calendar/tiers/LifetimeTier.tsx`: the screen
- **Must not break**
  - The files in src/components/calendar/adapters run on the server and get the date handed in: no clock, no React. `reconcileCellOneLine` in toDay.ts and toMonth.ts also decide what the live /calendar says about a day.
- **Check**
  - `npx vitest run tests/components/calendar tests/lib/calendar-engine/lifetime` (2 minutes), then open /destiny: the page has no test of its own.
- **Traps**
  - The page takes its layout from src/app/calendar/layout.tsx.
  - DayTier.tsx and MonthTier.tsx and their helpers live only behind `CALENDAR_V2` off (about 7,200 lines with the engine part).
- **Read before you change it:** [docs/code-map/guides/calendar.md](code-map/guides/calendar.md)
- Addresses: `/destiny`
- Loaded by: `/2027`, `/calendar`, `/calendar/preview`; `/api/calendar/day`, `/api/calendar/month`, `/api/cron/keyday-push`
- Tests that load it: `tests/components/calendar/adapters`, `tests/components/calendar/shell`, `tests/components/calendar/tiers`, `tests/components/calendar` and more

## Counselors

### Facts for the counselors and reports

`src/lib/destiny` (large)

Collects all facts of a birth once (saju and sky) and forms the text block that the destiny counselor's model reads.

- **Start here**
  - `src/lib/destiny/sajuFacts.ts` `collectSajuFacts`: and `src/lib/destiny/astroFacts.ts`: used by every product
  - `src/lib/destiny/counselorContext.ts` `buildDestinyContext`: the text for the model
  - `src/lib/destiny/counselorContextCache.ts` `ensureCounselorContext`, `COUNSELOR_CTX_FORMAT_VERSION`
  - `src/lib/destiny/counselorRequest.ts`: language, zone and sources of a request
  - `src/lib/destiny/monthJudgment.ts` `judgeLuckRelations`: supportive, mixed, pressing, steady
  - `src/lib/destiny/counselorTiming.ts`: dated sky rows, also for the couple counselor
- **Must not break**
  - The part called `stable` holds nothing that depends on today, on the age or on the sky of now: it is kept for 30 days.
  - Dates for the model are always YYYY-MM-DD, never an inclusive "until".
  - Raise `COUNSELOR_CTX_FORMAT_VERSION` when the text changes, and look at the open branches first: numbers were taken twice before.
- **Check**
  - `npx vitest run tests/lib/destiny` (1 minute), `npx vitest run tests/lib/counselor tests/lib/prompts` (25 s)
- **Traps**
  - The names in `COUNSELOR_SHINSAL_LABEL` must equal the star names of the engine; a wrong one drops the star without an error.
  - Calendar and counselor must not contradict each other: `tests/lib/destiny/counselorCalendarParity.test.ts` compares them.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Loaded by: `/2027`, `/calendar/*`, `/destiny`, `/integrated-report`, `/year-report/*`; `/api/admin/year-report`, `/api/calendar/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/year-report/*`
- Tests that load it: `tests/accuracy`, `tests/golden`, `tests/lib/destiny`, `tests/lib/saju` and more

### The destiny chat: route and page

`src/app/api/counselor`, `src/app/destiny-counselor`, `src/components/destiny-map`, `src/types/chat.ts` (very large)

The paid chat about one birth: answer as a stream, the kept answer after a lost connection, saved conversations.

- **Start here**
  - `src/app/api/counselor/realtime/route.ts`: the header tells the order of the steps
  - `src/app/destiny-counselor/page.tsx`
  - `src/app/destiny-counselor/useCounselorData.ts`: the birth data of the page
  - `src/components/destiny-map/Chat.tsx`: and `src/components/destiny-map/hooks/useChatApi.ts`
  - `src/components/destiny-map/chat-panels/ChatInputArea.tsx`: the input field, also on home, in the couple chat and at the tarot start
- **Must not break**
  - Order: crisis words, credits, claim, charge, stream. The answer goes on when the browser is gone.
  - Birth data first, then sign-in, then the question. A blocked question is kept and sent after sign-in.
  - `?q=` is taken out of the address, or a reload pays again.
  - The browser gives up only when nothing comes for a while (`CHUNK_IDLE_TIMEOUT` in `src/components/destiny-map/chat-constants.ts`): a long answer that keeps coming is not cut off.
- **Check**
  - `npx vitest run tests/app/api/counselor tests/components/destiny-map tests/app/destiny tests/counselor` (1 minute)
- **Traps**
  - The page still sends saju, astro and other blocks with each question; the route reads none of them.
  - The history list inside `src/components/destiny-map/Chat.tsx` is never visible; people see CounselorSidebar.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Addresses: `/api/counselor/chat-history`, `/api/counselor/realtime/*`, `/api/counselor/session/*`, `/api/counselor/warm`, `/destiny-counselor`
- Called from: the frame of every page, `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/pricing`, `/tarot/*` and more
- Loaded by: `/`, `/compatibility/counselor`, `/tarot`
- Tests that load it: `tests/app/api/counselor`, `tests/components/destiny-map/hooks`, `tests/components/destiny-map`, `tests` and more

### Shared parts of both chats

`src/lib/counselor`, `src/lib/chat`, `src/components/chat`, `src/components/counselor`, `src/lib/streaming`, `src/lib/text` (large)

The hook that runs a chat, saving the conversation, error texts, a kept question, reading the stream, cleaning the answer.

- **Start here**
  - `src/lib/counselor/useCounselorChat.ts` `useCounselorChat`
  - `src/lib/counselor/ensureSessionRecord.ts` `ensureCounselorSessionRecord`: the server saves the conversation
  - `src/lib/counselor/errorMessage.ts` `getErrorMessage`
  - `src/lib/chat/pendingChat.ts`: a question kept over the sign-in
  - `src/lib/streaming/StreamProcessor.ts`: reads our stream in the browser
  - `src/components/chat/ChatBubbleContent.tsx`: the inside of a bubble
  - `src/lib/text/stripReportMarkdown.ts`: one of four cleaning steps
- **Must not break**
  - `?draft=` only fills the field; `?q=` sends by itself and costs a credit.
  - The `||FOLLOWUP||` mark stands between an answer and the questions offered after it. Prompt, route and browser share it: change it in all three.
  - The order of the cleaning steps in ChatBubbleContent.tsx.
- **Check**
  - `npx vitest run tests/lib/counselor tests/lib/chat tests/lib/streaming tests/lib/text tests/components/chat tests/components/counselor` (45 s)
- **Traps**
  - Two saves at the same moment once made double rows: read docs/COUNSELOR_SESSION_SAVE_RACE_RUNBOOK.md before you change saving.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Loaded by: every page; `/api/compatibility/*`, `/api/counselor/*`, `/api/tarot/*`
- Tests that load it: `tests/components/chat`, `tests/lib/counselor`, `tests/lib/streaming`, `tests/lib/text` and more

### Prompts of the chats and the 2027 report

`src/lib/prompts` (medium)

The instructions for Claude, Korean and English side by side. Tarot has its own in src/lib/tarot.

- **Start here**
  - `src/lib/prompts/destinyCounselorPrompt.ts` `buildDestinyCounselorPrompt`
  - `src/lib/prompts/compatibilityCounselorPrompt.ts` `buildCompatibilityCounselorPrompt`
  - `src/lib/prompts/yearReportPrompt.ts` `buildYearReportSystemPrompt`
  - `src/lib/prompts/replyLanguage.ts` `replyLanguageTurnLine`
- **Must not break**
  - Korean and English say the same.
  - The model invents nothing: every fact comes from the data block.
  - The stable part comes first, or the prompt cache of Anthropic does not work and each answer costs more.
- **Check**
  - `npx vitest run tests/lib/prompts tests/i18n` (15 s). Then read a real answer: no test can judge the tone.
- **Traps**
  - The answer follows the language of the question, although the site is English only.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Loaded by: `/api/compatibility/*`, `/api/counselor/*`, `/api/tarot/followup`, `/api/year-report/*`
- Tests that load it: `tests/components/chat`, `tests/i18n`, `tests/lib/destiny`, `tests/lib/prompts` and more

### The door to Claude

`src/lib/llm` (medium)

Everything that talks to the Anthropic API, by plain HTTP. No other file does.

- **Start here**
  - `src/lib/llm/claudeSSE.ts` `streamClaudeAsSSE`: what the chat routes use
  - `src/lib/llm/claude.ts` `callClaude`, `callClaudeStream`, `callClaudeMessages`
  - `src/lib/config/llm-policy.ts` `LLM_POLICY`: model, length and effort per feature
- **Must not break**
  - Pass `feature`, never a model.
  - Either `onComplete` or `onFailure` runs, never both: the refund hangs on it.
  - The first message is always one of the visitor. A history that began with an answer gave an error on every fifth question (#1719).
- **Check**
  - `npx vitest run tests/lib/llm tests/lib/streaming tests/llm-cost-policy-guard` (25 s, no network)
- **Traps**
  - Newer models refuse an answer that is begun for them; long answers go on in another way (`src/lib/llm/continuationSeam.ts`).
  - The time limit in a route must be shorter than its `maxDuration`.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Loaded by: `/api/admin/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/tarot/*`, `/api/year-report`
- Tests that load it: `tests/app/api/compatibility`, `tests/app/api/year-report`, `tests/lib/llm`, `tests/lib/social` and more

### Safety: words of self-harm

`src/lib/safety`, `src/lib/textGuards.ts` (medium)

Finds a cry for help before anything is charged, and answers with telephone numbers instead of the model.

- **Start here**
  - `src/lib/safety/crisis.ts` `isSelfHarm`, `crisisMessage`
  - `src/lib/safety/crisisPhrases.ts` `SELF_HARM_KEYWORDS`: the words, with the rules for editing at the top
  - `src/lib/tarot/safety.ts`: the same for tarot
  - `src/lib/social/replies/classify.ts`: comments on social media
- **Must not break**
  - A question like this is never charged and never answered by the model.
  - One check for all products. Do not write a second one, and never take a word out of `SELF_HARM_KEYWORDS`.
- **Check**
  - `npx vitest run tests/lib/safety tests/lib/textGuards tests/app/api/counselor tests/app/api/compatibility tests/app/api/tarot` (1.5 minutes)
- **Traps**
  - A word that is too wide stops harmless questions, one that is too narrow misses a person: add examples of both to `tests/lib/safety/crisis.messages.ts` first.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Loaded by: `/api/admin/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/tarot/*`
- Tests that load it: `tests/app/api/compatibility`, `tests/i18n`, `tests/lib/safety`, `tests/lib`

## Two people

### Compatibility: the engine

`src/lib/compatibility` (large)

Compares two births in saju and in the sky. Three products use it and share little: the paid chat, the free report, the 78 public zodiac pair pages.

- **Start here**
  - `src/lib/compatibility/compatCounselorContext.ts` `buildCompatCounselorContext`: the text block for the paid chat
  - `src/lib/compatibility/compatReport.ts` `buildCompatReport`: numbers of the free report and of the chart window
  - `src/lib/compatibility/freeReport/buildNarrative.ts` `buildFreeCompatNarrative`: numbers into sentences, in the browser, without a model
  - `src/lib/compatibility/zodiacCompat.ts` `computeZodiacCompat`, `canonicalPair`: the pair pages
- **Must not break**
  - Person A and person B are never swapped.
  - In saju lines nothing important stands inside parentheses: `stripAux` deletes them before the text goes to the model (#1714).
  - The saju half and the sky half may not contradict each other; no score is shown without its reasons.
- **Check**
  - `npx vitest run tests/lib/compatibility` (16 s)
- **Traps**
  - `src/lib/compatibility/freeReport/generated.ts` replaces the same entries of `content.ts`: a change in content.ts alone may change nothing on the screen.
  - The chat route leaves the sky half out while tests run, so a route test never proves it. `tests/lib/compatibility/compatCounselorContext.real.node.test.ts` does.
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Loaded by: `/compatibility/counselor`, `/compatibility/free`, `/compatibility/zodiac`, `/compatibility/zodiac/[pair]`; `/api/compatibility/counselor`, `/api/compatibility/counselor/result`, `/api/compatibility/report`
- Tests that load it: `tests/app/api/compatibility`, `tests/app/api`, `tests/lib/compatibility`, `tests/lib/saju` and more

### Compatibility: pages and routes

`src/app/compatibility`, `src/app/api/compatibility`, `src/components/compatibility` (large)

The paid couple chat, the free couple report, and a public page for each pair of zodiac animals.

- **Start here**
  - `src/app/api/compatibility/counselor/route.ts`: the paid answer
  - `src/app/compatibility/counselor/page.tsx`: and `src/app/compatibility/counselor/useCompatCounselorChat.ts`
  - `src/app/compatibility/free/page.tsx`
  - `src/app/compatibility/zodiac/[pair]/page.tsx`
- **Must not break**
  - Same order of money as the destiny chat: crisis words, credits, claim, charge, stream.
- **Check**
  - `npx vitest run tests/app/compatibility tests/app/api/compatibility tests/components/compatibility` (1.5 minutes)
- **Traps**
  - Two people travel in `?persons=`, encoded twice: build that address only with `buildCompatCounselorHref` (`src/app/compatibility/lib/counselorHandoff.ts`).
  - The list of recent couples lives only in the browser (compat_recent_pairs_v1).
- **Read before you change it:** [docs/code-map/guides/counselors.md](code-map/guides/counselors.md)
- Addresses: `/api/compatibility/counselor/*`, `/api/compatibility/report`, `/api/compatibility/share`, `/compatibility`, `/compatibility/counselor`, `/compatibility/free`, `/compatibility/zodiac`, `/compatibility/zodiac/[pair]`
- Called from: the frame of every page, `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/pricing`, `/tarot/*` and more
- Tests that load it: `tests/app/api/compatibility`, `tests/app/api`, `tests/app/compatibility/counselor`, `tests/app/compatibility` and more

## Tarot

### Tarot: cards, draws, prompts, records

`src/lib/tarot` (large)

The 78 cards, four spreads, the prompt of a reading, and the saved reading. shareLink.ts serves all products.

- **Start here**
  - `src/lib/tarot/tarot-spreads-data.ts` `tarotThemes`, `tarotCreditCostFor`: spreads and the one price rule
  - `src/lib/tarot/promptShared.ts` `TAROT_RULES_EN`: and `src/lib/tarot/promptBuild.ts`
  - `src/lib/tarot/drawCardsCache.ts` `storeDrawCards`: the server remembers what it drew
  - `src/lib/tarot/ensureReadingRecord.ts` `ensureTarotReadingRecord`: the paid reading in the history
  - `src/lib/tarot/shareLink.ts` `createShareLink`, `getShareLink`: every /r/ link of the site
- **Must not break**
  - Draw and reading share one number (nonce), and the cards of the server count, not those of the browser.
  - The price on the screen is the price charged.
  - When no reading can be made, the answer says so. It never invents a meaning.
  - The ids of the spreads stay as they are.
- **Check**
  - `npx vitest run tests/lib/tarot tests/lib/Tarot tests/tarot` (15 s)
- **Traps**
  - Shared links live only in Redis, for 90 days. If Redis is emptied they are gone.
  - In the browser use `src/lib/tarot/cardNameIndex.ts`; `src/lib/tarot/data` weighs about 400 KB.
- Loaded by: `/blog/[slug]`, `/compatibility/counselor`, `/destiny-counselor`, `/r/[token]`, `/tarot/*`; `/api/admin/*`, `/api/calendar/*`, `/api/compatibility/share`, `/api/cron/*`, `/api/life/share`, `/api/report/share`, `/api/social/card`, `/api/tarot/*` and more
- Tests that load it: `tests/i18n`, `tests/lib/Tarot/data`, `tests/lib/Tarot`, `tests/lib/tarot` and more

### Tarot: routes

`src/app/api/tarot` (large)

Draw cards, write the reading as a stream (this one is charged), talk on about it, the free card of the day, save and share.

- **Start here**
  - `src/app/api/tarot/route.ts`: draws
  - `src/app/api/tarot/interpret-stream/route.ts`: the paid reading
  - `src/app/api/tarot/followup/route.ts`
  - `src/app/api/tarot/daily/route.ts`: the card of the day, with its own prompt
- **Must not break**
  - Crisis words are looked for before anything is charged.
  - The reading is charged once per draw, whatever the browser repeats.
- **Check**
  - `npx vitest run tests/app/api/tarot tests/paid-routes-money-guards` (30 s)
- **Traps**
  - A question about a reading costs a credit of its own; the card of the day is free and has its own prompt.
- Addresses: `/api/tarot`, `/api/tarot/couple-reading/*`, `/api/tarot/daily`, `/api/tarot/followup`, `/api/tarot/interpret-stream/*`, `/api/tarot/prefetch`, `/api/tarot/save/*`, `/api/tarot/share`
- Called from: the frame of every page, `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/pricing`, `/tarot/*` and more
- Tests that load it: `tests/app/api/tarot`, `tests/app/api`, `tests/i18n`, `tests`

### Tarot: pages

`src/app/tarot`, `src/components/tarot` (very large)

The question chat, choosing cards, the reading, the history, and one public page per card.

- **Start here**
  - `src/components/tarot/TarotChatScreen.tsx`: the start screen
  - `src/app/tarot/[categoryName]/[spreadId]/hooks/useTarotGame.ts`: the whole reading page
  - `src/app/tarot/[categoryName]/[spreadId]/hooks/useTarotInterpretation.ts`: reads the stream
  - `src/app/tarot/cards/[slug]/page.tsx`: a public card page
- **Must not break**
  - Chosen cards survive the sign-in.
  - The time limit of the browser (70 s) stays longer than the one of the server (60 s).
- **Check**
  - `npx vitest run tests/app/tarot tests/components/tarot` (1.5 minutes)
- **Traps**
  - A reading that broke off is not refunded by the page but by the route: do not add a second refund here.
- Addresses: `/tarot`, `/tarot/[categoryName]/*`, `/tarot/cards/*`, `/tarot/couple/*`, `/tarot/daily`, `/tarot/history`
- Loaded by: `/compatibility/counselor`, `/destiny-counselor`
- Tests that load it: `tests/app/tarot/history`, `tests/app/tarot`, `tests/components/tarot`, `tests/hooks` and more

## Reports and free pages

### The free report /integrated-report

`src/app/(main)/integrated-report`, `src/components/report`, `src/lib/report`, `src/app/api/report`, `src/app/api/life` (very large)

Saju and birth chart of one person side by side, free. src/lib/report also serves the life page and the chart window of the couple counselor.

- **Start here**
  - `src/app/(main)/integrated-report/buildReportContext.ts` `buildReportContext`
  - `src/components/report/integrated/adapter.ts` `natalToReportData`, `buildCrossRows`
  - `src/lib/report/natalCross.ts` `synthesize`: compares one saju fact with one sky fact
  - `src/components/report/integrated/IntegratedReport.tsx`
- **Must not break**
  - A missing fact gives no row, never a guess.
  - Readers under 14 get other words, and some rows are left out (`MINOR_AGE_THRESHOLD`).
  - Air signs count as wood in one place only, and the screen still says "Air".
- **Check**
  - `npx vitest run tests/lib/report tests/app/integrated-report tests/components/report` (25 s)
- **Traps**
  - `src/lib/report/local-report-generator.ts` feeds only the chart window of the couple counselor, in spite of its header.
  - Every visit computes a whole chart on the server: what is added here is felt at once.
- Addresses: `/api/life/share`, `/api/report/share`, `/integrated-report`
- Called from: `/calendar`, `/calendar/preview`, `/destiny`, `/integrated-report`
- Loaded by: `/2027`, `/calendar`, `/calendar/preview`, `/compatibility/counselor`, `/compatibility/free`, `/destiny`; `/api/calendar/day`, `/api/calendar/month`
- Tests that load it: `tests/app/api`, `tests/components/report`, `tests/lib/report`, `tests/lib/saju` and more

### The paid report "Your 2027 Calendar"

`src/lib/destiny/yearReport`, `src/app/2027`, `src/app/year-report`, `src/app/api/year-report`, `src/components/yearReport` (very large)

The landing page /2027, the free preview, the purchase with credits, and the finished report.

- **Start here**
  - `src/app/api/year-report/route.ts`: its header is the best description of a paid route
  - `src/lib/destiny/yearReport/facts.ts` `buildYearReportFacts`
  - `src/lib/destiny/yearReport/calendarModel.ts` `buildYearCalendar`: and `src/lib/destiny/yearReport/calendarView.ts`
  - `src/lib/destiny/yearReport/validate.ts`: what a text may not say
  - `src/lib/destiny/yearReport/service.ts` `failYearReportAttempt`, `settleStaleYearReports`
  - `docs/architecture/year-report.md`
- **Must not break**
  - `YEAR_REPORT_STALE_MS` stays longer than the `maxDuration` of the route, or a report is refunded while it is being written.
  - One refund per report row. Sold reports stay readable, also with an old schema version and with the sale switched off.
  - A field that Claude wrote badly is replaced by our own sentence; the customer never sees an error in the text.
- **Check**
  - `npx vitest run tests/lib/destiny/yearReport tests/app/api/year-report tests/app/2027 tests/app/year-report tests/components/yearReport` (1.5 minutes)
- **Traps**
  - A new reason for failing needs a label in `src/lib/admin/ledgerLabels.ts`; a test looks for it.
  - `src/lib/destiny/yearReport/areas.ts` is read by the calendar too.
  - The price is one number in the code (`yearReport` in `src/lib/config/creditCosts.ts`), but three tests, a comment in `.env.example` and `docs/architecture/year-report.md` repeat it: search for "25 credits" and "yearReport" in `tests`.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Addresses: `/2027`, `/api/year-report`, `/api/year-report/[id]/ics`, `/api/year-report/[id]/share`, `/year-report`, `/year-report/[id]`
- Called from: the frame of every page, `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/pricing`, `/tarot/*` and more
- Loaded by: every page; `/api/admin/*`, `/api/calendar/*`, `/api/compatibility/*`, `/api/counselor/*`, `/api/cron/*`, `/api/share/[id]`, `/api/social/card`
- Tests that load it: `tests/app/2027`, `tests/app/api/year-report`, `tests/components/yearReport`, `tests/lib/destiny` and more

### Zodiac fortune of the day, and the page /free

`src/lib/fortune`, `src/app/fortune`, `src/components/fortune`, `src/lib/free`, `src/app/free` (large)

One free page per animal and day, the search for one's own animal, and the list of free tools.

- **Start here**
  - `src/lib/fortune/zodiacDaily.ts` `computeZodiacDailyForDate`
  - `src/lib/fortune/viewerZone.ts` `resolveFortuneZone`: whose day it is
  - `src/lib/fortune/findAnimal.ts` `findAnimal`
  - `src/lib/free/freeToolPaths.ts` `FREE_TOOL_PATHS`
- **Must not break**
  - The animal year begins at Ipchun (about 4 February), not on 1 January.
  - The page and the animal picker use the same zone.
- **Check**
  - `npx vitest run tests/lib/fortune tests/app/fortune tests/components/fortune tests/app/free tests/lib/free` (15 s)
- **Traps**
  - The order of `ANIMAL_SLUG_ORDER` and `ZODIAC_ANIMALS` must stay the same. The social posts use this calculation too.
- Addresses: `/fortune`, `/fortune/[animal]`, `/free`
- Loaded by: `/2027`, `/calendar`, `/calendar/preview`, `/compatibility/zodiac`, `/compatibility/zodiac/[pair]`, `/destiny`; `/api/admin/*`, `/api/calendar/*`, `/api/cron/*`
- Tests that load it: `tests/app/fortune`, `tests/components/fortune`, `tests/lib/fortune`, `tests/lib/social` and more

### Blog

`src/app/blog`, `src/data` (large)

About 150 articles, most of them made by scripts, for search engines.

- **Start here**
  - `src/data/blog-posts-sync.ts` `blogPosts`: all articles, for the server
  - `src/data/blog/posts`: one file per article
  - `src/app/blog/[slug]/page.tsx`
  - `scripts/blog`: the generators
- **Must not break**
  - An address that search engines know stays.
  - `npm run blog:index` after every change of an article, and commit the result.
- **Check**
  - `npx vitest run tests/data tests/app/pages-smoke` (10 s)
- **Traps**
  - `src/data/yearly-fortune-generator.ts` builds the address of the yearly article from the clock of the server: on 1 January it changes, while `public/data/blog/index.json` still names the old one.
  - `src/data/blogPostLoader.ts` is for the list in the browser and reads `public/data/blog/index.json`; the server takes all articles from blog-posts-sync.ts.
- Addresses: `/blog`, `/blog/[slug]`
- Tests that load it: `tests/data/seo-posts`, `tests/data`, `tests/lib/saju`

### Shared links and share pictures

`src/app/r`, `src/app/shared`, `src/app/api/share`, `src/lib/share`, `src/components/share` (large)

What a friend sees when somebody shares a result, and the pictures for stories.

- **Start here**
  - `src/app/r/[token]/page.tsx`: every shared link
  - `src/app/r/[token]/opengraph-image.tsx`: its picture
  - `src/lib/share/storySafe.ts`: what may stand on a public picture
  - `src/lib/share/ogFont.ts` `loadOgFonts`
- **Must not break**
  - No birth date, birth time, city or full name in a shared link or picture.
- **Check**
  - `npx vitest run tests/lib/share tests/app/r tests/app/api/share tests/components/share` (40 s)
- **Traps**
  - The pictures load their fonts from Google while they are drawn; without a network the letters are missing.
  - Six routes create links with nearly the same code (calendar day, calendar month, compatibility, life, report, tarot).
- Addresses: `/api/share/[id]`, `/r/[token]`, `/shared/[id]`
- Called from: `/shared/[id]`
- Loaded by: `/2027`, `/calendar/*`, `/compatibility/free`, `/destiny`, `/integrated-report`, `/tarot/*`, `/year-report/[id]`; `/api/calendar/share`, `/api/social/card`, `/api/year-report/[id]/ics`
- Tests that load it: `tests/app/api/share`, `tests/components/calendar/tiers`, `tests/components/share`, `tests/lib/share` and more

## Social posting

### Social: what the posts say

`src/lib/social` (large)

Writes the posts of the day for Threads and Instagram from engine facts, keeps the best of several tries, and throws out what is unsafe or repeated. Everything in this folder that the areas below do not name.

- **Start here**
  - `docs/social/GROWTH_MONTH.md`: settings and times; read this first
  - `src/lib/social/generateDrafts.ts` `fillDailyDrafts`
  - `src/lib/social/draftJudge.ts` `validateCandidate`: rules in code, then a judge, then a safety check
  - `src/lib/social/topicPlan.ts` `CALENDAR_ANGLES`
  - `src/lib/social/publicTextRules.ts` `copySafetyHits`: words that may never go out
- **Must not break**
  - Facts come only from the engine. The same day gives the same subject.
  - An answer of the judge that cannot be read means "no".
  - The positions in `CALENDAR_ANGLES` are ids: never delete an entry, mark it `retired: true`.
  - Add good and bad sentences to `tests/lib/social/copySafety.golden.test.ts` before you change a word rule.
- **Check**
  - `npx vitest run tests/lib/social/copySafety tests/lib/social/generateDrafts tests/lib/social/draftJudge tests/lib/social/series tests/lib/social/repeatGuard` (1 minute). All of social: `npx vitest run tests/lib/social` (4.5 minutes).
- **Traps**
  - "No post" can be right: a repeated subject (3 days) or text (7 days) is skipped on purpose.
  - `src/lib/social/holidays.ts` knows the Lunar New Year only for 2027 and 2028. `src/lib/social/series.ts` has fixed dates.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/admin/social`; `/api/admin/*`, `/api/cron/*`, `/api/social/card`
- Tests that load it: `tests/app/api/admin`, `tests/app/api/cron`, `tests/lib/social/agent`, `tests/lib/social`

### Social: schedule, posting once, pause

`src/lib/social/publish`, `src/lib/social/schedule.ts`, `src/lib/social/draftStore.ts`, `src/lib/social/dayKey.ts`, `src/lib/social/pause.ts`, `src/lib/social/status.ts`, `src/lib/social/selfLinkReply.ts`, `src/lib/social/types.ts` (large)

Which draft goes out in which run, posted exactly once, and a way for the owner to stop everything.

- **Start here**
  - `src/lib/social/publish/index.ts` `publishAndRecord`: the only door for posts; Stories (`src/lib/social/stories.ts`) and answers have their own
  - `src/lib/social/schedule.ts` `PUBLISH_SLOT_HOURS_UTC`
  - `src/lib/social/draftStore.ts` `mutateDrafts`
  - `src/lib/social/dayKey.ts` `SOCIAL_DAY_TIMEZONE`: the day of New York counts
  - `src/lib/social/pause.ts` `isPaused`
- **Must not break**
  - Lock, read again, look for the mark, post, write the mark first, then the draft.
  - When it is not certain that a post went out, it is never tried again by itself.
  - The hours here equal those in `vercel.json` (a test compares them).
  - No Korean letter goes out: `englishOnlyProblem` runs on every way.
  - Every change of a draft goes through `mutateDrafts`.
- **Check**
  - `npx vitest run tests/lib/social/publish tests/lib/social/schedule tests/lib/social/draftStore tests/lib/social/pause tests/config/vercelCrons` (15 s)
- **Traps**
  - When Redis cannot be read, posting counts as paused; writing drafts does not.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/admin/agent`, `/admin/social`; `/api/admin/*`, `/api/cron/*`, `/api/social/card`, `/api/track/*`
- Tests that load it: `tests/app/api/admin`, `tests/app/api/cron`, `tests/lib/social/agent`, `tests/lib/social` and more

### Social: what Claude may cost

`src/lib/social/spend.ts`, `src/lib/social/llm.ts` (medium)

A ledger per month in Redis that keeps social text under 200 dollars.

- **Start here**
  - `src/lib/social/spend.ts` `SOCIAL_BUDGET_CAP_USD`: the header explains every number
  - `src/lib/social/llm.ts` `callSocialClaude`
- **Must not break**
  - Reserve before the call, settle after it.
  - A setting can only lower a limit. Without Redis the answer is "off", never "no limit".
  - Every social call to Claude goes through `src/lib/social/llm.ts` (a test looks for others).
- **Check**
  - `npx vitest run tests/lib/social/spend tests/lib/social/llm tests/llm-cost-policy-guard` (10 s)
- **Traps**
  - "boost" means three things: permission to think longer (spend.ts), the model for that (llm.ts), and "this post deserves a paid ad" (boost.ts).
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/api/admin/*`, `/api/cron/*`
- Tests that load it: `tests/app/api/admin`, `tests/lib/social/agent`, `tests/lib/social`

### Social: comments and people in danger

`src/lib/social/replies`, `src/lib/social/crisisReplyTemplate.ts` (large)

Reads comments, answers harmless ones, hides spam, and tells the owner at once when somebody sounds in danger.

- **Start here**
  - `src/lib/social/replies/runReplies.ts` `runReplies`
  - `src/lib/social/replies/classify.ts` `deterministicVerdict`
  - `src/lib/social/replies/crisisAlert.ts` `sendCrisisAlert`
- **Must not break**
  - The bot never answers a comment about self-harm. A person does, with `src/lib/social/crisisReplyTemplate.ts`.
  - That search runs also while answers are switched off.
  - No comment text is stored or sent in the alert.
- **Check**
  - `npx vitest run tests/lib/social/replies` (10 s)
- **Traps**
  - Compare the field names marked UNVERIFIED in the code with a real answer of Meta before you build on them.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/admin/social`; `/api/admin/*`, `/api/cron/*`
- Tests that load it: `tests/app/admin`, `tests/app/api/admin`, `tests/app/api/cron`, `tests/lib/social/replies` and more

### Social: the assistant in the admin

`src/lib/social/agent` (large)

The chat in /admin/agent. It reads the state, drafts texts and prepares actions; a person confirms every post.

- **Start here**
  - `docs/social/AGENT.md`
  - `src/lib/social/agent/loop.ts` `runAgentTurn`
  - `src/lib/social/agent/tools.ts` `PROMPT_HASH`
  - `src/lib/social/agent/cards.ts` `confirmCard`
- **Must not break**
  - Posting happens only in `confirmCard`, after a click.
  - Text from outside is marked as untrusted, and after it the assistant may do less.
  - A change in tools.ts or systemPrompt.ts changes `PROMPT_HASH` and closes all open conversations. That is allowed, but do it on purpose.
- **Check**
  - `npx vitest run tests/lib/social/agent tests/app/api/admin/social` (20 s)
- **Traps**
  - `src/lib/social/agent/contract.ts` imports nothing, because the browser reads it too.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/api/admin/*`
- Tests that load it: `tests/app/api/admin`, `tests/lib/social/agent`

### Social: pictures, stories, short videos

`src/lib/social/cardDesign`, `src/lib/social/cardImageUrl.ts`, `src/lib/social/inkArt.ts`, `src/lib/social/aiImage.ts`, `src/lib/social/drawnText.ts`, `src/lib/social/visualText.ts`, `src/lib/social/visuals.ts`, `src/lib/social/video.ts`, `src/lib/social/shortVideoKit.ts`, `src/lib/social/shortVideoCopy.ts`, `src/lib/social/stories.ts`, `src/app/api/social` (very large)

Draws the ink cards for posts and stories, builds carousels and moving clips, and a kit for videos the owner uploads by hand.

- **Start here**
  - `src/app/api/social/card/route.tsx`: the address of every picture
  - `src/lib/social/cardDesign/ink/request.tsx`: address to card
  - `src/lib/social/cardDesign/ink/layouts.tsx`: read the rules in its header first
  - `src/lib/social/visuals.ts`: carousels and clips
  - `src/lib/social/stories.ts` `runIgStories`
- **Must not break**
  - The text is checked exactly as it is drawn (`src/lib/social/cardDesign/ink/drawnCopy.ts`).
  - One animal per zodiac picture. Instagram needs JPEG.
  - The picture route loads pictures only from our own store (`isAllowedCardBg`).
- **Check**
  - `npx vitest run tests/lib/social/cardDesign tests/lib/social/visuals tests/lib/social/video tests/lib/social/stories tests/app/api/social` (1 minute). Then look at a picture: /api/social/card with a local server.
- **Traps**
  - Fonts, widths and the small tarot signs are made by `scripts/social`. Do not edit them.
  - Without `BLOB_READ_WRITE_TOKEN` a clip is skipped without an error.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Addresses: `/api/social/card`
- Called from: no page in src
- Loaded by: `/admin/social`; `/api/admin/*`, `/api/cron/*`
- Tests that load it: `tests/app/api/admin`, `tests/app/api/cron`, `tests/lib/social/cardDesign`, `tests/lib/social` and more

### Social: results and learning

`src/lib/social/insights.ts`, `src/lib/social/threadsAccount.ts`, `src/lib/social/clicks.ts`, `src/lib/social/learn.ts`, `src/lib/social/weeklyBrief.ts`, `src/lib/social/boost.ts`, `src/lib/social/direction.ts` (large)

Reads the numbers back, writes a short playbook for the next posts, and a weekly summary for the owner.

- **Start here**
  - `src/lib/social/learn.ts` `learningEnabled`
  - `src/lib/social/insights.ts` `refreshMetricsForDate`
  - `src/lib/social/weeklyBrief.ts` `buildWeeklyBrief`
- **Must not break**
  - The playbook needs ten posts with numbers, and every line names its evidence.
  - New numbers are added to old ones, never put in their place.
- **Check**
  - `npx vitest run tests/lib/social/learn tests/lib/social/insights tests/lib/social/weeklyBrief tests/lib/social/threadsAccount tests/lib/social/boost` (10 s)
- **Traps**
  - When Meta renames a number, it looks like "no data", not like an error.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/api/admin/*`, `/api/cron/*`
- Tests that load it: `tests/app/api/admin`, `tests/app/api/cron`, `tests/lib/social/agent`, `tests/lib/social`

### Social: the two logins

`src/lib/social/igToken.ts`, `src/lib/social/threadsToken.ts` (small)

Keeps the logins for Instagram and Threads alive and encrypted in Redis.

- **Start here**
  - `src/lib/social/threadsToken.ts` `refreshThreadsToken`
  - `src/lib/social/igToken.ts` `refreshIgToken`
- **Must not break**
  - A login that is not renewed for 60 days dies, and all posting stops.
- **Check**
  - No test covers these two files. After a change, look at the last run in /admin/automation.
- **Traps**
  - The two files are twins: a repair in one belongs into the other too.
- **Read before you change it:** [docs/code-map/guides/social.md](code-map/guides/social.md)
- Loaded by: `/api/admin/*`, `/api/cron/*`
- Tests that load it: `tests/app/api/admin`, `tests/lib/social`

## Owner's console, jobs, numbers

### Admin: pages and routes

`src/app/admin`, `src/app/api/admin`, `src/lib/admin` (very large)

The console of the owner, in Korean on purpose: customers, money, visitors, social posts, jobs.

- **Start here**
  - `src/app/admin/AdminNav.tsx` `NAV_GROUPS`: the menu
  - `src/app/admin/layout.tsx`: the lock of every admin page
  - `src/app/admin/reconcile/ReconcileClient.tsx`: somebody paid and got no credits: look, then give
  - `src/lib/admin/realUser.ts` `realUserWhere`: who counts as a customer
  - `src/lib/admin/businessDay.ts` `BUSINESS_TIME_ZONE`: when a day begins (Seoul)
  - `src/lib/admin/ledgerLabels.ts` `TX_REASON_LABEL`: words for the reasons in the ledger
- **Must not break**
  - Every route here calls `createAdminGuard`.
  - Every count of customers uses `realUserWhere`: the user table holds tens of thousands of empty rows.
  - Money actions write a line into the audit log.
  - `HANDLED_STRIPE_EVENT_TYPES` in `src/lib/admin/stripeEvents.ts` equals what the Stripe webhook handles.
- **Check**
  - `npx vitest run tests/app/admin tests/app/api/admin tests/lib/admin` (2 to 3 minutes; run one file while working)
- **Traps**
  - `src/app/admin/refunds/RefundClient.tsx` and `src/app/admin/grant-credits/GrantCreditsClient.tsx` are the living forms, although their pages only send on.
  - Amounts from Stripe are in the smallest unit: use `src/app/admin/stripeAmount.ts` ($9.99 once showed as 999 won).
  - Opening /admin/visitors can change the database: the route adds missing columns.
- **Read before you change it:** [docs/code-map/guides/money.md](code-map/guides/money.md)
- Addresses: `/admin`, `/admin/agent`, `/admin/anomalies`, `/admin/audit`, `/admin/automation`, `/admin/credits`, `/admin/dashboard`, `/admin/free-funnel` and more
- Called from: `/admin/*`
- Loaded by: `/api/cron/anomaly-check`, `/api/track/visit`
- Tests that load it: `tests/app/admin`, `tests/app/api/admin`, `tests/app/api`, `tests/lib/admin` and more

### Scheduled jobs

`src/app/api/cron` (medium)

What runs without anybody pressing a button. The list with times stands above.

- **Start here**
  - `vercel.json`: the times
  - `src/app/api/cron/ig-token-refresh/route.ts`: the shortest one, good to copy
  - `src/app/admin/automation`: shows the last runs
- **Must not break**
  - Every job compares `CRON_SECRET` with `timingSafeCompare` and refuses without it.
  - A job that sends or pays must bear being called twice: see `publishAndRecord` and `settleStaleYearReports`.
- **Check**
  - `npx vitest run tests/app/api/cron tests/config/vercelCrons tests/route-protection-guard` (40 s)
- **Traps**
  - A job more often than the plan of Vercel allows blocks every deployment.
  - The settlement of the 2027 report runs also while the sale is off: people have paid.
- Addresses: `/api/cron/anomaly-check`, `/api/cron/daily-fortune`, `/api/cron/ig-token-refresh`, `/api/cron/indexnow`, `/api/cron/keyday-push`, `/api/cron/reconcile-activity`, `/api/cron/reset-credits`, `/api/cron/social-drafts` and more
- Called from: no page in src
- Tests that load it: `tests/app/api/admin`, `tests/app/api/cron`, `tests/i18n`

### Web push, offline page, install hint

`src/lib/push`, `src/lib/pwa`, `src/components/push`, `src/components/pwa`, `src/app/offline` (medium)

Messages to phones and browsers, and what the site shows without a network.

- **Start here**
  - `public/push-sw.js`: the only service worker
  - `src/lib/push/sender.ts` `sendPushToTargets`
  - `src/lib/push/keyDay.ts` `buildKeyDayPayload`: "a big day for you"
  - `src/app/offline/route.ts`: the page without a network
- **Must not break**
  - /push-sw.js keeps its address.
  - Raise `OFFLINE_CACHE` in public/push-sw.js when the offline page changes, or phones keep the old one.
- **Check**
  - `npx vitest run tests/lib/push tests/lib/pwa tests/components/push tests/components/pwa tests/app/offline` (12 s)
- **Traps**
  - Without the VAPID keys the push jobs answer 503.
  - While developing, every service worker is removed at each visit.
- Addresses: `/offline`
- Loaded by: every page; `/api/admin/*`, `/api/cron/*`
- Tests that load it: `tests/app/api/cron`, `tests/components/pwa`, `tests/lib/calendar-engine/derivers`, `tests/lib/push` and more

### Counting visitors and steps

`src/lib/metrics`, `src/lib/metrics.ts`, `src/lib/analytics`, `src/lib/funnel`, `src/lib/performance`, `src/components/analytics`, `src/components/performance`, `src/app/api/track`, `src/types/analytics.d.ts` (medium)

How many people come, from where, and where they stop. Google Analytics and Clarity only after a yes; our own counter always.

- **Start here**
  - `src/components/analytics/VisitorBeacon.tsx`: our own counter
  - `src/lib/metrics/trackFunnelEvent.ts`: sends a step from the browser
  - `src/lib/metrics/funnelEventTypes.ts`: names of the steps
  - `src/lib/analytics/redactPageUrl.ts`: takes personal parts out of an address
  - `src/lib/funnel/counselorSuggestions.ts`
- **Must not break**
  - No birth data, name or question in a counted address: a new personal query word goes into `src/lib/analytics/redactPageUrl.ts`.
  - A new step stands in the list of names and in the allow list of its route.
- **Check**
  - `npx vitest run tests/lib/metrics tests/lib/analytics tests/lib/funnel tests/app/api/track tests/components/analytics` (15 s)
- **Traps**
  - `@/lib/metrics` is the file (counters in memory, gone at every restart). The folder is `@/lib/metrics/index` or a file in it.
  - "Not available" is not zero: `src/lib/metrics/shareCounts.ts` says which of the two it is.
- Addresses: `/api/track/event`, `/api/track/funnel`, `/api/track/visit`
- Called from: the frame of every page, `/`, `/2027`, `/auth/signin`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report` and more
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/admin`, `tests/components/analytics`, `tests/lib/analytics`, `tests/lib/metrics` and more

### Errors, logs, health checks

`src/lib/telemetry.ts`, `src/lib/logger.ts`, `src/lib/logger`, `src/lib/ops`, `src/instrumentation.ts`, `src/instrumentation-client.ts`, `src/app/api/health`, `src/app/api/db-ping` (medium)

Log lines, errors to Sentry, GitHub issues made from them, and two addresses that say whether the star library and the database work.

- **Start here**
  - `src/lib/logger.ts` `logger`: instead of console
  - `src/lib/telemetry.ts` `captureException`
  - `src/lib/ops/githubIssue.ts`
- **Must not break**
  - Never call `logger.error` inside `captureException` or `captureServerError`: that endless loop once froze the server.
  - No birth data, question, mail address or token in a log line.
- **Check**
  - `npx vitest run tests/lib/logger tests/lib/telemetry tests/lib/ops` (10 s)
- **Traps**
  - Without `AUTOFIX_GITHUB_REPO` and `AUTOFIX_GITHUB_TOKEN` no issue is made and nothing says so.
- Addresses: `/api/db-ping`, `/api/health/engine`
- Called from: no page in src
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/admin`, `tests/app/api/astrology`, `tests/lib/api`, `tests/lib/auth` and more

## Frame, looks and words

### The frame of every page

`src/app/layout.tsx`, `src/app/ClientProviders.tsx`, `src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/not-found.tsx`, `src/contexts`, `src/components/ui`, `src/components/providers`, `src/components/ErrorBoundary.tsx`, `src/components/PrefetchLinks.tsx`, `src/components/common` (large)

Header, menu, footer, sky, windows for "no credits" and "please sign in", error pages, small shared parts.

- **Start here**
  - `src/app/layout.tsx`: and `src/app/ClientProviders.tsx`
  - `src/components/ui/GlobalHeader.tsx`: and `src/components/ui/headerTheme.ts`
  - `src/contexts/CreditModalContext.tsx`
  - `src/components/ui/ErrorScreen.tsx`: the one error page
- **Must not break**
  - A new page is looked up in three lists: `GlobalHeader.tsx` (no header), `headerTheme.ts` (light pages), `Footer.tsx` (no footer).
  - State that is set right after loading stays inside a transition, or the loading screen flashes (#1738, #1741).
  - After buying, people come back to the page they left.
- **Check**
  - `npx vitest run tests/components/ui tests/contexts tests/app/ClientProviders tests/a11y` (1.5 minutes)
- **Traps**
  - A paid call made with plain `fetch` opens no window. Use `apiFetch`.
  - src/components/ui/BackButton.tsx shows nothing, on purpose.
  - No test looks at the looks: compare pictures at 390 and 1440 pixels.
- Loaded by: every page
- Tests that load it: `tests/a11y`, `tests/app`, `tests/components/auth`, `tests/components/ui` and more

### Styles and fonts

`src/app/globals.css`, `src/styles`, `src/app/fonts` (large)

Rules that reach every page. Most parts have their own `*.module.css` beside them.

- **Start here**
  - `src/app/globals.css`
  - `src/styles/z-index.css`: what lies above what
- **Must not break**
  - The rule for buttons on phones, with its three `:not()` parts, belongs together with the blocks that undo it and with `tests/app/2027/yearLandingCss.test.ts`.
  - Cards at the bottom step aside through `data-bottom-card`, `data-composer-typing` and `data-bottom-overlay`.
  - Fonts stay in the repository: a build must not need Google.
- **Check**
  - `npx vitest run tests/app/2027/yearLandingCss tests/components/consent tests/hooks` (15 s), then look at a phone width
- **Traps**
  - On phones a class name that contains fade, slide or scale gets a transform; a fixed part inside it then stands in the wrong place.
  - Tailwind reads only src/app and src/components: class names written in src/lib get no style.
- Loaded by: every page

### Home and the birth form

`src/app/(main)`, `src/components/birth` (large)

The start page, and the form that asks for a birth before a personal page.

- **Start here**
  - `src/app/(main)/MainPageClient.tsx`
  - `src/app/(main)/birthInfoStorage.ts`: the one place for birth data in the browser
  - `src/components/birth/BirthGate.tsx`: asks before a personal page
- **Must not break**
  - `birthInfoFromQuery` and `buildReportBirthQuery` stay exact opposites.
  - A page that failed is remembered for 30 minutes, or the gate sends people round in a circle.
- **Check**
  - `npx vitest run tests/app/MainPageClient tests/app/birthInfoStorage tests/components/birth` (15 s)
- **Traps**
  - Some words must not be visible on the home page in CI: read `scripts/check-ssr-placeholders.mjs` before you change its text.
- Addresses: `/`
- Loaded by: `/2027`, `/calendar/*`, `/compatibility/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/profile`
- Tests that load it: `tests/app/calendar`, `tests/app`, `tests/components/analytics`, `tests/components/birth` and more

### Information pages

`src/app/about`, `src/app/faq`, `src/app/contact`, `src/app/api-docs` (large)

About, questions and answers, contact. /api-docs shows a list of routes.

- **Start here**
  - `src/app/about/page.tsx`
  - `src/app/faq/page.tsx`
  - `src/lib/config/contact.ts` `SUPPORT_EMAIL`: the only mail address to show
- **Must not break**
  - A claim on these pages is true in the code. Look it up before you write it.
- **Check**
  - `npx vitest run tests/app/faq tests/components/seo tests/app/pages-smoke` (10 s). No test opens /about or /contact.
- **Traps**
  - `public/openapi.json`, shown on /api-docs, names addresses that do not exist.
  - The questions stand twice: on the page, and as a short list for search engines in `src/app/faq/layout.tsx`. No test compares the two.
- Addresses: `/about`, `/api-docs`, `/contact`, `/faq`
- Tests that load it: `tests/app/faq`

### Languages

`src/i18n`, `src/lib/i18n` (medium)

Korean and English, and the switch that keeps the site English only.

- **Start here**
  - `src/i18n/localeSwitch.ts` `KO_SWITCH`, `enabledLocale`, `chatReplyLang`: `KO_SWITCH` is the line to change; the rest of the code reads it as `KO_ENABLED`
  - `src/i18n/I18nProvider.tsx`
  - `src/i18n/locales`
- **Must not break**
  - Every choice of language goes through `enabledLocale`. Only the answer in a chat may differ (`chatReplyLang`).
  - The Korean and the English file hold the same keys.
- **Check**
  - `npx vitest run tests/i18n tests/proxy.enOnly` (10 s) and `npm run lint:mojibake`
- **Traps**
  - Most of the keys are asked for by nobody, and a key that does not exist shows its English fallback: a wrong key is not seen while the site is English.
  - On the server only some of the files are loaded; any other key turns into a made-up label.
- Loaded by: every page; most API routes
- Tests that load it: `tests/app/api/counselor`, `tests/app`, `tests/i18n`, `tests` and more

### Search engines

`src/components/seo`, `src/lib/seo`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/indexnow.txt` (medium)

Titles, descriptions, data for search engines, the list of addresses.

- **Start here**
  - `src/components/seo/SEO.tsx`
  - `src/app/sitemap.ts`
- **Must not break**
  - /logo.png, /og-image.png and /og-card-v2.png keep their names.
  - Each page has one canonical address.
- **Check**
  - `npx vitest run tests/components/seo tests/lib/seo tests/app/sitemap` (10 s)
- **Traps**
  - The questions and answers for /about in SEO.tsx go to search engines but stand nowhere on the page.
- Addresses: `/indexnow.txt`
- Loaded by: every page; `/api/cron/indexnow`
- Tests that load it: `tests/app`, `tests/components/seo`, `tests/lib/seo`

### Shared browser behaviour

`src/hooks` (medium)

Focus in windows, the keyboard on phones, scrolling, a reload after a deployment, the city field.

- **Start here**
  - `src/hooks/useFocusTrap.ts`
  - `src/hooks/useKeyboardInset.ts`
  - `src/hooks/useStaleChunkReload.ts`
  - `src/hooks/useCityAutocomplete.ts`
- **Must not break**
  - `useStaleChunkReload` reloads a broken page once, never twice within 30 seconds.
- **Check**
  - `npx vitest run tests/hooks` (10 s)
- **Traps**
  - `useMyCircle.ts` is only a type.
  - `useLowEndDevice` hides effects on weak devices: two computers may show different pages.
- Loaded by: every page
- Tests that load it: `tests/hooks`

### Logo and loading screens

`src/components/branding` (small)

The logo and what people see while a page loads.

- **Start here**
  - `src/components/branding/BrandSplash.tsx`
  - `src/components/branding/CounselorLoading.tsx`
- **Must not break**
  - A loading screen is as light or dark as the page after it.
- **Check**
  - No test: open the page with a slow network.
- Loaded by: `/`, `/about`, `/admin/dashboard`, `/blog/*`, `/compatibility/*`, `/contact`, `/destiny-counselor`, `/faq` and more

## Ground

### Database

`prisma`, `prisma.config.ts`, `src/lib/db` (small)

The tables, their history, and the one database client.

- **Start here**
  - `prisma/schema.prisma`
  - `src/lib/db/prisma.ts` `prisma`
  - `src/lib/db/retry.ts` `withDbRetry`
  - `src/lib/db/dataRetention.ts` `RETENTION`: how long rows are kept
  - `scripts/prisma-schema-verify.js`: looks at the real database at every deployment
- **Must not break**
  - Never edit a migration that has run. A new column is optional or has a default, because old code runs beside new code for a while.
  - A big index is made by hand with CONCURRENTLY first (docs/DEPLOYMENT.md).
  - No column is removed while a stored row or an open branch may need it.
- **Check**
  - `npx vitest run tests/lib/db tests/database` (10 s) and `npx prisma validate`
- **Traps**
  - Migrations run by themselves at every deployment (`npm run vercel-build`).
  - Many columns are left over from old plans (monthly, used, compatibility, followUp).
- Loaded by: `/2027`, `/admin/*`, `/calendar/*`, `/destiny`, `/shared/[id]`, `/year-report/*`; most API routes
- Tests that load it: `tests/app/api/admin`, `tests/app/api/me`, `tests/app/api`, `tests/lib/auth` and more

### Cache, limits, calls to the outside

`src/lib/cache`, `src/lib/rateLimit.ts`, `src/lib/request-ip.ts`, `src/lib/http.ts` (medium)

Redis with its keys and versions, limits per visitor, the address of a visitor, fetch with a time limit.

- **Start here**
  - `src/lib/cache/redis-cache.ts` `cacheGet`, `cacheSet`
  - `src/lib/cache/engineVersions.ts`: all version numbers of stored results
  - `src/lib/rateLimit.ts` `rateLimit`
  - `src/lib/request-ip.ts` `getClientIp`
  - `src/lib/http.ts` `fetchWithRetry`
- **Must not break**
  - A changed result needs a new version number, or people see the old one for up to 30 days.
- **Check**
  - `npx vitest run tests/lib/cache tests/redisCache tests/lib/redis-cache tests/lib/rateLimit tests/lib/request-ip tests/lib/http` (20 s)
- **Traps**
  - Without Redis nothing is kept and nothing complains: pages are only slow.
  - `fetchWithRetry` repeats a POST too.
- Loaded by: `/2027`, `/admin/*`, `/calendar/*`, `/destiny`, `/destiny-counselor`, `/integrated-report`, `/pricing`, `/r/[token]` and more; most API routes
- Tests that load it: `tests/app/api/cron`, `tests/lib/cache`, `tests/lib/social`, `tests/lib` and more

### Small helpers and shared types

`src/lib/utils`, `src/lib/utils.ts`, `src/lib/constants`, `src/lib/validation`, `src/types` (medium)

Small functions without a home elsewhere. Look here before you write a new one.

- **Start here**
  - `src/lib/utils`
  - `src/lib/constants/api-limits.ts`
  - `src/lib/validation/patterns.ts`
- **Check**
  - `npx vitest run tests/lib/utils tests/lib/constants tests/lib/validation` (10 s)
- **Traps**
  - `@/lib/utils` is the file src/lib/utils.ts, not the folder.
  - src/types/saju-api.ts describes the answer of /api/saju, which outside callers may read.
- Loaded by: every page; most API routes
- Tests that load it: `tests/lib/constants`, `tests/lib/utils`, `tests/lib`, `tests` and more

## Around the code

### Tests

`tests`, `vitest.config.ts`, `tsconfig.test.json` (very large)

Unit tests, the golden files, and guards that read the source.

- **Start here**
  - `tests/setup.ts`: what is false in every test
  - `tests/helpers/realEphemeris.ts`: real star files
  - `tests/route-protection-guard.test.ts`: and `tests/paid-routes-money-guards.test.ts`: two of the guards
  - `docs/TESTING_AND_GUARDRAILS.md`
- **Must not break**
  - A golden file changes only together with a reason and a new version number.
- **Check**
  - `npm run check:changed` finds the tests of your change (3 to 8 minutes)
- **Traps**
  - Files in tests are not type-checked.
  - vitest looks for a part of a path: a wrong name among several is silently ignored.
- **Read before you change it:** [docs/code-map/guides/tests.md](code-map/guides/tests.md)

### Browser tests

`e2e`, `playwright.config.ts`, `playwright.ci.config.ts`, `playwright.calendar.config.ts` (very large)

Playwright. The folder critical-flows holds the ways to money.

- **Start here**
  - `e2e/critical-flows`
  - `playwright.ci.config.ts`: what runs on a pull request
- **Check**
  - `npm run test:e2e:calendar` for the calendar; `npx playwright test -c playwright.ci.config.ts` after a build
- **Traps**
  - On a pull request only the smoke file and the Stripe checkout file can stop the merge; three sets about layout run too but only warn. All others run by hand.
- **Read before you change it:** [docs/code-map/guides/tests.md](code-map/guides/tests.md)

### Scripts

`scripts` (very large)

Checks, generators, and tools for the database and for money.

- **Start here**
  - `package.json`: which name runs which script
  - `scripts/README.md`: the tools that are started by hand, and what they need
  - `scripts/check-changed.ts`: the check for daily work
  - `scripts/docs/generate.ts`: fills the generated parts of docs
  - `scripts/validate-env.js`: are the settings complete? (`npm run check:env`)
- **Must not break**
  - `npm run vercel-build` runs on every deployment and changes the database.
- **Check**
  - `npx vitest run tests/scripts tests/docs` (30 s)
- **Traps**
  - Scripts are not type-checked in CI.
  - Files with "generated" in the name or header are made by a script: change the script.
- Tests that load it: `tests/config`, `tests/docs`, `tests/lib/credits`, `tests/scripts`

### Checks on GitHub and before a commit

`.github`, `.husky`, `eslint-rules`, `eslint.config.mjs`, `knip.json` (small)

What must be green before a pull request is merged.

- **Start here**
  - `.github/workflows/pr-checks.yml`: the only full proof for a pull request
  - `.husky/pre-commit`
  - `eslint-rules/api-route-protection.mjs`: every route needs a guard
- **Must not break**
  - Merging to main deploys to production.
- **Check**
  - `npx vitest run tests/workflows` (5 s)
- **Traps**
  - The title of a pull request must look like `feat(calendar): ...`, or the check fails.
  - A changed file outside scripts may not hold `console.log` anywhere, also not in an old line.
  - deploy-production.yml, slo-report.yml and the load tests prove nothing about a change.

### Files served as they are

`public`

Pictures of the cards, icons, the list of cities, star files, the service worker.

- **Start here**
  - `public/manifest.json`
  - `public/ephe`: the star files
  - `public/push-sw.js`
- **Must not break**
  - Browsers keep these files for a year: a changed picture needs a new name.
  - public/ephe is needed on the server in production.
- **Check**
  - `npx vitest run tests/lib/pwa`, then open the file in a browser
- **Traps**
  - `public/data/cities.min.json` and `public/pdf.worker.min.mjs` are made by scripts.

### Documents

`docs`

docs/archive is history: do not work from it.

- **Start here**
  - `docs/DOCS_INDEX.md`
  - `docs/REFACTOR_PLAN.md`: what is still double or confusing, and the order to repair it
  - `docs/reference/api-routes.md`: every route, made by a script
- **Check**
  - `npm run docs:sync` after a change of routes, prices, orbs or this map; `npx vitest run tests/docs`
- **Traps**
  - Text between `gen:` marks is made by `scripts/docs/generate.ts`. Your change there is lost.

### Phone app shell

`android`, `capacitor.config.ts` (small)

An Android shell that opens the live site. Not in a store.

- **Start here**
  - `capacitor.config.ts`
- **Check**
  - It cannot be built here.

<!-- /gen:code-map-areas -->
