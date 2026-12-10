# Social growth month — runbook

Owner decisions this runbook implements: social runs on **Claude API credit only, at most
$200/month** (spent on quality, never burned, never exceeded); **no new paid image/video
model** (visuals are rendered by our own code: the satori card route and ffmpeg; Claude
only writes words and structure, never people, faces, real persons or brands); **Threads 4
posts/day, Instagram 2 posts/day** by default (was 8 / 3; the env vars below still raise it);
**comment auto-replies on**; social is **English-only, US-first**. The content day is the
America/New_York calendar day (`src/lib/social/dayKey.ts`).

Build contract and design notes live with the code:
`src/lib/social/{spend,llm,generateDrafts,draftJudge,schedule,visuals,learn,insights,status}.ts`,
`src/lib/social/replies/`, `src/lib/social/publish/`.

## 1. What to set in Vercel

Unset variables fall back to the defaults below. Values already set in Vercel override
them, so check the project's env first (the publish limits in particular may be pinned).

| Variable                        | Default when unset           | Recommended for production | What it does / kill switch                                                                |
| ------------------------------- | ---------------------------- | -------------------------- | ----------------------------------------------------------------------------------------- |
| `SOCIAL_AUTO_PUBLISH`           | empty (manual only)          | `en`                       | Empty stops all automatic posting. `en` posts the English drafts.                         |
| `SOCIAL_THREADS_DAILY_LIMIT`    | 4                            | 4 (or unset)               | Threads posts per ET day, 1–10.                                                           |
| `SOCIAL_IG_DAILY_LIMIT`         | 2                            | 2 (or unset)               | Instagram posts per ET day, 1–10.                                                         |
| `SOCIAL_LLM`                    | on                           | unset                      | **Master kill switch**: `off` ⇒ no social Claude call at all.                             |
| `SOCIAL_LLM_MONTHLY_BUDGET_USD` | 200                          | 200                        | Monthly cap, clamped to 0–200. `0` = off. Lean at 85 %, off at 100 %.                     |
| `SOCIAL_DRAFT_CANDIDATES`       | 3                            | unset                      | Best-of-N per slot, 1–3. `1` = no judge call.                                             |
| `SOCIAL_DRAFT_ANGLES`           | 2                            | unset                      | `1` = back to 6 drafts/day (angle A only).                                                |
| `SOCIAL_TEMPLATE_FALLBACK`      | off                          | unset                      | When the budget mode is off: `on` ⇒ deterministic template copy, otherwise skip the slot. |
| `SOCIAL_AUTO_REPLY`             | off                          | `on`                       | Required for any comment reply. Unset = replies stop.                                     |
| `SOCIAL_REPLY_DAILY_LIMIT`      | 40                           | 40                         | Replies per ET day, 0–100. Lean mode caps it at 10.                                       |
| `SOCIAL_LEARNING`               | on                           | unset                      | `off` ⇒ no weekly learning call and no playbook in draft prompts.                         |
| `SOCIAL_IG_CAROUSELS`           | on (1/day)                   | unset                      | `off`/`0` ⇒ no carousel slides; `n` ⇒ 0–3 per day.                                        |
| `SOCIAL_KINETIC_REELS`          | on (1/day, needs Blob token) | unset                      | `off`/`0` ⇒ no kinetic reels; `n` ⇒ 0–2 per day.                                          |
| `BLOB_READ_WRITE_TOKEN`         | —                            | set                        | Needed to store rendered reels. Without it no reel is rendered.                           |
| `ANTHROPIC_API_KEY`             | —                            | set                        | Without it every social Claude call is skipped (mode off).                                |
| `SOCIAL_AGENT`                  | on                           | unset                      | Admin chat agent at `/admin/agent`. `off` ⇒ chat disabled; pause/direction buttons work.  |
| `SOCIAL_AGENT_DAILY_USD`        | 5                            | unset                      | Agent cap per UTC day in full mode, 0–20 (lean: `SOCIAL_AGENT_LEAN_DAILY_USD`, 2, 0–5).   |
| `SOCIAL_AGENT_MONTHLY_USD`      | 50                           | unset                      | Agent cap per month, 0–200, inside the $200 social budget. See [AGENT.md](./AGENT.md).    |
| `CRON_SECRET`                   | —                            | set                        | Every cron route rejects requests without it.                                             |

