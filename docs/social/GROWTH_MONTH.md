# Social growth month — runbook

Owner decisions this runbook implements: social runs on **Claude API credit only, at most
$200/month** (spent on quality, never burned, never exceeded); **no new paid image/video
model** (visuals are rendered by our own code: the satori card route and ffmpeg; Claude
only writes words and structure, never people, faces, real persons or brands); **Threads 6
posts/day, Instagram 3 posts/day** by default (owner decision 2026-12: spend more of the unused
credit on Threads and Instagram — §15; Instagram never more than 3);
**comment auto-replies on**; social is **English-only, US-first**. The content day is the
America/New_York calendar day (`src/lib/social/dayKey.ts`).

Build contract and design notes live with the code:
`src/lib/social/{spend,llm,generateDrafts,draftJudge,schedule,visuals,learn,insights,status}.ts`,
`src/lib/social/replies/`, `src/lib/social/publish/`.

## 1. What to set in Vercel

Unset variables fall back to the defaults below. Values already set in Vercel override
them, so check the project's env first (the publish limits in particular may be pinned).

| Variable                        | Default when unset               | Recommended for production | What it does / kill switch                                                                          |
| ------------------------------- | -------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------- |
| `SOCIAL_AUTO_PUBLISH`           | empty (manual only)              | `en`                       | Empty stops all automatic posting. `en` posts the English drafts.                                   |
| `SOCIAL_THREADS_DAILY_LIMIT`    | 6                                | unset                      | Threads posts per ET day, 1–6. `4` = the old pace.                                                  |
| `SOCIAL_IG_DAILY_LIMIT`         | 3                                | unset                      | Instagram posts per ET day, 1–3 (owner rule; a larger value is clamped to 3 with a warning).        |
| `SOCIAL_REPEAT_GUARD`           | on                               | unset                      | No-repeat guard on Threads and Instagram, each vs its own posts (§15). `off` ⇒ none.                |
| `SOCIAL_LLM`                    | on                               | unset                      | **Master kill switch**: `off` ⇒ no social Claude call at all.                                       |
| `SOCIAL_LLM_MONTHLY_BUDGET_USD` | 200                              | 200                        | Monthly cap, clamped to 0–200. `0` = off. Lean at 85 %, off at 100 %.                               |
| `SOCIAL_DRAFT_CANDIDATES`       | 3 (4 on boost days)              | unset                      | A **ceiling** 1–4. `3` ⇒ never the 4th "deep" candidate, `1` = no judge call.                       |
| `SOCIAL_BOOST`                  | auto                             | unset                      | Spend governor (§15). `off` ⇒ never boost (pre-2026-12 behavior), `on` ⇒ boost above the line.      |
| `SOCIAL_BOOST_TARGET_USD`       | 155                              | unset                      | Governor's monthly target, clamped to ≤ 160 and ≤ 80 % of the budget.                               |
| `SOCIAL_KIND_CAP_DRAFT_USD` …   | 115 / 45 / 15 / 12 / 15 / 30 / 5 | unset                      | Monthly cap per kind (draft / judge / safety / visual / look / reply / learn). Can only be lowered. |
| `SOCIAL_DEEP_CANDIDATE`         | on                               | unset                      | 4th "deep" plain-words candidate on boost days. `off` ⇒ never.                                      |
| `SOCIAL_JUDGE_V2`               | on                               | unset                      | Judge rubric v2 (§15). `off` ⇒ the v1 judge prompt.                                                 |
| `SOCIAL_SERIES`                 | on                               | unset                      | Daily series slot (2027 Fire Goat countdown, then 12-animal week ahead). `off` ⇒ none.              |
| `SOCIAL_TOPIC_PLAN`             | on                               | unset                      | Topic plan from learning, used on half of the days. `off` ⇒ ignored.                                |
| `SOCIAL_DRAFT_ANGLES`           | 2                                | unset                      | `1` = back to 6 drafts/day (angle A only).                                                          |
| `SOCIAL_TEMPLATE_FALLBACK`      | off                              | unset                      | When the budget mode is off: `on` ⇒ deterministic template copy, otherwise skip the slot.           |
| `SOCIAL_AUTO_REPLY`             | off                              | `on`                       | Required for any comment reply. Unset = replies stop.                                               |
| `SOCIAL_REPLY_DAILY_LIMIT`      | 40                               | 40                         | Replies per ET day, 0–100. Lean mode caps it at 10.                                                 |
| `SOCIAL_CRISIS_ALERT`           | on                               | unset                      | Crisis-comment push to the admins' devices (§10). `off` ⇒ no push, no crisis-only scan.             |
| `SOCIAL_AUTO_HIDE`              | shadow (record only)             | `on` after ~2 weeks (§11)  | Scam/impersonation comments (§11). `shadow` lists them, `on` hides, `off` ⇒ no check.               |
| `SOCIAL_AUTO_HIDE_DAILY_LIMIT`  | 50                               | unset                      | Hides (or shadow records) per ET day (both platforms), 0–100. `0` ⇒ none.                           |
| `SOCIAL_SELF_LINK_REPLY`        | on                               | unset (§12)                | Own link replies on Threads: at most 3 on a comics day, else 1. `off` ⇒ none.                       |
| `SOCIAL_PRODUCT_POST`           | on                               | unset                      | The example card of the day (§19). `off` ⇒ none.                                                    |
| `SOCIAL_REACH_TEXT`             | on                               | unset                      | The one written post of the day on Threads (§19). `off` ⇒ none.                                     |
| `SOCIAL_TOON_LOOK`              | on, releases nothing yet         | unset                      | The AI's look at new comics (§19). `off` ⇒ it never releases one.                                   |
| `IG_GRAPH_VERSION`              | the version in `igVersion.ts`    | unset                      | Instagram API version, for example `v22.0`. Sets it back without a change of the code.              |
| `SOCIAL_LEARNING`               | on                               | unset                      | `off` ⇒ no learning call (Monday, and Thursday while boosting) and no playbook in prompts.          |
| `SOCIAL_IG_CAROUSELS`           | on (1/day)                       | unset                      | `off`/`0` ⇒ no carousel slides; `n` ⇒ 0–3 per day. `2` = the pre-ink mix (no single card).          |
| `SOCIAL_KINETIC_REELS`          | on (1/day, needs Blob token)     | unset                      | `off`/`0` ⇒ no kinetic reels; `n` ⇒ 0–2 per day.                                                    |
| `SOCIAL_CARD_DESIGN`            | ink                              | unset                      | Card image design (§16). `legacy` ⇒ every card URL renders the old gradient card (rollback).        |
| `SOCIAL_IG_STORIES`             | on                               | unset                      | Instagram Stories (§17). `off`/`false`/`0` ⇒ no story is posted (kill switch).                      |
| `SOCIAL_IG_STORIES_PER_DAY`     | 2 (+1 evening, see §17)          | unset                      | Stories per ET day, 0–3 (§17). `2` = 3 a day Dec 26 – Feb 3 (countdown), else 2–3 (tarot).          |
| `BLOB_READ_WRITE_TOKEN`         | —                                | set                        | Needed to store rendered reels. Without it no reel is rendered.                                     |
| `ANTHROPIC_API_KEY`             | —                                | set                        | Without it every social Claude call is skipped (mode off).                                          |
| `SOCIAL_AGENT`                  | on                               | unset                      | Admin chat agent at `/admin/agent`. `off` ⇒ chat disabled; pause/direction buttons work.            |
| `SOCIAL_AGENT_DAILY_USD`        | 5                                | unset                      | Agent cap per UTC day in full mode, 0–20 (lean: `SOCIAL_AGENT_LEAN_DAILY_USD`, 2, 0–5).             |
| `SOCIAL_AGENT_MONTHLY_USD`      | 50                               | unset                      | Agent cap per month, 0–200, inside the $200 social budget. See [AGENT.md](./AGENT.md).              |
| `SOCIAL_AGENT_HELPERS`          | on                               | unset                      | Agent drafting helpers (comment options, creator DM). `off` ⇒ both refuse.                          |
| `SOCIAL_AGENT_HELPERS_PER_DAY`  | 20                               | unset                      | Drafting-helper calls per ET day, 0–50 (Redis counter; unreadable ⇒ refused).                       |
| `THREADS_USER_ID`               | —                                | set                        | Needed for the daily Threads account snapshot (followers, link clicks).                             |
| `SOCIAL_IG_HANDLE`              | empty                            | the public IG handle       | Printed under the domain on 9:16 story share images (§14). Built into the page: redeploy.           |
| `CRON_SECRET`                   | —                                | set                        | Every cron route rejects requests without it.                                                       |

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
7. Comment auto-replies stay **off** until `SOCIAL_AUTO_REPLY=on`. The replies cron still
   reads our posts' comments 8×/day for the crisis-only scan (§10: flag + admin push, no reply,
   no hide, no Claude call); `SOCIAL_CRISIS_ALERT=off` stops that too.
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
platform; nothing else breaks. Hiding scam comments (§11) uses the same two scopes
(`threads_manage_replies`, `instagram_business_manage_comments`) — no extra grant.

## 3. How to stop things

| To stop…                     | Do this                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| All Claude spend for social  | `SOCIAL_LLM=off` (or `SOCIAL_LLM_MONTHLY_BUDGET_USD=0`)                                   |
| All automatic posting        | `SOCIAL_AUTO_PUBLISH=` (empty)                                                            |
| Comment replies              | unset `SOCIAL_AUTO_REPLY` (or `SOCIAL_REPLY_DAILY_LIMIT=0`)                               |
| Crisis-comment admin push    | `SOCIAL_CRISIS_ALERT=off` (the flag list still shows them)                                |
| Scam-comment auto-hide       | unset `SOCIAL_AUTO_HIDE` (back to shadow) or set it `off`                                 |
| Own link replies on Threads  | `SOCIAL_SELF_LINK_REPLY=off` (or pause Threads)                                           |
| The example card (§19)       | `SOCIAL_PRODUCT_POST=off`                                                                 |
| The written post (§19)       | `SOCIAL_REACH_TEXT=off`                                                                   |
| Posts without a tap (§19)    | the button **멈추기** on `/admin/sales`: new comics, cards and texts wait for a tap       |
| An AI yes for a comic (§19)  | `SOCIAL_TOON_LOOK=off`                                                                    |
| Weekly learning + playbook   | `SOCIAL_LEARNING=off`                                                                     |
| Carousels / kinetic reels    | `SOCIAL_IG_CAROUSELS=off` / `SOCIAL_KINETIC_REELS=off`                                    |
| The ink card design (§16)    | `SOCIAL_CARD_DESIGN=legacy` (stored card URLs roll back too)                              |
| The automatic comics (§19)   | `SOCIAL_TOONS=off` (the old posts are back with the next drafts run)                      |
| Instagram Stories (§17)      | `SOCIAL_IG_STORIES=off` (or `SOCIAL_IG_STORIES_PER_DAY=0`); pausing Instagram stops them  |
| Best-of-N / the second angle | `SOCIAL_DRAFT_CANDIDATES=1` / `SOCIAL_DRAFT_ANGLES=1`                                     |
| The admin chat agent         | `SOCIAL_AGENT=off`                                                                        |
| All spend-up boosts (§15)    | `SOCIAL_BOOST=off` (deep candidate, high-effort judge, medium replies, Thursday learning) |
| One spend kind               | `SOCIAL_KIND_CAP_<KIND>_USD=<lower value>`                                                |
| Series slot / deep candidate | `SOCIAL_SERIES=off` / `SOCIAL_DEEP_CANDIDATE=off`                                         |
| Judge v2 / repeat guard      | `SOCIAL_JUDGE_V2=off` / `SOCIAL_REPEAT_GUARD=off`                                         |
| Topic plan from learning     | `SOCIAL_TOPIC_PLAN=off`                                                                   |
| Back to the old post pace    | `SOCIAL_THREADS_DAILY_LIMIT=4`, `SOCIAL_IG_DAILY_LIMIT=2`, `SOCIAL_IG_CAROUSELS=1`        |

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