Unchanged meaning: `SOCIAL_VIDEO` (legacy Ken Burns reels, opt-in), `THREADS_*`, `IG_*`.

Changed: `SOCIAL_AI_IMAGES` (the Replicate per-category card background, a paid image API
outside the $200 Claude budget) is now **opt-in** — it runs only with `SOCIAL_AI_IMAGES=on`
plus `REPLICATE_API_TOKEN` and `BLOB_READ_WRITE_TOKEN`. Unset = no Replicate call, even if the
token is still in Vercel (owner decision: no paid image API spend). Cards fall back to the
code-rendered gradient background.

### What changes on deploy with the new variables unset

1. Social drafting moves to Opus 5.5 (set in `src/lib/config/llm-policy.ts`) with best-of-3
   and a judge call: about $3–5/day of Claude spend, hard-capped at $200/month by the guard.
2. 12 drafts/day (6 categories × 2 angles) instead of 6.
3. The content day key moves from KST to America/New_York. The drafts cron runs
   08:35 / 09:05 / 09:35 UTC instead of 21:00 UTC; the admin page opens on the ET date.
4. The publish cron fires 9×/day on US slots; default limits become Threads 4 / IG 2 — only
   when `SOCIAL_AUTO_PUBLISH` is set and only if Vercel does not already pin the limits.
5. When Instagram is configured (`IG_USER_ID` + `IG_ACCESS_TOKEN`), Instagram gets 1 carousel
   - 1 kinetic reel per day (code-rendered; the reel only with `BLOB_READ_WRITE_TOKEN`). Without
     IG keys no visual is bought or rendered, and Threads does not hold visual drafts back for IG.
     A reel whose container fails or does not finish encoding within 75 s is posted as the card
     image in the same call; a draft that failed on a platform is tried last in later slots.
6. The weekly learning cron runs (no Claude call until at least 10 posts have metrics).
7. Comment auto-replies stay **off** until `SOCIAL_AUTO_REPLY=on`.
8. Legacy `SOCIAL_VIDEO=on` Ken Burns rendering is limited to the IG-bound top drafts.
9. One compatibility theme (zodiac-animal matching) is replaced — that is never a topic.
10. The insights cron may run up to 300 s (was 60 s) because there are more posts to read.
    The admin "publish" button route also runs up to 300 s (was 60 s).
11. Social Claude spend needs the Upstash Redis ledger. If `UPSTASH_REDIS_REST_URL/TOKEN` are
    unset or Upstash is down, the budget mode is `off` (fail closed, logged as an error) — no
    social Claude call until the ledger is readable again.

## 2. Meta re-authorization (needed for replies)

Re-authorize both apps with the new scopes, keeping the existing publish and insights scopes:

- **Threads**: add `threads_read_replies` and `threads_manage_replies` (keep
  `threads_basic`, `threads_content_publish`, `threads_manage_insights`).
- **Instagram (Instagram Login)**: add `instagram_business_manage_comments` (keep
  `instagram_business_basic`, `instagram_business_content_publish`,
  `instagram_business_manage_insights`).

Put the newly issued tokens in `THREADS_ACCESS_TOKEN` / `IG_ACCESS_TOKEN`, then **delete the
Redis keys `social:threads:token` and `social:ig:token`** (Upstash console → Data Browser).
The code prefers the token the weekly refresh cron stored in Redis over the env value
(`getThreadsAccessToken` / `getIgAccessToken`), so without this step it keeps using the
refreshed copy of the _old_ grant and the new env token is ignored. With the keys gone it
reads the env token, and the next weekly refresh stores the refreshed new one. Without the
new scopes the replies cron logs a permission error once per day per platform and skips that
platform; nothing else breaks.

## 3. How to stop things

| To stop…                     | Do this                                                     |
| ---------------------------- | ----------------------------------------------------------- |
| All Claude spend for social  | `SOCIAL_LLM=off` (or `SOCIAL_LLM_MONTHLY_BUDGET_USD=0`)     |
| All automatic posting        | `SOCIAL_AUTO_PUBLISH=` (empty)                              |
| Comment replies              | unset `SOCIAL_AUTO_REPLY` (or `SOCIAL_REPLY_DAILY_LIMIT=0`) |
| Weekly learning + playbook   | `SOCIAL_LEARNING=off`                                       |
| Carousels / kinetic reels    | `SOCIAL_IG_CAROUSELS=off` / `SOCIAL_KINETIC_REELS=off`      |
| Best-of-N / the second angle | `SOCIAL_DRAFT_CANDIDATES=1` / `SOCIAL_DRAFT_ANGLES=1`       |
| The admin chat agent         | `SOCIAL_AGENT=off`                                          |

Env changes apply on the next request after Vercel redeploys or picks up the new values.

### Pause and the agent

Without a deploy, the **pause buttons** on `/admin/social` and `/admin/agent` stop posting
(`all`, `threads`, `instagram`), replies or drafting right away, until a time (≤ 14 days) or until
resumed. They are plain routes with no LLM, so they work when the agent is off or the budget is
off. **전체 정지** (`all`) stops posting and replies but not drafting, because the drafts cron runs
only once a day (08:35–09:35 UTC). Slots that come due while paused are forfeited, not made up
after resume. If Redis cannot be read, posting and replies count as paused (and nothing is
forfeited). The admin chat agent (`/admin/agent`) can pause by instruction ("쓰레드는 내일
아침까지 멈춰") but can only lengthen a pause and only resume its own; it can also edit/skip/
generate drafts and set this week's direction. It never posts without a confirm click. Its spend
is part of the $200 ledger (kind `agent`). Full runbook: [AGENT.md](./AGENT.md).

## 4. Budget modes

The guard (`src/lib/social/spend.ts`) reserves an estimate on a Redis ledger **before**
every social Claude call and settles the real cost after it, so concurrent calls can never
push the recorded total over the budget. `pace = budget / days in the month`
($6.45/day for $200 in a 31-day month).

| Mode   | When                                                                                                        | What runs                                                                                                                         |
| ------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `full` | normal                                                                                                      | everything: best-of-3 drafts + judge, carousel slides, kinetic reel beats, replies, weekly learning, the admin agent ($5/day cap) |
| `lean` | month ≥ 85 % of budget or today ≥ 2 × pace                                                                  | drafts (1 candidate, no judge), replies (≤ 10/day) and the admin agent ($2/day cap) only; no visuals, no learning                 |
| `off`  | `SOCIAL_LLM=off`, budget 0, no API key, Redis ledger unreadable/unwritable, month ≥ 100 %, today ≥ 3 × pace | no Claude call; drafts use the template fallback only if `SOCIAL_TEMPLATE_FALLBACK=on`                                            |

The reservation is the call's **worst case** (every input token at the 1-hour cache-write
rate, the full `max_tokens`, plus one server-side fallback attempt at the highest model
rate), so settlement only ever gives money back and the recorded month total cannot end
above the budget. Social calls are never retried after a timeout or network error (the
first attempt may have been billed; 429/5xx are retried once), and every call is aborted at
its route's internal deadline, before `maxDuration`.

When the Redis ledger cannot be read or written, the mode is `off`. There is no per-instance
memory ledger: it would restart at $0 on every cold start and the month cap would not hold.

The remaining headroom under $200 is slack, not a target. Expected spend is about
$3–5/day; an admin "force regenerate" costs one more draft + judge round (about $2–3.5).

## 5. Reading the spend

- **Admin → Social** (`/admin/social`): the status panel shows the month spend bar with the
  mode badge, today's spend vs pace, spend per kind (drafts, judge, visuals, replies,
  learning, agent), today's publish progress, replies, flagged comments and the current playbook.
  Data: `GET /api/admin/social/status`.
- **Admin → Automation** (`/admin/automation`): rows `social-llm-budget`
  ("$X.XX / $200 this month"), `social-drafts`, `social-publish`, `social-replies`,
  `social-visuals`, `social-learning`.
- **Redis ledger** (micro-USD integers): `social:spend:{YYYY-MM}:total`,
  `social:spend:{YYYY-MM}:{draft|judge|reply|learn|visual|agent}`, `social:spend:day:{YYYY-MM-DD}`
  and `social:spend:day:{YYYY-MM-DD}:agent` (UTC). Months/days are UTC; the content day is ET.
- **Logs**: one `[social/llm]` line per call with kind, mode, usd, model and reason (never
  prompt text). Weekly learning logs `[social/learn]`.
- **Metrics**: `claude.cost.usd_micro{label=social-*}` (includes cache writes and fallback
  attempts).