| Mode   | When                                                                                                        | What runs                                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `full` | normal                                                                                                      | everything: best-of-3 drafts + judge, carousel slides, kinetic reel beats, replies, weekly learning, the admin agent ($5/day cap)   |
| `lean` | month ≥ 85 % of budget or today ≥ 2 × pace                                                                  | drafts (1 candidate, no judge, one safety check), replies (≤ 10/day) and the admin agent ($2/day cap) only; no visuals, no learning |
| `off`  | `SOCIAL_LLM=off`, budget 0, no API key, Redis ledger unreadable/unwritable, month ≥ 100 %, today ≥ 3 × pace | no Claude call; drafts use the template fallback only if `SOCIAL_TEMPLATE_FALLBACK=on`                                              |

The reservation is the call's **worst case** (every input token at the 1-hour cache-write
rate, the full `max_tokens`, plus one server-side fallback attempt at the highest model
rate), so settlement only ever gives money back and the recorded month total cannot end
above the budget. Social calls are never retried after a timeout or network error (the
first attempt may have been billed; 429/5xx are retried once), and every call is aborted at
its route's internal deadline, before `maxDuration`.

When the Redis ledger cannot be read or written, the mode is `off`. There is no per-instance
memory ledger: it would restart at $0 on every cold start and the month cap would not hold.

Since 2026-12 the owner wants more of the unused credit spent on Threads and Instagram, so a
**spend governor** (§15) uses part of the headroom while keeping the month near $155 and under
the lean line ($170): about $140–160/month in full mode (about $4.6/day on a boost day). Every
kind also has its own monthly cap (draft $115, judge $45, safety $15, visual $12, look $15, reply $30,
learn $5, agent $50); a reservation past a cap is refused with `kind_cap` and rolled back. An
admin "force regenerate" costs one more draft + judge round (about $3.6 while boosting, ~$2.2
otherwise).

## 5. Reading the spend

- **Admin → Social** (`/admin/social`): the status panel shows the month spend bar with the
  mode badge, today's spend vs pace, spend per kind with each kind's monthly cap (drafts, judge,
  safety check, visuals, replies, learning, agent), the governor line (⚡ 조절기
  부스트/보통/절약, target, today's line and the reason), today's series, today's publish
  progress, replies, flagged comments and the current playbook. The status line also counts
  drafts with one platform held back (`한 플랫폼 보류 N`), and each such draft shows an
  `IG/Th 보류 · <reason>` chip.
  Data: `GET /api/admin/social/status`.
- **Admin → Automation** (`/admin/automation`): rows `social-llm-budget`
  ("$X.XX / $200 this month"), `social-drafts`, `social-publish`, `social-replies`,
  `social-visuals`, `social-learning`.
- **Redis ledger** (micro-USD integers): `social:spend:{YYYY-MM}:total`,
  `social:spend:{YYYY-MM}:{draft|judge|safety|reply|learn|visual|look|agent}`,
  `social:spend:day:{YYYY-MM-DD}` and `social:spend:day:{YYYY-MM-DD}:agent` (UTC). Months/days are UTC; the content day is ET.
- **Logs**: one `[social/llm]` line per call with kind, mode, usd, model and reason (never
  prompt text). Weekly learning logs `[social/learn]`.
- **Metrics**: `claude.cost.usd_micro{label=social-*}` (includes cache writes and fallback
  attempts).

## 6. Schedules (UTC; Vercel cron, daily or weekly expressions only)

| Route                       | Schedule                                                      | ≈ ET               |
| --------------------------- | ------------------------------------------------------------- | ------------------ |
| `/api/cron/social-drafts`   | 08:35, 09:05, 09:35, 10:05, 10:35                             | 3:35–5:35 am       |
| `/api/cron/social-publish`  | 12:05, 13:05, 15:05, 17:05, 19:05, 21:05, 23:05, 01:05, 03:05 | 7 am – 11 pm       |
| `/api/cron/social-replies`  | 13:40, 15:40, 17:40, 19:40, 21:40, 23:40, 01:40, 03:40        | 8:40 am – 10:40 pm |
| `/api/cron/social-insights` | 22:30                                                         | 5:30 pm            |
| `/api/cron/social-learn`    | Monday 10:20; Thursday 10:20 (Claude only while boosting)     | 5–6 am             |

ET times are for winter (EST); add one hour in summer (EDT). Replies run 35 minutes after
each publish slot, about every 2 hours, so a new post's first comments are answered within
roughly two hours. The daily reply cap (40, per run 20) is unchanged; a run that finds no new
comment makes **no Claude call** (Claude is called at most once per not-yet-handled comment).
On the Vercel **Hobby** plan a daily cron fires at any minute inside its hour (for example
`40 13 * * *` runs some time between 13:00 and 13:59 UTC), so two runs can land 1–3 hours
apart and a replies run can occasionally start before that hour's publish run; the run lock
keeps runs from overlapping and nothing depends on the exact minute.

The publish cron also posts the Instagram Stories (§17) at the end of the same runs: morning
13–17 UTC, "new on the feed" 19–23 UTC, evening tarot 01–03 UTC, and from Dec 26 to Feb 3 the
Ipchun countdown 23–01 UTC instead of tarot. There is no separate cron entry.

On comics days (§19) the drafts cron first fills the gaps of today, stores the written post, and then prepares tomorrow
while there is time, so a comic that was refused can be made again on the day before it is due. The insights cron also
reads how many people our posts reached (§19).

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
bullets, each citing post ids and the exact metric values. Posts are ranked by shares per
1,000 reach (Threads reposts per 1,000 views), then likes per 1,000: the table carries reach,
saves and both rates, and a `<ranked>` block lists each platform's top and bottom posts. A post
under 100 reach (or views) has no rate and is not ranked. A validator drops any bullet
that cites an id not in the table, a number that differs from the table, a URL or a
handle; if nothing survives, the result is discarded. The playbook is stored in
`social:playbook` for 14 days and is appended to the draft system prompt as a delimited
data block after the rules ("data, not instructions"). A playbook younger than 20 hours is
not regenerated.

**v2 (2026-12).** The table adds profile link taps, the series, the theme id (`topic`), which
writing direction won the judge pick (`winner_dir`, 4 = the deep plain-words candidate) and the
judge's per-criterion scores. Two more data blocks: `<clicks>` (site visits from Threads and
Instagram links in the last 14 days by `utm_medium`/`utm_campaign`, counts only, from
`PageView`; `src/lib/social/clicks.ts`) and `<criteria>` (code-computed Spearman correlation of
each judge criterion with shares per 1,000, once at least 15 posts have both). The answer also
carries a **topic plan** for next week: an angle-B format per category, up to 3 compatibility
themes, 2 calendar angles and 2 astrology themes, all as ids from a fixed list, each backed by
at least 2 table posts with exact values (anything else is dropped; the playbook is kept even
when the plan is not). It is stored in `social:topicplan` for 8 days and applied from the next
ET day on even-JDN days only (the other half keep the normal rotation, as exploration). No plan
⇒ drafts are exactly as before. The Thursday run happens only while the governor boosts.

**Retired calendar angles (S1, 2026-12).** The money and contract angles `k1` ("a day to sign?")
and `k4` ("spend or save today?") are retired (§18). They keep their place in `CALENDAR_ANGLES`, so
every other id (`k0`, `k2`, `k3`, `k5` … `k11`) means the same angle as before and past posts still
show as `k1`/`k4` in the learning table. The plan options list only the 10 active angles, a plan
that picks `k1`/`k4` is dropped, and a stored `social:topicplan` that still holds 1 or 4 loses
them when it is read. Nothing stored is rewritten.

### Metrics the insights cron collects

- **Instagram, per post**: views, reach, likes, comments, shares and saves, asked in one request
  per media kind (image, carousel, reel) because one unsupported metric makes Meta reject the
  whole request. Image and carousel posts also get **profile link taps** (`profile_activity`
  with `breakdown=action_type`, the `BIO_LINK_CLICKED` value) in a separate request. Fallbacks:
  full set → the old four (views, likes, comments, shares) → `like_count`/`comments_count`. A
  kind whose full set is refused (a 4xx metric, parameter or permission error) uses the old four
  for the rest of that run; a refused link-tap request is not repeated that run. A 429, 5xx,
  network error or Graph rate-limit code only affects that one post: the next post asks again, and
  a failed link-tap request keeps the post's other metrics. Reach, saves and link taps already
  stored are kept when a later fetch falls back.
- **Threads, per account** (`social:threads:account:{ET day}`, 60 days): follower count and link
  clicks of the last 24 hours, per link (top 10). Needs `THREADS_USER_ID`; reads only, uses the
  existing `threads_manage_insights` scope. A metric that cannot be read is stored as unknown,
  never as 0.
- `/admin/social` shows IG reach/saves/link-tap totals, a table of the last 7 days' posts
  (reach, saves, link taps, shares and likes per 1,000) and the Threads account table.

### This week card

`/admin/social` and the weekly learning cron response carry a Korean "이번 주 브리핑" card built
in code from stored numbers (`src/lib/social/weeklyBrief.ts`, no Claude call): best and weakest
post per platform by shares per 1,000 reach (Threads: per 1,000 views; a weakest post must have
been up 24 hours), link clicks this week vs last week (Threads account clicks + IG profile link
taps, ±10 % = flat), the Threads follower change over 7 days, and the boost pick
(`src/lib/social/boost.ts`: among this week's Instagram posts with reach ≥ 500 and ≥ 3 shares, the
one with the highest 95 % Wilson lower bound of shares per 1,000 reach, and a suggested $5–10/day,
3–5 day test for US 20–34 astrology/tarot interests with a `/free?utm_source=ig_paid` link and
stop rules). The boost pick is a recommendation only: no Ads API, no spend. The owner runs it by
hand in Meta Ads Manager.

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
- Instagram Stories: container `media_type=STORIES` + `image_url` (JPEG only, ≤ 8 MB, 9:16) →
  `media_publish`. The docs say Stories need a **Business** account (a Creator account through
  Instagram Login has been reported to fail). No stickers through the API (link, poll,
  location), so the frames print "link in bio". Stories count toward the 100 API-published
  posts per 24 h, not toward our feed cap. Docs:
  `developers.facebook.com/docs/instagram-platform/content-publishing`.
- Instagram insights (API v21.0, `graph.instagram.com`): metric names `views`, `reach`,
  `likes`, `comments`, `shares`, `saved` for image, carousel and reel media, and
  `profile_activity` with `breakdown=action_type` (value `BIO_LINK_CLICKED`) for feed posts
  only. The fallback chain absorbs a wrong name. Docs:
  `developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights`.
- Threads account insights: `GET /{threads-user-id}/threads_insights?metric=clicks&since=&until=`
  returning `link_total_values[{link_url, value}]`, and `metric=followers_count` (no
  since/until). Docs: `developers.facebook.com/docs/threads/insights`.
- Vercel cron: per-job frequency and timing precision on the current plan, jobs per
  project (we use 38 entries), `maxDuration` 300 s. Docs: `vercel.com/docs/cron-jobs`.

## 9. Safety rules the code enforces

No fake social proof or invented numbers; never asks for or echoes birth data; replies
never compute or state a reading for a commenter (no "you'll / you're gonna", no
"as a Scorpio…", no "your year/luck/element…"), never insult anyone, never echo the system
prompt, and carry no link of any TLD (sensitive comments, and comments the model refuses or
cannot classify, are flagged for the admin, never answered); "link in bio" appears in at
most about 1 in 4 replies and the same reply text is never posted twice on one platform in a
day; posts and visuals never name planets, houses, aspects or transits (no planetary
positions are computed for social) and visuals never predict ("you will / you'll"); zodiac-animal pair compatibility is never a topic; no URLs or bare
domains in Instagram or Threads bodies (the bio link is named only when a post promises what
that link opens on its day, §13); no engagement bait ("send this to", "save this", "tag a friend",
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
marker). The one place a URL is allowed is the Threads self-link reply (§12): a fixed,
neutral sentence plus one link to our own free page, posted by our account under our own
first post of the day — never on anyone else's post.

## 10. Crisis comments (admin push + human reply)

When the replies run flags a comment as `crisis` (self-harm, suicide, abuse or danger signal —
the regex in `classify.ts`, or the model's `crisis` category), the bot **never replies**, and
`src/lib/social/replies/crisisAlert.ts` sends **one** web push to the admins' devices:
"Crisis comment on threads — open admin" (or instagram). The push carries no comment text,
no excerpt and no name.

- The crisis regex is checked first, before the one-reply-per-commenter rule and before any
  hide rule. It covers passive phrases ("nothing to live for", "can't go on like this", "I want
  to disappear") and abuse/danger ("he hits me", "scared for my life"). A broader distress word
  list ("hopeless", "alone", "scared", "abuse", …) never flags on its own, but a comment with
  such a word is **never auto-hidden**, and if it also carries a spam/scam/link marker it is not
  dropped as spam: the model classifies it (crisis ⇒ flag + push) and, when no Claude call is
  possible, it is flagged `review` for the admin.
- One push per comment (Redis lock `social:reply:crisis-alert:{platform}:{commentId}`, 30
  days); if the lock cannot be confirmed (Redis down) no push is sent — the comment still
  sits in the flag list. At most 20 pushes sent per ET day; above that the comment is flagged
  only. A push that could not be sent (no admin subscription yet, VAPID missing, push service
  error) releases the lock, and every later replies run retries crisis flags from the last 72
  hours until one goes out.
- No quiet hours: it goes out at 3 am too.
- Who gets it: push subscriptions of admin users (role `admin`/`superadmin` or an
  `ADMIN_EMAILS` address). **Owner step (once per device):** on the phone you want alerts
  on, sign in as an admin, open `/admin/push`, press **이 브라우저에서 알림 켜기** and allow
  notifications, then send yourself the test push on the same page. (That subscription is a
  normal site subscription, so the device also gets the daily-fortune push.) With no admin
  subscription the run logs a warning and nothing else.
- It does **not** depend on auto-replies being on. When a replies run is skipped (auto-replies
  off, replies/all paused, budget off, reply limit 0), the same cron runs a **crisis-only
  scan**: it reads the comments of our posts from the last 72 hours and flags + pushes only
  regex crisis comments — no reply, no hide, no Claude call, no claim on any other comment.
  The admin push is not a public action, so the pause does not stop it; a crisis comment made
  during a pause is caught during the pause. `SOCIAL_CRISIS_ALERT=off` stops this scan too.
  Before the replies scopes are granted (§2) the scan logs one warning per platform per day.
- In `/admin/social` → 💬 댓글 자동 답글, a crisis flag shows a copy-ready English reply that
  points to the US **988 Suicide & Crisis Lifeline ("call or text 988")** and 911, a
  [답장 문구 복사] button and a link to the post the comment is on. A person reads the
  comment and posts (or edits) the reply by hand. The text lives in
  `src/lib/social/crisisReplyTemplate.ts`.

## 11. Scam / impersonation comments (auto-hide)

Inside the replies run, before any Claude call, `src/lib/social/replies/autoHide.ts` checks
each new comment against narrow, deterministic rules (no model decides). A comment matches
only when a **contact route**, a **solicitation** and a **scam marker** appear together. Scam
markers are words that come from scam testimonials, not ordinary money talk: spells, psychic,
healer, "got my ex back", "he is legit", "accurate reading", account manager, forex, "made $…".
Plain money words (invest, trading, crypto, earn, income) count only next to a phone number,
e-mail, wallet or a messenger invitation.

| Rule              | Example it matches                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `handle_solicit`  | "DM @reader_xx for an accurate reading", "Contact @spellmaster for love spells"                           |
| `contact_solicit` | a phone number (10–15 digits), e-mail or crypto wallet + a scam marker, money, messenger or "reading" ask |
| `messenger`       | WhatsApp/Telegram (or t.me / wa.me) + "message him / add me on" + a scam marker or money                  |
| `spell_caster`    | "spell caster" + a handle, number, messenger, "contact" or "ex back"                                      |
| `self_solicit`    | "DM me for an accurate reading", "inbox me for love spells" (what follows "for" is the offer)             |

**Shadow mode is the default.** With `SOCIAL_AUTO_HIDE` unset, a matching comment is not hidden:
it is listed on `/admin/social` → 🙈 as **숨겼을 댓글(그림자 모드)**, gets no reply, and the bot
never touches it again (lock value `shadow`). Owner step: after about two weeks, read that list.
If every row is a real scam, set `SOCIAL_AUTO_HIDE=on` and redeploy; from then on new matches are
hidden for real. If fans show up in the list, leave it in shadow mode and send the examples for a
rule fix.

Never hidden (checked before the rules): crisis comments and any comment with a distress or
abuse word (they are flagged, pushed or sent to the model, §10), comments that point someone to a
hotline (988, lifeline, helpline…), fans quoting a scam line to reject or mock it ("DM me for a
reading?? no thanks", "these bots…"; "not a scam" does not count), our own comments, fans who tag
a friend ("@sarah this is you", "dm @marco lol this is your trading account", "reach out to
@lily for a reading, she is my sister"), birth details with a time ("born 11 23 1988 0430" is a
date and a time, not a phone number), fans who share their own e-mail without a scam marker,
fans who mention our own handle or domain, plain fan comments ("🔥🔥🔥", "loveeee", "check my
chart lol", "omg this is me", "I'm a virgo too"). There is no slur list in the repo, so none is
applied. Nothing is ever deleted — Meta's hide keeps the comment visible to its author and
hides it from everyone else.

- Threads: `POST /{reply-id}/manage_reply hide=true` (top-level replies only). Instagram:
  `POST /{ig-comment-id} hide=true`. Same scopes as replies (§2).
- One attempt per comment (Redis lock `social:reply:hide:{platform}:{commentId}`, 30 days);
  if the lock cannot be confirmed nothing is hidden. At most `SOCIAL_AUTO_HIDE_DAILY_LIMIT`
  (50) per ET day (shadow records count too); above that the rest wait for the next day (no
  Claude call on them).
- A permission/token/rate-limit error stops that platform for the run (same as replies);
  a permanent error marks the comment `failed` and it is not retried or answered.
- Gates: it runs only when the replies run runs — `SOCIAL_AUTO_REPLY=on`, replies not
  paused (re-checked before each hide), budget not off, reply limit above 0 — plus
  `SOCIAL_AUTO_HIDE` not `off`. So nothing is checked until auto-replies are on, and nothing is
  hidden until `SOCIAL_AUTO_HIDE=on`.
- `/admin/social` → **🙈 봇이 숨긴 댓글**: the last 200 hidden (or shadow-recorded) comments
  — four days at the default cap — with a masked excerpt, the rule and a link to the post, and a
  **[숨김 해제]** button on real hides (`POST /api/admin/social/comments`, admin + CSRF,
  audited as `social.comment.unhide`). Each hide also has its own 30-day record
  (`social:reply:hiddenrec:{platform}:{commentId}`), so a comment that dropped off the list can
  still be unhidden by id, and the route also accepts any comment whose bot hide lock is
  `hidden`. If the list write fails after a hide, the run retries it once at the end and then
  logs an error with the ids. An unhidden comment is never hidden again by the bot. Bot hides are
  logged as `[social/replies] comment auto-hidden`, shadow records as `comment would be hidden`.
- Optional manual layer (no code): Instagram app → Settings → Hidden Words, and Threads →
  Settings → Hidden words, both filter on the platform side.

## 12. Own link replies on Threads

**On comics days** (§19) up to three of our own Threads posts get one link reply each: the example card first, then the
comics from the earliest on, one per run. A written post never gets one. The link of a comic follows the page of the
month: its own page, `/2027` or `/calendar`, as the month review of the sales AI decided
([sales-ai.md](../architecture/sales-ai.md)). The link of a card leads to what the card shows. `utm_campaign` is the
label of the post, so every visit can be told apart. The same sentence does not stand twice on one day.

The rest of this chapter describes the days without comics, where it is one reply under the first post. The locks, the
checks and the switch are the same on both kinds of days.

The publish cron, after its platform batches, posts **one** reply under **our own first
Threads post of the ET day**: a neutral one-line sentence plus a link to the free page for
that post's category, with UTM tags. No Claude call — the sentences are fixed templates in
`src/lib/social/selfLinkReply.ts` (two per category, picked by date) and must pass the public
text rules (no bait, no question, no @/#, no other link; the link must be our own domain).

| Category                 | Link                  |
| ------------------------ | --------------------- |
| tarot                    | `/tarot/daily`        |
| saju · astrology         | `/free`               |
| calendar                 | `/calendar`           |
| compatibility            | `/compatibility/free` |
| zodiac                   | `/fortune`            |
| y2027 series post (§15)  | `/2027`               |
| week12 series post (§15) | `/fortune/<animal>`   |

Every link is `https://destinypal.com<path>?utm_source=threads&utm_medium=self_reply&utm_campaign=<category>`
(a series post uses `utm_campaign=y27_<animal>` or `wk_<animal>` — still one reply a day; the series
post is the day's first Threads post). Since the growth plan (2026-12-18, pack 1) calendar posts link
to `/calendar` (free, no sign-in: a birth date shows the month) instead of `/free`, and y2027 posts
link to the free 2027 preview `/2027` (`/2027?utm_source=threads&utm_medium=self_reply&utm_campaign=y27_<animal>`)
instead of the daily `/fortune/<animal>` page. If the year-report flag is off (`YEAR_REPORT_2027=off`,
`/2027` is a 404), y2027 self-replies and the y2027 YouTube CTA fall back to the old `/fortune/<animal>`
(animal days) or `/fortune` (Ipchun, Lunar New Year) with the old daily-reading wording, the same switch
that hides `/2027` on home, `/free`, the sitemap and the calendar. No birth data is ever put in a link or a tag.
Example: "Today's free tarot pull is here: https://destinypal.com/tarot/daily?utm_source=…".
The calendar sentences promise only what `/calendar` gives ("Your good and take-it-easy days this
month, free:"); the y2027 sentences only what `/2027` gives ("A free preview of your 2027, from your
birth date:"), never a price. The `/fortune` and `/fortune/<animal>` sentences never say "today's"
(regular zodiac: "Free daily Chinese zodiac fortune for every sign:"): those pages run on the KST
date, so from about 10 am ET they show the next day's reading.

- At most 1 per day, on comics days 3 (Redis `social:selflink:day:{date}`, then `:2` and `:3`), and 1 per post
  (`social:selflink:post:{postId}`). If a lock cannot be confirmed, nothing is posted. A
  failed reply is **not retried** that day (a retry could double-comment). The post must be
  under 6 hours old (so turning the switch on mid-day does not comment on a stale post).
- Gates: `SOCIAL_SELF_LINK_REPLY` not `off`; Threads configured; Threads and replies not
  paused (re-checked before posting; unreadable pause = paused). It runs only inside the
  publish cron, i.e. only when `SOCIAL_AUTO_PUBLISH` is set. Scopes: the same as comment
  replies (§2 — `threads_content_publish` + `threads_manage_replies`); without them the reply
  fails once, is logged (`[social/self-link] reply failed`) and is not retried that day.
- Record: `social:selflink:rec:{date}` = `{ date, postId, replyId, draftId, category, url, at }`
  for 60 days. The weekly learning prompt gets two extra group lines
  ("threads first post of the day, self_link_reply=yes/no: median views …") once both groups
  have 2+ days, and `/admin/social` shows a **🔗 셀프 링크 댓글 테스트** card with both medians.

**How to judge it (after 14 days with the switch on):**

1. Reach — on the admin card compare the median views of "링크 단 날" vs "링크 없는 날"
   (first Threads post of each day only, so the time slot is the same). The no-link group is
   the days before the test (the card looks back 28 days). Treat a gap under ~15 % as noise;
   daily views swing a lot.
2. Clicks — on `/admin/visitors` (§13) the 출처별 방문 table counts these visits under
   Threads, and the tag list shows `threads / self_reply / <category>` rows (per category via
   `utm_campaign`). Threads' own insights for the reply also show link clicks.
3. Decide — keep it on if link-day reach is not clearly lower (≥ 15 % drop) and the links
   bring visits. Turn it off (`SOCIAL_SELF_LINK_REPLY=off`) if reach drops clearly or the
   links bring next to no visits. Either way nothing else changes.

## 13. Where site visits come from (attribution)

The visit beacon (`/api/track/visit`) now keeps three link tags — `utm_source`, `utm_medium`,
`utm_campaign` (lower-case `a-z 0-9 . _ -` only, at most 64 characters; a value that looks like
an email address, with `@`, `%40` or `name (at) domain.tld`, is dropped, not stripped; names
cannot be detected, so keep them out of hand-made links) — and whether the page
was opened inside the Instagram, Threads or Facebook app (`PageView.inApp`, from the browser's
user-agent token; the raw user-agent is still not stored). No cookies, no personal data; the
daily-rotating anonymous visitor hash is unchanged.

- **Admin → Visitors** (`/admin/visitors`) has a **출처별 방문** table: Threads / Instagram /
  other / direct, for the whole site and for `/free`, over the selected range and today. This
  table uses **US Eastern days** (`America/New_York`); the rest of the page stays on KST. A
  visitor-day takes its source from that day's first page view with any source signal; Threads
  and Instagram signals win over generic tags. It also lists visits per in-app browser and the
  top tag combinations.
- **Owner step — set these two links once,** as soon as `/go/threads` opens on the live site, and
  copy them exactly (small letters). Threads profile: `https://destinypal.com/go/threads`.
  Instagram profile: `https://destinypal.com/go/instagram`. (Film accounts: `/go/tiktok`,
  `/go/youtube`.) They stay as they are: the site sends the visitor on to the page of the day, by the
  same US Eastern day as the posts. The one table is `src/lib/social/bioTarget.ts`: `/2027` from
  Dec 26 to Feb 6 while that page is open, otherwise `/calendar`; always `/calendar` when the sales AI
  lets all posts lead to the calendar. The tags are added on the way
  (`utm_source=<place>&utm_medium=bio&utm_campaign=bio_y27` or `bio_cal`). Without a tag, visits from
  the in-app browsers are still counted by the app token, and visits from a desktop browser by
  the referrer. Tags stay lowercase and never carry birth data.
- Saved calendar files (`.ics` from `/calendar` and the free `/2027` preview) carry a `URL:` line
  and the description line "Your full month: destinypal.com/calendar?utm_source=ics", so visits
  from a saved date show as `ics` in the tag list (the `URL:` line adds `utm_medium=cal_file` or
  `y27_file`).
- **Owner step — check the Threads token once.** The Threads app's user-agent token
  (`Barcelona`) comes from third-party sources, not Meta docs. Open the bio link once from the
  Threads app on a phone, then check that **Threads 앱** shows up under the in-app list on
  `/admin/visitors`. If it shows up as 일반 브라우저 instead, the token changed: add the new token
  to `SOCIAL_IN_APP_TOKENS` in `src/lib/auth/detectInAppBrowser.ts`.
- Links on public share pages (`/r/…`) and the QR codes on share images carry
  `utm_source=share&utm_medium=<surface>` (for example `tarot`, `compatibility`, `tarot-qr`), so
  visits that come through a shared result show under 기타 and in the tag list.
- The boost pick's link (`/free?utm_source=ig_paid&utm_medium=boost&utm_campaign=boost-<date>`, §7)
  shows in the tag list as `ig_paid / boost / boost-<date>` (`utm_content` is not stored). A paid
  visit opened inside the Instagram app counts under Instagram (the in-app signal wins); one opened
  elsewhere counts under 기타.
- New columns ship in migration `20261210071500_pageview_utm_inapp`; the build-time
  schema-verify and the admin visitors page add them if the migration was phantom-applied, and
  until then the beacon records visits without the source fields.

## 14. Story-size share images and the in-app login notice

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

## 15. Spend-up (2026-12): more Threads and Instagram reach

Owner decision (2026-12): there is a lot of unused API credit, so spend more of it on Threads
and Instagram. The extra spend goes only to things that can plausibly grow reach, saves, profile
visits and link clicks, and stays inside the same guard: every new call goes through
`callSocialClaude` (master kill switch `SOCIAL_LLM=off`), a per-kind monthly cap and the $200
ledger. No new image or video model (visuals stay code-rendered), English only, US time zones,
no money-code or price change.

### What changed

| Change                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Turn it off                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Threads 4 → 6 posts/day        | Uses drafts that were already paid for (13 a day, about half were never posted). A **no-repeat guard** (`repeatGuard.ts`, Threads **and** Instagram, each against its own posts) skips a draft whose hook + first line shares ≥ 50 % of its content words (or its first three words, except between a series post and a regular post: the series opens with "Horse-year people …" by design and a regular "Horse rising" card may too) with one of our posts on that platform in the last 7 ET days, whose whole caption shares a 6+ word sentence (not counting a sentence copied from the draft's own subject, such as a series fact or an engine line the zodiac subject reuses, nor, between two series posts, a reworded series fixed fact: the January / early-February birthday cut-off or the Ipchun / Lunar New Year time and countdown) or ≥ 50 % of its content words with one (series posts compare without the series frame words, and y2027 and week12 count as one series family in which the exact same hook is still a repeat, as is a hook that differs only in case, punctuation or filler words such as a / the / your / one when at least three other words remain), or whose subject (`cardName`) went out there in the last 3 days; a third saju/calendar/zodiac post of the day goes behind every other draft. Instagram carousels and reels are not made for a draft Instagram would skip as a repeat. Skipped ids are logged, never text. Fewer posts beat repeated posts: when every candidate repeats, the slot posts nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `SOCIAL_THREADS_DAILY_LIMIT=4`, `SOCIAL_REPEAT_GUARD=off` |
| Instagram 2 → 3 posts/day      | One reel + two carousels at 15/19/23 UTC (since the ink design, §16: one reel + one carousel + one single ink card) (no catch-up slot any more). The code clamps `SOCIAL_IG_DAILY_LIMIT` to 3 and warns when asked for more. Visuals are picked only once every slot of the day exists (or on the last drafts run), so a boost day's first run cannot lock IG onto its first 4 drafts, and one subject (`cardName`) gets at most one visual a day while another subject is left.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `SOCIAL_IG_DAILY_LIMIT=2`, `SOCIAL_IG_CAROUSELS=1`        |
| Daily series slot (13th draft) | **2027 Fire Goat countdown** Dec 26 – Feb 6: one birth-year animal a day, "the 2027 Goat year (丁未) for your animal" from the same relation table as `/fortune`, turning through three angles (the branch relation, the year's yin-Fire stem vs the animal's element, the birth years and the Ipchun cut-off) so the same animal does not repeat its facts 12 days later. Every animal post names its birth years (1960–2007) and says that a January or early-February birthday counts as the year before (the Ipchun post says "before Ipchun in your own birth year, Feb 3-5 depending on the year", not "before this moment"). Year tone words are plain ("a year that works with you" … "a year of change"), never "Excellent / Caution / Take care". The y2027 details carry no hanja and no "heavenly stem" / "branch" wording, the relation is said in plain English, and the romanized Saju term (hae, chung …) is one "optional Saju term" at most per post; the Ipchun explainer has none. The frame asks for the dates and birth years exactly, not the relation names. Two fixed days: Ipchun (Saju new year, Wed Feb 3, 8:46 pm ET / 5:46 pm PT) and **Lunar New Year Sat Feb 6** (the US/China date; Korea's Seollal is Feb 7, explained in the post). From Feb 7 (and Dec 17–25 as a warm-up): **12-animal week ahead** from `computeZodiacDaily` over the next 7 days (one animal a day on the 12-day day-pillar cycle; from Feb 7 the cycle is shifted by `week12CycleOffset()` so no animal from the last 7 y2027 days comes back within the 7-day repeat window: Feb 7 is the Horse, not a second Dragon after Feb 4), with no "today" sentences about future days (every week-ahead frame, the Monday all-animal post and its carousel included, says to name each day by weekday and date; the Monday post may say "today" next to the animals whose best day is that Monday, and a week that starts on a holiday gets one "The week starts on a holiday" detail line so the post may greet it with "today") and no careful day on a holiday (US holidays and Seollal); each best/careful day line gives the weekday, the date, the day's element and a plain reason, never the day's own animal or hanja (a Dragon post naming a "Monkey day" in "three harmony" reads as animal pairing), and the Saju relation term is optional (named once at most); Mondays cover all 12 animals as an Instagram carousel. It is the first Threads post of the day (12 UTC); the daily self-link reply of a **y2027** post points to the free 2027 preview `/2027` (`utm_campaign=y27_<animal>`, since 2026-12-18 growth pack 1) and promises only what it gives (a free preview of your own 2027 from your birth date, no price), and a **week12** post to `/fortune/<animal>` (`wk_<animal>`), promising only a free daily reading (never "today's": `/fortune` runs on the KST date, so from 10 am ET it shows the next day). The y2027 frames (animal days, Ipchun, Lunar New Year; their YouTube CTA is `/2027`) tell the writer the link opens a free 2027 preview from the reader's own birth date, not a forecast for the animal, and never to mention a price; the week12 frames (including the Monday all-animal one that links to `/fortune`) say the YouTube link opens daily readings only, never a week view or a 2027 forecast. Never animal-pair compatibility. Full mode only (lean drops the slot).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `SOCIAL_SERIES=off`                                       |
| 4th "deep" candidate           | On boost days each slot gets a 4th candidate at high effort, written in plain everyday words for someone who has never heard of Saju or tarot, with one concrete takeaway — never asking to send, save, share or tag. The judge records which direction won (`winnerDirection`, 4 = deep).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `SOCIAL_DEEP_CANDIDATE=off` or `SOCIAL_BOOST=off`         |
| Judge v2                       | Per-platform scores: stop power 0–2, plain words 0–2, send-worthy without asking 0–2, save-worthy without asking 0–1, reply pull 0–1 (a Threads opinion question or a clean takeaway close score the same: each brief sets the Threads closing per slot, about half with no question, so 6 posts a day do not read like a poll), engine detail 0–1, tone + tags 0–1. The existing hard zeros plus "near-duplicate of a recent line" (a `<recent>` block with our last 7 days of hooks), doom or fear, money/health/safety promises or advice, and a holiday framed as a bad day; one animal sign read against the year is not a two-animal comparison. Candidate order is shuffled with a seed (slot + date) and mapped back in code; the code picks the top score among the candidates that are not zeroed and falls back to the v1 answer shape. A zero is a veto (below). High effort on boost days.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `SOCIAL_JUDGE_V2=off`; `SOCIAL_BOOST=off` (medium)        |
| Learning v2                    | §7: clicks, saves, profile taps, judge criteria, and a validated topic plan. Monday as before; Thursday only while boosting.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `SOCIAL_TOPIC_PLAN=off`; `SOCIAL_LEARNING=off`            |
| Replies on our own posts       | No new public behavior. When the owner sets `SOCIAL_AUTO_REPLY=on`, a boost day classifies at medium effort (better crisis/safety classification and voice) instead of low. Still only under our own posts; crisis comments are never hidden; no DMs, no keyword search, no comments elsewhere.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `SOCIAL_AUTO_REPLY` unset; `SOCIAL_BOOST=off`             |
| Spend governor + kind caps     | Below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `SOCIAL_BOOST=off`; `SOCIAL_KIND_CAP_*_USD`               |
| Copy safety (2026-12-16)       | A code check (`copySafetyHits`) rejects drafts, slide text and publish picks with fear ("brace yourself", "a bad year", "beware"), money promises (a raise "is coming", "a day to invest"), health claims (a condition, "helps with anxiety", "stop your meds"), driving/travel warnings ("postpone your flight", "behind the wheel"), two animals called a pair or a match (also a day named by its animal next to another animal's year: "the Wood-Ox day is a six harmony for Rat-year people"; the regular zodiac card names the day by its element only, "a Wood day", with no hanja in its title or details), a holiday called a careful or breakup day (a holiday that is the best day, next to a careful day, passes), share/send/comment/follow asks, and the "who's yours?" / "who's your rat?" closer. It also catches reworded bait ("send it to your monkey friend", "share with the ox in your life", "repost / bookmark this", "like if you're …", "tell us below"), "who is the dragon in your life?", "pair well with ox-year people" / "make a great team", "something bad is coming for …", "your bank account is about to grow", "skip the doctor" and "not a good day to fly", while comfort and advice pass ("not / never a bad day to …", "after a long, rough week", "expect honest money talks", "skip the extra bag and travel light"), and a holiday used only as a time anchor for another date ("Tue Dec 29, between Christmas and New Year's, is your careful day") is not a holiday downer. Since 2026-12-16 (review 4) it also catches "Drop GOAT below", "DM us the word YEAR", "reply with your animal", "like this post if", "share it to your story and tag us", two animals that "bring out the best in each other" / "make the best business partners" / "should date a Monkey", "Your Friday could go badly", "a crisis is coming", "your savings will double", "your headaches will disappear", and a holiday that "looks shaky", is "a low point" for a sign, is "not your day", drains or "works against" a sign, or is one a sign "should sit out". It no longer flags food ("Thanksgiving dinner is a heavy one", "Jan 1 dinner can be heavy;"), negated lines ("not a careful one"), or soft advice next to a sign on a holiday ("Goat-year people: pace yourself", "keep plans simple"); soft advice fails only when the post sets one sign against another ("Rat-year people: a warm day. Rooster-year people: take it slow"), and "hold off on big moves" fails only when it names a sign and the holiday in one sentence. Since review 5 the code check is precision-first: it fires only on unambiguous forms, because a false hit silently blocks a kind post and starves the slot, while a reworded bad line is still caught by the judge and the safety check. The holiday markers count only when the day is the subject ("Christmas looks shaky", not "a shaky voice", "carve against the grain", "if the group chat drains you", "heavy on the stuffing", "an off day for the inbox"); "could go badly/south" needs a day or date subject (not "the gravy may go sideways"); pairing counts only capitalized or "-year" animals, exactly two, with a cue that ties them together (not a pet dog, not "romance gets a lift" for three signs); bait needs a reply place or a reward ("Write ONE goal for the new year" and "write the word 'enough' on a sticky note" pass); "gold" is money only as an investment ("chocolate gold coins" pass). Instagram slide and reel text, and the publish re-check, apply the holiday rules when the draft's date is a holiday. Since the safety veto (next row) the judge and the safety check are the main gate; this code check is the backstop before publish. Goldens (`copySafety.golden.test.ts`): 65 good and 54 bad synthetic drafts, plus advice and holiday-anchor lines, a review-4 set of 50 good and 43 bad lines and a review-5 set of 98 good lines (every kind line the review sets saw blocked) and 24 unambiguous bad lines; engine subject lines never trip it. Week-ahead posts may not use "today" for another day; "Sheep" only when the subject says it (the `/fortune/sheep` link does not count), except a name bridge such as "(also called Sheep)" or "some calendars say Sheep" on a Goat series post, whose link opens a page titled Sheep (the Goat week frame allows it once), and the daily zodiac subject says Goat (`#yearofthegoat`) like the series, keeping the slug `sheep` for URLs only. Health words, and keywords the code check would reject (the Tower reversed "Avoiding disaster"), are dropped from tarot keywords. On a holiday (`holidayNameEn`: the fixed US days, Thanksgiving, Mother's and Father's Day, MLK Day, Presidents' Day, Easter, Memorial Day, Labor Day, the US Lunar New Year, and Korea's Seollal when it falls on another day, as on Feb 7 2027) the brief adds one "never a bad day" line, the regular zodiac slot names only the best animal (no caution animal on the card or in the details, with a matching angle line), a heavy tarot card (heartbreak, grief, betrayal, manipulation, jealousy, fear, martyrdom, burnout, greed …) is re-drawn with a fixed seed, the week-ahead series never names it as the careful day, and the judge prompt carries the date and the holiday. | none (safety)                                             |
| Safety veto (2026-12-16)       | The judge's hard zero is a veto per platform: the code never picks a zeroed candidate; it takes the best non-zero one, and when every candidate is zeroed that platform gets no post from the slot (the draft keeps only the other platform, or the slot stays empty). A pick the judge did not make (one candidate in lean or near a cap, the judge skipped at the deadline, a failed judge call) gets one low-effort safety call (kind `safety`, $15 cap since 2026-12-17, was $10; allowed in lean) with the same hard-zero list from one shared constant (`HARD_ZERO_CATEGORIES_EN`), answering ok per platform; not ok ⇒ that platform is skipped. If the safety call fails the slot is not published (fail closed); a budget or kill-switch stop uses the template fallback for angle-A slots like a draft budget stop, other failures leave the slot for the next run and the zero-drafts alarm. Drafts record only a reason code (`vetoed`: `judge_veto`, `safety_veto`, `safety_failed`), shown as a chip on `/admin/social` and counted in the status line; logs carry codes, never post text. v1 judge (`SOCIAL_JUDGE_V2=off`) has no per-candidate scores, so only a 0-score winner is vetoed there. Since review 6 a `zero` field that means "no reason" (`""`, `none`, `N/A`, `-`, `false`, `null`, `0`, `nothing`, `ok` …) is not a zero; since 2026-12-17 the value is normalised first (case, punctuation, brackets, quotes, dashes) and anything that starts with none, no issue(s)/problem(s)/hard zero/violations, nothing, not a hard zero, n/a, clean, pass, ok, fine or all good counts as no reason unless it goes on with but/except/however ("none, but the CTA is bait" is a reason). A real reason zeroes the candidate even when its criteria are missing, a duplicate entry for the same candidate with a real reason zeroes it too, and a v1-shaped fallback never un-vetoes it. The hard-zero bait line now covers imperative asks only (comment, reply, type or drop a word, DM us, tag, share/save/like/follow, "send this to"); a plain question to readers ("Which one are you?") is fine, and the brief, the Threads closing line and the visual prompt say the same. A near-duplicate is the same main message or hook as a `<recent>` line; a shared series frame ("Born in a Goat year?") or the fixed series structure is not. The model gate now also covers the paths that had only the regex: an admin-agent `edit_draft` runs one safety call on the changed platform text after the code checks (flagged ⇒ `safety_veto`, call failed ⇒ `safety_unavailable`; nothing saved either way), and each carousel or kinetic reel gets one safety call over all its slide or beat lines before render (flagged ⇒ no carousel, the draft is marked `visualVetoed.carousel` and skipped as a carousel target that day; a reel falls back to the Ken Burns card; a stop by budget, cap, mode or key ends visual buying for that run). Since 2026-12-17 a reel check that fails for a passing reason (call error or timeout) leaves the draft for the next drafts run instead of switching it to Ken Burns for the day (saved beats stay; only a veto or a stop falls back, and the last run of the day still falls back), and the fixed last beat "free reading — link in bio" is not sent to the check. Before buying a carousel or reel call, the run also checks that the safety cap still has room for one check ($0.25) and the month for the call plus its check ($0.60); if not, no visual call is bought that run (`carousel_no_safety` / `reel_no_safety`, reel ⇒ Ken Burns). A one-platform draft can be edited on the platform it has; writing text for the held-back platform brings it back only after the code checks and the safety call pass (then `vetoed.<platform>` is cleared). A safety call stopped by budget, cap, mode or key in lean mode (or with no judge: kind headroom low, one candidate) also stops the drafts run from buying more candidates (same stop flag as a draft budget stop, template fallback for angle-A slots when on); in full mode only the slots that would go unjudged are skipped (no candidates bought; template fallback for angle A), while judged slots, which need no safety call, keep filling (since 2026-12-17; before, one refused check could leave 10 of 12 slots empty). The agent's `generate_drafts` reports `budget` for it instead of `safety_failed`. Vetoes that pile up on one platform now raise an alarm: the last drafts run of the day (from 10:30 UTC) checks postable drafts per platform (not rejected, caption present, no banned copy) and, when the day has drafts but one platform has none, logs an error and returns 500 `platform_starved:ig` or `platform_starved:threads` (both named when neither can post), after visuals ran; earlier runs stay quiet because a later run can still refill. `/admin/social` shows postable counts per platform and, from 10:45 UTC, a red line naming the starved platform; the automation table marks the drafts row partial.                                                                                                                                                                                                                                                                 | none (safety)                                             |

### Spend governor (`getSocialBoost`, `src/lib/social/spend.ts`)

Read once per drafts run, per replies run and by the Thursday learning run (never per call).

- **Boost (stage 0)** — full mode **and** this month's spend before today (UTC) ≤ target ×
  (day − 1) / days in month + $3 **and** the admin agent spent ≤ 0.5 × pace today **and** today's
  spend + $6 (the worst-case reservations one boosted drafts run holds at once) ≤ 2 × pace (the
  daily lean line). Boost = the deep candidate, the high-effort judge, medium-effort replies and
  the Thursday learning run. A normal boost day stays under the today rule through all five
  drafts runs, so the crons do not switch it off by themselves.
- **Normal (stage 1)** — otherwise: 3 candidates, judge v2 at medium, replies at low, learning
  on Mondays.
- **Saving (stage 2)** — month spend before today > 0.825 × budget × (day − 1) / days (the $165
  line for $200): regular slots get 2 candidates (the series slot keeps 3; the judge still runs).
- **Per-kind pace** — the governor also reads draft, judge and reply spend against their caps.
  Above the straight-line pace to the cap (cap × day / days in month) ⇒ no boost (`kind_pace`)
  and regular slots get 2 candidates; when what is left of the draft cap is under $1.8 × days
  left, or of the judge cap under $2 ⇒ 1 candidate and no judge. So a heavy month slows down
  instead of hitting a kind cap and posting nothing for the rest of the month. Replies above
  their pace use low effort.
- **Mid-run lean** — each slot re-reads the budget mode; if today crosses the lean line during
  a run, the remaining slots get 1 candidate with no judge and the series slot is skipped.
- `SOCIAL_BOOST=on` boosts even above the target line (modes, caps and stage 2 still apply);
  `off` never boosts. Lean and off modes never boost.
- Target `SOCIAL_BOOST_TARGET_USD` (default 155, clamped to ≤ 160 and ≤ 80 % of the budget).

### Projected spend

From the simulation of the cron schedule (real limits, slots, candidate counts, governor and
caps from the code; per-call costs from measured averages; "stress" = thinking doubled), for a
31-day month in full mode with replies on at ~10 Claude calls a day and light agent use:

| Scenario                                                                      | Before (main)                  | After                                    |
| ----------------------------------------------------------------------------- | ------------------------------ | ---------------------------------------- |
| Central                                                                       | $84                            | **$143** (boost every day; $4.6–4.8/day) |
| Replies off (owner does not turn them on)                                     | $77                            | $130                                     |
| Replies ~20 calls/day                                                         | $90                            | $156                                     |
| Central + admin agent makes 2 extra drafts a day                              | $95                            | $158                                     |
| Thinking doubled                                                              | $133                           | $158–159 (boosts ~1 day in 5)            |
| Thinking doubled + agent at its $50 cap                                       | $173 (lean 2 days)             | $165 (stage 2 most days)                 |
| Thinking doubled + agent at its cap + replies 20/day                          | $178 (lean 3 days)             | $172 (lean on the last day)              |
| Worst case: the above + 6 agent extra drafts/day                              | $200 (off at the end of month) | $197 (lean 7 days, still 12 drafts/day)  |
| Worst case at a $300 budget (the $115 draft cap binds before the month total) | —                              | $233, 13 drafts every day                |

The last row is the review case: before the per-kind pace rule the same month hit the draft cap
around day 25 and then made no drafts at all (142 refused reservations); now it slows down
(2 candidates, then 1) and posts every day.

By kind (central): draft $87, judge $31, visual $5, reply $13, learn $1.3, agent $6 — all well
under the kind caps. The safety check costs about $0.02 a call; centrally it runs only on visual
sets and agent edits (~124 calls, ~$2.5 a month — every slot is judged in full mode), in the
worst case ~360 times a month (lean days, near-cap slots, visuals and 6 edits a day), which
reached the old $10 cap (see the veto table below; the cap is $15 since 2026-12-17). Highest day $4.7; the highest the day ledger gets with open reservations
is $9.5 (lean line $12.90). Posts: 6 Threads + 3 Instagram + 1 self-link reply a day, far
under Meta's publishing limits (Threads 250 posts / 24 h, Instagram 25+ API posts / 24 h).

Veto rate (review 6). The model gate now also runs on each carousel and kinetic reel (one safety
call per set) and on each admin-agent edit (light agent 1 edit a day, heavy 6). The simulation
adds a veto rate per slot per platform; "correlated" means a vetoed pick loses both platforms, so
every veto is a regeneration on a later drafts run (the cost upper bound). January 2027, with the
old $10 safety cap:

| Scenario                          | 0 %                                        | 10 % correlated                       | 20 % correlated                          |
| --------------------------------- | ------------------------------------------ | ------------------------------------- | ---------------------------------------- |
| Central                           | $146 (safety $2.5)                         | $157, 43 regenerated slots, none lost | $158, 86 regenerated, 5 lost             |
| Thinking doubled                  | $159                                       | $164                                  | $167, 2 lost                             |
| Thinking doubled + agent at cap   | $177                                       | $184                                  | $191, safety cap hit day 30, 1 empty day |
| Worst case (+ 6 extra drafts/day) | $199.7, safety cap hit day 30, 1 empty day | $199.9, 4 empty days                  | $199.9, 5 empty days                     |

The month total never passes $200 (the budget refuses the reservation), but in the worst case the
old $10 safety cap (shared by drafts, visuals and edits) and then the $200 wall stopped the last
days' drafts. Smallest change that keeps the worst case off the wall (simulated, the $200 cap
unchanged): safety cap $10 → $15 together with `SOCIAL_AGENT_MONTHLY_USD=40` (0 % and 10 %
correlated: no lost slots, $191–199) or `=30` (20 % correlated: no empty days, $197–199). Central
months are unchanged by either. **Applied 2026-12-17:** the safety cap code default is now $15
(`SOCIAL_KIND_CAP_SAFETY_USD` can still only lower it); the $200 month total is unchanged. The
agent cap stays an owner setting in Vercel (default $50) — set `SOCIAL_AGENT_MONTHLY_USD=40` for a
heavy-agent month.

### Timing

A boosted slot needs about 110–160 s (deep candidate + high-effort judge), so it starts only with
≥ 150 s left before the call deadline, and high-effort calls need a 90 s window. The drafts cron
therefore runs five times (08:35 – 10:35 UTC, all before the first publish at 12:05); a boosted
run fills about 4 slots and leaves the rest to the next run, and the last run (≥ 10:30 UTC) fills
whatever is left at normal settings instead of waiting. Runs are locked and idempotent: an extra
run with nothing missing costs $0. A run that only deferred slots (nothing saved yet, more runs
left) logs a warning, not the zero-drafts alarm. Cron entries: 38 (Pro limit 40).

### Owner actions

1. Set `SOCIAL_AUTO_REPLY=on` in Vercel if you want replies (the reply items above cost $0 without it).
2. Check Vercel for old pinned values — `SOCIAL_THREADS_DAILY_LIMIT=4`, `SOCIAL_IG_DAILY_LIMIT=2`,
   `SOCIAL_DRAFT_CANDIDATES=3` — and remove them; otherwise the new defaults do nothing
   (`SOCIAL_DRAFT_CANDIDATES=3` also blocks the deep candidate). `SOCIAL_IG_CAROUSELS=1` is the
   default again since the ink design (§16); a pinned `2` keeps the old two-carousel mix.
3. Instagram keys (`IG_USER_ID`, `IG_ACCESS_TOKEN`) and `BLOB_READ_WRITE_TOKEN` must be set for
   the carousels and the reel.
4. The paid counselor uses the same Anthropic API key. Make sure the Anthropic Console monthly
   spend limit leaves room: social ~$160 at most plus paid answers (or give social its own key).
5. Leave `SOCIAL_LLM_MONTHLY_BUDGET_USD` unset (200).

### Checkpoints

- **Day 7** — per-kind spend on `/admin/social` vs the table above. If deep or judge calls cost
  more than 1.5× the estimate, lower `SOCIAL_BOOST_TARGET_USD` or set `SOCIAL_DEEP_CANDIDATE=off`.
  Check slot time (`[social/generate] slot` logs) and how often the judge was skipped (< 10 %).
- **Day 14** — Threads: go back to 4 a day if median views per post fell > 30 % and total
  Threads views per day did not rise ≥ 15 %. Instagram: go back to 2 if followers fall over the
  14 days, or reach per post fell > 35 % with no gain in total reach. Series: turn it off if the
  validator rejects > 50 % of series candidates for 3 days, or on any brand-rule complaint.
- **Day 21** — deep candidate: turn it off if it wins < 20 % of judgments and its winners' median
  shares per 1,000 is not above the others'. The `<criteria>` line shows whether the judge's
  "send-worthy" and "plain words" scores track real shares.
- **After Feb 6** — series retrospective (`y27_*` clicks in `/admin/visitors`, shares per 1,000 vs
  regular zodiac posts). Keep or stop the week-ahead rotation.

All effect estimates are guesses (the named sources are correlations, vendor data or platform
statements). Decide on cost, failure rates and how the posts read, not on claimed lift.

## 16. Instagram card design: ink (2026-12)

Owner decision (final): Instagram images use design option A, **ink** — an almanac page printed in
two inks on paper. Cream, night or coloured paper (wood / fire / earth / water), hand-drawn line
art made in code (12 zodiac animals, the five element marks, moon / solstice / planets, the
60-day ring, all 78 tarot faces), a red seal and a masthead. No paid image or video model: every
picture is SVG drawn by `src/lib/social/cardDesign/ink/art/*` and rendered by the same card route
(satori via `next/og`), so the $200/month Claude cap is untouched. EN only (the bundled fonts carry
no Hangul; a `lang=ko` card while KO is on stays legacy).

### Switch and rollback

- Default is ink. `SOCIAL_CARD_DESIGN=legacy` (also `off`/`false`/`0`) renders the old gradient
  card for **every** URL, including card URLs already stored in drafts, so a rollback needs no
  data change. `d=legacy` on one URL asks for the old card (side-by-side checks).
- If an ink render throws or returns an empty image, the route logs
  `[social/card] ink render failed` and serves the legacy card for the same request.
- Ink responses are cached for a day (`max-age=86400`) instead of a year, so the kill switch
  reaches CDNs and Instagram re-fetches within a day.

### Route parameters (`/api/social/card`, all whitelisted in `cardDesign/ink/params.ts`)

| Param  | Meaning                                                                                                                                                                                                                                                          |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `a`    | Art key: `animal:<animal>:<el>`, `el:<el>`, `tarot:<0-77>[r]`, `moon`, `solstice`, `planet:<planet>[:<el>]`, `ring:<0-59>`, `pillars`. Else ⇒ art from the old glyph `g`.                                                                                        |
| `tone` | Paper: `day`, `night`, `wood`, `fire`, `earth`, `water` (`metal` = `day`: Metal's white is the cream paper). Else ⇒ the art's default paper.                                                                                                                     |
| `p`    | Day-pillar block, a stem + branch (`甲子`).                                                                                                                                                                                                                      |
| `days` | Week strip, seven `<Wd><date><stem><branch>` items (`Mon21己巳,…`). Makes the feed card the week layout.                                                                                                                                                         |
| `l`    | Feed layout: `almanac` (default), `cover`, `week`.                                                                                                                                                                                                               |
| `dl`   | Masthead date label, short Latin text (`Wed · Dec 16`).                                                                                                                                                                                                          |
| `li`   | Story lists, at most two `label:item\|item` groups.                                                                                                                                                                                                              |
| `za`   | `za=all` marks an all-animal zodiac post (the Monday 12-animal week, Ipchun, Lunar New Year): its image text keeps every animal it names. Without it a zodiac image keeps one animal.                                                                            |
| `s`    | Variant: none = feed card 1080×1350 (PNG, JPEG with `fmt=jpg`); `slide` = carousel page; `story` = Instagram story 1080×1920 JPEG; `cover` = reel cover 1080×1920 JPEG; `beat` = kinetic reel frame 1080×1920 **PNG** (the ffmpeg input contract in `video.ts`). |

Seal characters come only from the bundled hanja subset (at most 2). Every text goes through a
measured fitter (`fit.ts` + `widths.ts`, the fonts' real advance widths): the largest size that
fits wins; when the copy cannot fit, the card falls back step by step (kicker ⇒ category label,
lists dropped, body dropped, headline ⇒ the shorter title, then a word-boundary cut with "…") and
logs `[social/card] ink copy did not fit` with the steps. Odd input (emoji, Hangul, very long
strings, bad params) renders without the odd characters and never fetches a remote font: the
fonts ship inside the route as base64 modules (`fonts/fontData.ts`, generated by
`scripts/social/build-ink-font-data.mjs` from the committed TTFs, SIL OFL 1.1, licence texts next
to them). A test checks that the base64 matches the TTF bytes.

The copy checks read the text as the card draws it, too (`src/lib/social/drawnText.ts`, the same
clean-up the route uses): emoji and zero-width spaces as spaces, invisible marks, sentence-final
tags and a leading dash dropped, line breaks folded, characters the fonts lack dropped. So
"Money\u200bis\u200bcoming", "jack\u2060pot" or "#Myth: the Tower means a crisis is coming" fail the
same way the plain sentence does. A hook, slide line or beat is checked as one drawn line; captions
line by line. A line past plain ASCII is also read exactly as each bundled font sets it (`fit.setText`:
the font's own look-alike map and the glyphs it lacks — the sans has no "¤ ± ² ½", no font has "‚ „"
or most CJK, so "jack¤pot" prints "jackpot"), and with every look-alike read as its plain twin
("Double‐tap" with a U+2010 hyphen reads "Double-tap"). The #tag clean-up runs in linear time (a
crafted "#aaa… #bbb….x" used to take seconds).

Since 2026-12-17 the card route also checks the finished card itself, as the last step before the
renderer (`cardDesign/ink/drawnCopy.ts`, called from `inkCardFromQuery`): every text the card will
draw — labels, kicker, headline, body, list items, the date label, beat and slide lines — is read
from the card's element tree after every clean-up, cut and fallback, and checked with the same
rules (`bannedHits` + `copySafetyHits`, as one drawn field, holiday rules on). A hit rebuilds the card
with the title in place of the hook (no body, no lists; on a slide or a beat the category label),
then with the category labels only, and logs `reason: 'unsafe_drawn'` (rule names only, never the
text). So a cut such as a long ALL-CAPS slide heading shortened at a word boundary to "THE BONUS IS
YOURS…" is never drawn, whatever step made it. ALL-CAPS slide headings, covers and beats are also
rejected when visuals are validated (the next candidate is used).

### What each draft draws (`src/lib/social/inkArt.ts`, engine facts only)

- Saju: the day branch's animal in the day stem's element, plus the day-pillar block.
- Calendar / compatibility: the day stem's element mark (calendar also gets the pillar block).
- Zodiac: the subject's "X rising" animal in the day stem's element. Never the day's own animal and
  never the caution animal (the card title drops "· Y caution" too): **one animal per image**. The
  image text follows the same rule (`publicTextRules.oneAnimalTexts`, when the URL is built and again
  at render): a hook, slide, beat or story line that names a second animal keeps only the clause
  about the drawn animal; Threads copy and captions keep both. The kept clause is checked again
  (copy safety and banned phrases): dropping the other clause can leave a promise or a scare line
  ("Rats should buy gold and Horses should wait." ⇒ "Rats should buy gold"), and then the card
  prints the title instead. The holiday rule is applied as if the day were a holiday (the URL and the
  render do not know the post's day): "Rats: careful day today, Horses shine tomorrow." keeps the
  title, not "Rats: careful day today". A year's name is not a second animal
  ("the Fire Goat year", "Year of the Goat", "2027 Fire Goat year", "Goat year 2027"), so the 2027
  countdown titles stay whole. All-animal posts (the Monday 12-animal week, Ipchun, Lunar New Year;
  `za=all`) list animals by design and keep their text.
- Tarot: the drawn card, reversed when the draft's card is reversed.
- Astrology: the spotlight sign's traditional ruler planet (moon / solstice when a caller supplies
  that sky fact; the social crons do not compute it yet).
- Series: that one animal (y2027 fixed days = the Fire Goat; the Monday 12-animal post = the day
  element and the week strip).

### Paper rhythm and the daily mix

- Instagram feed stays at **3 a day** (`IG_DAILY_HARD_CAP`, unchanged): **1 carousel + 1 kinetic
  reel + 1 single ink card** by default (`SOCIAL_IG_CAROUSELS` default 1, `SOCIAL_KINETIC_REELS`
  default 1). The reel goes out with `cover_url` = the `s=cover` JPEG (same art, paper and date),
  so the grid tile is an ink card, not the first video frame.
- The visuals cron picks each draft's paper (`draft.tone`) in the expected posting order (reel,
  carousel, singles) against what Instagram already showed yesterday and today: never the same
  paper as the tile before, cream at most 2 of every 3, and when possible not the same as the tile
  three back (the row above in the grid). Holidays never get night paper. Single cards also stay
  off the reel's and carousel's paper (a day whose carousel fails, or a lean day with none, puts
  a single straight after the reel) and off the paper of the single ranked just above them
  (`judge.instagram`), so two singles in a row differ too. Publishing adds `tone=` to the card,
  slide and cover URLs.

### Not done yet

- Sky facts (full / new moon, solstice) for astrology art are not computed in the social crons.

## 17. Instagram Stories (2–3 a day, automatic)

Owner decision: 2–3 Stories a day, posted automatically (the account is a Business account). The
pictures are the ink design (§16, `s=story`, 1080×1920 JPEG), drawn by code. Stories are **not**
feed posts: they do not count toward `IG_DAILY_HARD_CAP` (3) or the feed slots. They write no
draft record and no publish marker, and the zero-draft and starved-platform alarms do not look at
them. Code: `src/lib/social/stories.ts`, slots in `src/lib/social/schedule.ts`, the Graph call in
`publishInstagramStory` (`src/lib/social/publish/instagram.ts`).

**Owner note — first live story:** watch the first one in admin (`/admin/social`, "📅 오늘 발행",
the 📸 IG 스토리 line). If Meta rejects STORIES for the account (for example a
`container_400_…` code on every frame), set `SOCIAL_IG_STORIES=off` and redeploy. Feed posts are
not affected either way.

### Frames and times (the existing publish cron runs; no new cron entry)

| Frame              | Runs at (UTC) | ≈ ET (winter) | Picture and text                                                                                                                                                                                                                                                                                                                                        |
| ------------------ | ------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Morning day pillar | 13:05 – 17:05 | 8 am – noon   | The 60-day ring ("Day N of 60"), the day-pillar seal, "Today is a Wood Ox day", the day's saju hook (else the calendar hook, else "A day for …") and a "Good for" list from the engine's element timing table (the holiday table on holidays). No "go easy" list.                                                                                       |
| New on the feed    | 19:05 – 23:05 | 2 pm – 6 pm   | The day's Instagram post that actually went out: the carousel first (it waits for it until the last run), else the reel or the single card. Its cover-slide heading and body (or hook), its art and paper.                                                                                                                                              |
| Evening tarot      | 01:05 – 03:05 | 8 pm – 10 pm  | Every other day (even Julian day). The day's tarot draft: the card face, card name and hook, on night paper. Skipped (`tarot_card_on_feed`) when that card already went out on the day's Instagram feed (reel, carousel or single card), so no card is shown twice.                                                                                     |
| Ipchun countdown   | 23:05 – 01:05 | 6 pm – 8 pm   | Every day Dec 26 – Feb 3 (§18), in place of the evening tarot. "Days until your Korean new year: N", one fixed line ("In Korean astrology (Saju), 2027 starts at Ipchun, not on Jan 1.") and the engine's Ipchun minute as two labeled lists, Eastern time and Pacific time. On Feb 3 itself: "Your Korean new year starts tonight". Never after Feb 3. |

- `SOCIAL_IG_STORIES_PER_DAY` (default 2): 1 = morning only; 2 = morning + new post, plus one
  evening frame (the countdown every day Dec 26 – Feb 3, else tarot on tarot days); 3 = morning +
  new post + an evening frame every day. There is only one evening frame, so tarot Stories pause
  while the countdown runs. Never more than 3. With the owner's 2, the countdown window is 3
  Stories every day for 40 days (before S1 about every other day had 3): the top of the 2–3 range.
  There is no separate countdown switch; `SOCIAL_SERIES=off` stops it together with the series slot.
- When the day's Instagram post is a 12-animal week series post (`week12`), the "new on the feed"
  frame carries the kicker **THIS WEEK** (ko pair 이번 주), and on Mondays it shows the all-animal
  list first when that went out on the feed. Outside the 2027 window week12 runs every day, so the
  kicker shows on every week12 day there, not only on Mondays.
- A frame posts on the first run in its window. If that run misses or fails, the next run in the
  window tries again (at most 2 attempts a frame per day). The windows overlap only at 23 UTC (the
  new-post frame's last run and the countdown's first), and a run posts at most 2 stories
  (`MAX_STORIES_PER_RUN`), none after the run's 250 s mark.
- Every word is either fixed copy, an engine fact, or a hook or cover slide of that day's English
  draft that already passed the draft checks. Each text is checked again with the image-text rules
  (`visualText.textProblem`: banned lines and `copySafetyHits`, with the holiday rules on
  holidays). A text that fails is skipped for the next candidate. There is no new Claude call and
  no safety call. On holidays nothing says "careful", and no frame uses night paper.
- The frame itself says "link in bio" (the API cannot add link stickers). Add a real link sticker
  by hand in the app when you want one. The words before it follow the profile link of that day (§13):
  "Your 2027" while it opens `/2027`, "Your day" while it opens `/calendar`.

### Once only, even when runs overlap

Each frame has a state record `social:story:{date}:{frame}` (8 days) and a claim
`social:lock:story:{date}:{frame}` (36 h):

1. A finished frame is skipped. Finished means published, uncertain, skipped, or failed twice.
2. The claim is taken **before** publishing (SETNX). A run that does not get it skips the frame.
   Without Redis nothing is posted.
3. The state is read again inside the claim, then the story is published.
   - Published: the state is written and the claim is kept.
   - Definite failure: the code is written and the claim is released, so the next run can retry.
   - Uncertain result (5xx or a network error at `media_publish`): the state is written and the
     claim is kept. There is no automatic retry, because the story may already be up.

Errors are stored and logged as short codes only (`container_400_m10_2207050`,
`publish_not_ready`, `publish_network`, …), never a token or a response body. A story failure
never blocks, delays or fails the feed posts: the story step runs after the feed batches and
never throws. The admin status line shows planned / published / failed for today, the last error
code, and each frame's state. The automation-status row adds `스토리 n/m`.

### Stop

`SOCIAL_IG_STORIES=off`, `SOCIAL_IG_STORIES_PER_DAY=0`, or pause Instagram (§3). The pause is
checked again just before each story.

## 18. S1 (2026-12): window Mondays, THIS WEEK, Ipchun countdown, retired angles

Owner-approved growth plan, step S1. No new Claude call except the Monday list below, no new cron
entry, no new env var. `SOCIAL_SERIES=off` turns off the series slot and the countdown Story
together. `SOCIAL_CARD_DESIGN=legacy` still works for every frame.

1. **The Monday 12-animal list keeps running inside the 2027 window.** Before S1 the y2027 series
   (Dec 26 – Feb 6) replaced the week12 series, so the Monday all-animal best-day list paused on
   exactly the six Mondays that matter (Dec 28, Jan 4, 11, 18, 25, Feb 1). On those Mondays the
   draft cron now writes **two** series drafts: the y2027 animal post and the week12 all-animal
   list (`extraSeriesFor`, `seriesForDay` in `src/lib/social/series.ts`). Outside the window
   (Dec 21, Feb 8 …) nothing changes. On Threads the y2027 post is still the day's first post
   and keeps the one self-link reply (`/2027`); the list comes second. The list counts toward the
   day-pillar family cap (saju, calendar, zodiac: at most 2 a day before the other categories): if
   two family posts are already out, the list waits behind the non-family posts like any third
   family post. The repeat guard applies as usual. If the y2027 draft is missing that Monday
   (failed or rejected), the list is the first Threads post and its self-link reply goes to
   `/fortune` (`wk_all`), as the list's own link always does.
   **Instagram on those Mondays is fixed, not decided by judge scores:** the list gets the day's
   carousel (plan §7, "Mon: 12-animal best-day carousel"; `igSeriesRank` in `series.ts`, used by
   `selectVisualTargets` in `visuals.ts`), neither series draft becomes the reel, and the y2027
   post goes out as the day's single ink card, ahead of the other single cards
   (`pickNextPlatformDraft` ranks series drafts first among Instagram singles). So y2027 stays on
   Instagram every window day, the Monday feed is reel + list carousel + y2027 card, and the
   Monday "new on the feed" Story is the list with the THIS WEEK kicker. If the list's carousel
   copy is vetoed, y2027 takes the carousel and the list the single card (the Story still shows
   the list). Outside the window there is one series draft a day and nothing changes. Cost (spend simulation, central case): about
   $0.29 per window Monday, +$1.76 for the whole window Dec 21 – Feb 7 and +$1.17 in January (4 of
   the 6 Mondays), the largest month; central months stay at $139–145, under the $170 lean line
   and the $200 cap.
2. **THIS WEEK kicker.** The "new on the feed" Story of a week12 post (the Monday list first) gets
   the kicker "THIS WEEK" (`WEEK_STORY_KICKER` in `stories.ts`, ko pair 이번 주). The legacy design
   draws only the headline, so it does not show the kicker.
3. **Ipchun countdown Story.** One code-drawn Story a day Dec 26 – Feb 3 (§17): "Days until your
   Korean new year: N", where N counts ET days to the engine's Ipchun date, and the Ipchun minute
   from the engine (`seriesYearFacts().ipchunUtc`, printed through `ipchunZoneTimes()`) as two
   labeled lists: "Eastern time: Wed Feb 3 | 8:46 PM" and "Pacific time: Wed Feb 3 | 5:46 PM". On
   Feb 3 it says "Ipchun is tonight / Your Korean new year starts tonight"; its last run (01:05 UTC)
   is before the Ipchun minute (01:46 UTC), so "tonight" is true on both coasts. After Feb 3 the
   frame is never planned. The fixed body line explains the term once: "In Korean astrology
   (Saju), 2027 starts at Ipchun, not on Jan 1." Every text goes through the image-text checks
   (`textProblem`) and the ink route's drawn-text choke point; no hook text, no link, no "you
   will", no money or health words. The call to action is "Your 2027 — link in bio" while the
   free 2027 preview is open, and "Free reading — link in bio" when `YEAR_REPORT_2027` is off
   (`/2027` is then a 404; the same switch moves the y2027 self-links to `/fortune`). The profile
   link opens `/2027` from Dec 26 by itself (§13). The legacy design draws the headline
   and the two time lines; it parses the `li` lines from the URL and draws only lines that pass
   the same drawn-text rules (`drawnTextHits`).
4. **Retired calendar angles.** "a day to sign?" (`k1`) and "spend or save today?" (`k4`) are
   retired: no draft is written with them, the daily rotation now turns over the 10 active angles
   (`activeCalendarAngleIndex`, shifted once per 10 days so an angle does not stay tied to one day
   stem), and the learning plan cannot pick them (§7). Their entries stay in place, so stored ids
   and learning rows keep their meaning.

## 19. Automatic comics (switch `SOCIAL_TOONS`)

Three short comics a day, one per series: Jess and her tarot cards, the twelve animals of the Korean
zodiac in one house, the planets and their victim Max. The words are written by the social writer; every picture is
drawn by our own code from the script, so there is no image model and no picture is stored. Beside them stand one
example card of what the site calculates and, on Threads, one short written post.

| `SOCIAL_TOONS` | What happens                                                                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| unset, `hold`  | The starter comics of the first week, looked at and approved before they were put into the code, go out by themselves. A comic the writer makes waits on `/admin/social` for a tap, or for the AI's look at its pictures (below). |
| `auto`         | The same as `hold` since the AI looks at the pictures. **빼기** takes one out.                                                                                                                                                    |
| `off`          | The posts of §1–§18. No comic is made, drawn or posted.                                                                                                                                                                           |

Day 1 is 2 January 2027, US Eastern (`FIRST_DAY` in `src/lib/social/toon/pipeline/config.ts`). `SOCIAL_TOONS_FIRST_DAY`
(`YYYY-MM-DD`) moves it. Until that day the old posts go on. The comics of a day are made in the drafts runs
(08:35 to 10:35 UTC), so a date set after that has no comics on its first day (the log says so once). On comics
days the old generator, its judge and its pictures are not called. Stories (also in `hold`), replies, insights,
learning, the pause buttons and the daily limits stay as they are.

**Who lets a comic out:** the first week goes out without a tap. From the first comic of the writer on (day 8) the AI
looks at every comic and lets the good ones out (next part). On `/admin/social` **빼기** takes one out, and **올려도 돼요**
lets one out that waits. Which comics wait is said once a day in the error log (first publish run, 12:05 UTC) and all day
long in the status box of `/admin/social`. A starter comic whose text somebody changed waits for a tap, too.

### The AI looks at the pictures

`toon/pipeline/look.ts` shows the finished pictures of a new comic to the AI, with the words that should stand in them,
and asks seven questions: readable, nothing cut off, the right figure, nothing broken, a joke a stranger gets, the same
words in picture and text, nothing we do not allow. Only the numbers of the answers are kept.

A comic goes out without a tap when it is a starter comic, or when its look found nothing **and** the AI may act
(`/admin/sales` is not stopped and its state can be read). A **빼기** always wins, also for the same comic or the same
example card on the other platform. No answer, no money left or a damaged
answer counts as "not looked at", so the comic waits; after three damaged answers it is not asked again. A refused comic is written once more; refused twice, its place gets
the example card. The Threads post two days later keeps the look of the Instagram one.

The look was tried on 41 comics, 20 of them with one planted fault, by somebody who did not know which: 20 of 20 faults
found, 1 of 21 good comics refused (needed: 18, and at most 2). So `LOOK_PROVEN` in `toon/pipeline/config.ts` is `true`.
It holds for exactly these words and this picture size. Who changes them sets it to `false` until it was tried again; a
test asks for that. Then, and with `SOCIAL_TOON_LOOK=off`, every new comic waits for the tap. The look has its own money, kind `look`, at most $15 a month.

### What goes out when

| Platform  | UTC slots  | What                                                                                               |
| --------- | ---------- | -------------------------------------------------------------------------------------------------- |
| Instagram | 15, 19, 23 | Three comics. Days 1–7: the hand-checked starter comics (`starter/index.ts`), then new ones        |
| Threads   | 13         | The example card                                                                                   |
| Threads   | 15, 17, 01 | Comics: the Instagram comic of two days before; on days 1 and 2 the starter comics of days 6 and 7 |
| Threads   | 21         | The written post                                                                                   |

- On a day without an example card the comics on Threads stand at 13, 17 and 01. At most five posts a day, and never more
  than `SOCIAL_THREADS_DAILY_LIMIT`.
- **Example card** (`src/lib/social/product/`): a result of our own calculation for a made-up person, drawn by code, and
  the card says that the person is made up. What it shows is a choice of the sales AI (`post_example`). At most one a day
  per platform; on Instagram only in a place whose comic was refused twice. After a **빼기** the day has no card.
- **Written post** (`src/lib/social/reach/texts.ts`): the reader's birth-year animal, a tarot card or the Moon of that
  evening. At most 220 characters, no link, no question, no AI. Nothing on a day of mourning or remembrance. When people
  look at the texts less than half as often as at the comics after 28 days, they stop by themselves. That stands on
  `/admin/sales`, and a tap brings them back for good.
- Card and text go out only while the AI may act, or after a tap. Their switches (`SOCIAL_PRODUCT_POST`,
  `SOCIAL_REACH_TEXT`) also stop what was made before. A card or text that is missing never stops a comic.

- The same comic is never on both platforms on one day. Where the planned comic is missing, was taken out
  or was already on Threads (days 8 and 9), the writer makes one for Threads only.
- One comic per platform and run. A slot that was missed is caught up by the next run of the same day.
- `SOCIAL_IG_DAILY_LIMIT` and `SOCIAL_THREADS_DAILY_LIMIT` can lower these numbers, never raise them. When the limit in
  Vercel is below the plan, `/admin/sales` says so.
- Instagram gets a carousel, or one picture when the comic has only one. Threads gets a carousel, too:
  one container per picture (`is_carousel_item`), one `CAROUSEL` container, then the publish call. The
  retry rules and the exactly-once marker are the ones of the single picture (§9).
- Up to three own link replies a day (§12): under the example card, then under the first comics. Campaign names:
  `toon_tarot`, `toon_animals`, `toon_sky`, `product_year`, `product_calendar`, `product_couple`, `product_card`.
- Where the comics lead is one choice for all of them (`post_goal`, [sales-ai.md](../architecture/sales-ai.md)): the
  2027 page, the calendar, or each series its own page (`/tarot/daily`, `/2027`, `/compatibility/free`). After Feb 6
  nothing leads to `/2027`.

### How a comic is made

`/api/cron/social-drafts` calls `fillToonDay` (`src/lib/social/toon/pipeline/make.ts`) instead of the old
generator. It fills only empty places, so every run of the morning is another try. A comic is stored only when it
passes the text rules and the layout check, repeats no comic of the last 30 days and every picture was drawn
once. Otherwise the place stays empty; nothing half finished is stored or posted. After the last run of the
morning an empty place raises the usual alarm (§6: error log and HTTP 500): `no_drafts`,
`platform_starved:ig|threads` or `toon_missing:instagram:sky`. No alarm when social AI was switched off on
purpose. The writer's calls run through the same ledger and caps as before (kinds `draft`, `judge`, `safety`),
and the cron pays for at most three failed tries per place and day; the button in the admin has no such limit.

A comic that was taken out and replaced is remembered for 60 days, so it does not come back on the other platform.
The publish cron says once a day what went wrong: a comic a platform refused (with the platform's words), no comics
on a comics day, comics that wait for a tap, a network without any post for 24 hours, a post Threads took only without
its subject, and a post Instagram took only in the older version of its API. A run that was cut off while posting leaves a mark: the post shows
**올라갔는지 확인해 주세요**, is not sent again and counts for the daily limit.

What the writer is held to by code (`writer/validate.ts`, `writer/repeats.ts`), besides the text rules:

- every picture shows somebody or something; a picture with nothing but words is refused
- the first picture does not come again inside the comic, and not on another comic for some days
- one face alone is not shown twice, and hearts for eyes come once a comic
- themes, props and faces that the last comics of all three series used up are named to the writer as worn out
  (`writer/worn.ts`)

What a stranger needs is in the picture: every person but Jess and Max wears a name on a strip of tape at the
first showing (`stage/names.ts`), the animals with their birth years. The last picture says only
`destinypal.com`; the longer address is in the caption.

The pictures are served by `GET /api/social/toon/<date>/<draft id>/<number>` (JPEG, cached for a day,
random id, only comics, 404 for everything else; `/story` gives the first picture on a 9:16 sheet for the
"new on the feed" Story). Drafts are kept for 60 days, and the pictures with them; the platforms keep their own copy.

### On `/admin/social`

The part **만화** shows the comics of a day with all pictures (swipe), their text and their state: 기다리는 중,
올릴 예정, 올라감. The example card and the written post stand beside them with the same two buttons, and under a comic stands what the
AI saw in its pictures. What still waits has both buttons, what goes out by itself only **빼기**, and an answer can be changed until the post is out. What is said about an
Instagram comic counts for Threads two days later, too. **빈자리에 새 만화 만들기** makes new ones for empty
places and for comics that were taken out (not for a day that is over). Both answers are kept in the action log. On
comics days the social agent reports the hours and numbers of the comics and refuses to make extra drafts.

### How many people see us

The insights cron keeps one row per US Eastern day and network for a year (`src/lib/social/reach/numbers.ts`): on
Instagram people who saw us without following us, profile visits and followers; on Threads views, how often the profile
was opened and followers, because Threads does not say who follows us. Numbers come up to two days late, so the last days
are asked again. What Meta does not give is empty, never 0. `/admin/sales` shows them with one sentence by rule. They are
there to look at: no AI gets them, and nothing is decided by them.

### Stop

The button **멈추기** on `/admin/sales`: nothing new goes out without a tap. `SOCIAL_TOONS=off` (no comic goes out any more, the old posts come back with the next drafts run), or pause
(§3). To stop all posting: `SOCIAL_AUTO_PUBLISH=` (empty).