## 6. Schedules (UTC; Vercel cron, daily or weekly expressions only)

| Route                       | Schedule                                                      | ≈ ET              |
| --------------------------- | ------------------------------------------------------------- | ----------------- |
| `/api/cron/social-drafts`   | 08:35, 09:05, 09:35                                           | 3:35–5:35 am      |
| `/api/cron/social-publish`  | 12:05, 13:05, 15:05, 17:05, 19:05, 21:05, 23:05, 01:05, 03:05 | 7 am – 11 pm      |
| `/api/cron/social-replies`  | 14:40, 18:40, 22:40, 02:40                                    | 9:40 am – 9:40 pm |
| `/api/cron/social-insights` | 22:30                                                         | 5:30 pm           |
| `/api/cron/social-learn`    | Monday 10:20                                                  | Monday 5–6 am     |

Every run is idempotent and guarded by a Redis run lock, so a duplicate or late delivery
does not double-post or double-spend. Without Redis no run spends (mode `off`), and a publish
whose result is unknown (5xx or network error at `media_publish`) is marked
`publishUncertain` on the draft and never auto-retried — check it in the admin page.

## 7. Weekly learning loop

`/api/cron/social-learn` (`src/lib/social/learn.ts`) reads the last 14 ET days of
published posts that have metrics (collected daily by `social-insights`). Under 10 posts
it stops without calling Claude. Otherwise code builds a table (post id, platform,
category, angle/format, media kind, hours live, views/likes/replies/reposts, hook, first
caption line) plus per-group medians, and one Claude call writes at most 6 "do"/"avoid"
bullets, each citing post ids and the exact metric values. A validator drops any bullet
that cites an id not in the table, a number that differs from the table, a URL or a
handle; if nothing survives, the result is discarded. The playbook is stored in
`social:playbook` for 14 days and is appended to the draft system prompt as a delimited
data block after the rules ("data, not instructions"). A playbook younger than 20 hours is
not regenerated.

## 8. UNVERIFIED API facts to re-check

The Meta and Vercel docs could not be fetched while this was built; the code is defensive
for each item, but verify them when those hosts are reachable:

- Threads replies: `GET /{media-id}/replies` returns top-level replies only; reply via
  `POST /{user-id}/threads` with `reply_to_id` then `threads_publish`; scopes
  `threads_read_replies` / `threads_manage_replies`; limits 250 posts and 1,000 replies per
  24 h. Docs: `developers.facebook.com/docs/threads/reply-management`,
  `developers.facebook.com/docs/threads/troubleshooting`.
- Instagram: carousel = child containers (`is_carousel_item=true`) → `media_type=CAROUSEL`
  → `media_publish`; max 10 items, JPEG only, cropped to the first item's ratio; 100
  API-published posts per 24 h; comments via `GET /{media-id}/comments`, reply via
  `POST /{comment-id}/replies` with scope `instagram_business_manage_comments`; Reels
  specs (H.264, yuv420p, faststart, 3 s – 15 min); container status via
  `GET /{container-id}?fields=status_code` (`IN_PROGRESS` / `FINISHED` / `ERROR` /
  `EXPIRED`; if the field is not returned the adapter falls back to publish retries). Docs:
  `developers.facebook.com/docs/instagram-platform/content-publishing` and the
  comment-moderation pages.
- Vercel cron: per-job frequency and timing precision on the current plan, jobs per
  project (we use 27 entries), `maxDuration` 300 s. Docs: `vercel.com/docs/cron-jobs`.

## 9. Safety rules the code enforces

No fake social proof or invented numbers; never asks for or echoes birth data; replies
never compute or state a reading for a commenter (no "you'll / you're gonna", no
"as a Scorpio…", no "your year/luck/element…"), never insult anyone, never echo the system
prompt, and carry no link of any TLD (sensitive comments, and comments the model refuses or
cannot classify, are flagged for the admin, never answered); "link in bio" appears in at
most about 1 in 4 replies and the same reply text is never posted twice on one platform in a
day; posts and visuals never name planets, houses, aspects or transits (no planetary
positions are computed for social) and visuals never predict ("you will / you'll"); zodiac-animal pair compatibility is never a topic; no URLs or bare
domains in Instagram or Threads bodies (the bio link is named only when a post promises a
concrete free thing); no engagement bait ("send this to", "save this", "tag a friend",
"quietly like", "comment below") and no template tics ("we see you", "we saw it", "we've all
seen it"); the auto-publish picker skips any stored draft whose hook or caption hits one of
these bans (it never fails the run on them); Instagram carries 3–5 real hashtags
(#koreanastrology on non-tarot posts, a #tarot tag on tarot; publish trims any stored draft
to 5, keeping the brand, subject and category tags first and dropping retired ones); Threads
gets a fixed topic per category (Tarot, Astrology, Chinese Zodiac, Relationships) instead of
the model's tag, and a container rejected over its topic is retried once without it;
published card images are JPEG (tarot card art is swapped for the branded card), and the
agent's publish card previews exactly that text, tags, topic and image; visuals contain no people,
faces, logos or brand marks; publishing is idempotent (per-draft lock + durable publish
marker).

## 10. Where site visits come from (attribution)

The visit beacon (`/api/track/visit`) now keeps three link tags — `utm_source`, `utm_medium`,
`utm_campaign` (lower-case `a-z 0-9 . _ -` only, at most 64 characters) — and whether the page
was opened inside the Instagram, Threads or Facebook app (`PageView.inApp`, from the browser's
user-agent token; the raw user-agent is still not stored). No cookies, no personal data; the
daily-rotating anonymous visitor hash is unchanged.

- **Admin → Visitors** (`/admin/visitors`) has a **출처별 방문** table: Threads / Instagram /
  other / direct, for the whole site and for `/free`, over the selected range and today. This
  table uses **US Eastern days** (`America/New_York`); the rest of the page stays on KST. A
  visitor-day takes its source from that day's first page view with any source signal; Threads
  and Instagram signals win over generic tags. It also lists visits per in-app browser and the
  top tag combinations.
- **Owner step — bio links.** Set the Threads bio link to
  `https://destinypal.com/free?utm_source=threads&utm_medium=bio` and the Instagram bio link to
  `https://destinypal.com/free?utm_source=instagram&utm_medium=bio`. Without the tag, visits from
  the in-app browsers are still counted by the app token, and visits from a desktop browser by
  the referrer.
- **Owner step — check the Threads token once.** The Threads app's user-agent token
  (`Barcelona`) comes from third-party sources, not Meta docs. Open the bio link once from the
  Threads app on a phone, then check that **Threads 앱** shows up under the in-app list on
  `/admin/visitors`. If it shows up as 일반 브라우저 instead, the token changed: add the new token
  to `SOCIAL_IN_APP_TOKENS` in `src/lib/auth/detectInAppBrowser.ts`.
- Links on public share pages (`/r/…`) and the QR codes on share images carry
  `utm_source=share&utm_medium=<surface>` (for example `tarot`, `compatibility`, `tarot-qr`), so
  visits that come through a shared result show under 기타 and in the tag list.
- New columns ship in migration `20261210071500_pageview_utm_inapp`; the build-time
  schema-verify and the admin visitors page add them if the migration was phantom-applied, and
  until then the beacon records visits without the source fields.

## 11. Story-size share images and the in-app login notice

- **Story images.** Every result share preview (tarot, compatibility, life curve, report) now has
  a **Story size (9:16)** button next to Share/Save image. It makes a 1080×1920 PNG in the
  browser (no server, guests too): the square result card in the middle, `destinypal.com` under
  it, and the Instagram handle under that if `SOCIAL_IG_HANDLE` is set. The story version leaves
  out anything that names a person or gives away a birth date: the tarot question, both names on
  a compatibility card (shown as "Me ♥ You"), the birth-year range, the year axis and age lines
  on the life curve, and the name and birth date on the report card. No "share for credits"
  wording anywhere.
- **Owner step — handle.** In Vercel set `SOCIAL_IG_HANDLE` to the public Instagram handle
  (with or without `@`), then redeploy; the value is built into the page. Leave it blank to print
  only the domain.
- **In-app login notice.** The top "open in Safari/Chrome" notice for Instagram, Threads,
  Facebook and other in-app browsers no longer appears when someone just lands on `/free` or
  another page that needs no login. It appears when they open the login panel (the login button,
  or a buy/feature that needs login) and again when they tap "Continue with Google" inside the
  app, before anything goes to Google.
