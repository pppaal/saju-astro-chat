# Social agent — admin runbook

An admin-only chat inside the site at **`/admin/agent`** (소셜 에이전트). The owner types
instructions, usually in Korean ("오늘 상태 알려줘", "궁합 글 2개 더 써줘", "쓰레드는 내일
아침까지 멈춰", "지난주 제일 잘 된 글 뭐야?", "이번 주는 연애운 위주로 가자", "이 초안 지금
올려줘"). Claude runs a tool-use loop **on our server** that calls the site's own social
functions through typed tools and answers in the owner's language.

Scheduled posting does not depend on the agent. The crons keep posting on their own
(by default Threads 6 / Instagram 3 per US day, see [GROWTH_MONTH.md](./GROWTH_MONTH.md)). The agent only
inspects things and adjusts them. The **pause switch works without the LLM** (plain buttons and
plain routes), so it still works when the agent is off, over budget, or Claude is down.

## 1. What it can and cannot do

19 tools, all typed (strict JSON schema on the model side, zod validation again on our side).

**Read tools** (no side effects, not audited):

| Tool                    | In plain words                                                                    |
| ----------------------- | --------------------------------------------------------------------------------- |
| `get_status`            | Today's drafts, posts, budget, pause state, direction, cron health                |
| `get_schedule`          | Which US slots are due/done today and what is queued next per platform            |
| `get_spend`             | Month and today's Claude spend by kind, agent caps, budget mode                   |
| `list_drafts`           | Drafts of a day (short form)                                                      |
| `get_draft`             | One draft in full (hook, captions, hashtags, publish results)                     |
| `get_insights`          | Post metrics for the last N social days (best and worst posts)                    |
| `get_playbook`          | The weekly learning playbook in use                                               |
| `list_flagged_comments` | Comments the reply bot flagged (text is marked untrusted; the agent cannot reply) |
| `boost_pick`            | This week's best Instagram post for a small paid test, plus the suggested test    |

`get_insights` ranks by `views`, `likes`, `replies`, `reposts`, `reach`, `saves`, `shares_per_1k`
or `likes_per_1k`. The two rates are shares (or Threads reposts) and likes per 1,000 accounts
reached on Instagram, or per 1,000 views on Threads. A post under 100 reach (or views) has no rate
and is left out of a rate ranking, as is a row without the chosen metric (saves and reach exist
only for Instagram posts collected with the full metric set).

`boost_pick` reads stored metrics only. Because it steers real ad money, its bar is higher than the
learning rates': only Instagram posts that reached at least 500 accounts and got at least 3 shares
count, and they are ranked by the 95 % Wilson lower bound of shares per 1,000 reach (then likes per
1,000), so one or two lucky shares on a small post do not win. It returns a fixed
suggested test: $5–10 a day for 3–5 days (at most $50), US ages 20–34 with astrology, tarot and
horoscope interests, a link to `/free?utm_source=ig_paid&utm_medium=boost` tagged with the date
and draft id, and stop rules (after 2 days: cost per link click over $1.00 or link CTR under 0.8 %;
hostile comments). **It creates no ads and spends nothing.** The owner runs the test by hand in
Meta Ads Manager; ad money is separate from the Claude budget. There is no Ads API code.

**Drafting helpers** (call Claude once each; audited like writes; they post and send nothing):

| Tool                     | In plain words                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `draft_human_comments`   | The admin pastes someone else's Threads/IG post; returns 3 short comment options to post **by hand**  |
| `draft_creator_outreach` | Creator handle + niche + optional free credits → a short collab DM to send **by hand**, with FTC line |

- Comment options are checked in code. An option is dropped if it has a link, @handle or hashtag,
  asks for a birthday, sign or other personal detail, gives a reading or prediction, asks anyone
  to like/share/save/tag/follow/comment/DM, promotes DestinyPal, states planet positions as fact,
  is empty praise, or copies the post's sentences. Posts with crisis or self-harm signals get no
  options and no Claude call (the result points to 988). The pasted post goes to the model inside a
  fenced block with dates and long numbers masked, and the audit row keeps none of it.
- The DM offers free credits to try a full reading of their own chart and an honest post only if
  they like it. The code always appends the disclosure line (free credits are payment under US FTC
  rules, so the post must carry `#ad` or Instagram's Paid partnership label). The DM may not carry
  links, @handles, hashtags, emojis, numbers other than the credit amount, accuracy or growth
  claims, or a birth-details ask. The handle is stored in the audit row and is **not** sent to the
  model. The tool grants no credits; credits are granted on the admin credits page.
- Limits: `SOCIAL_AGENT_HELPERS=off` turns both off; `SOCIAL_AGENT_HELPERS_PER_DAY` (default 20)
  caps the calls per ET day in a Redis counter (Redis unreadable → refused). Each call is a
  `kind: 'agent'` Claude call, so the agent's daily/monthly caps, the $200 ledger and
  `SOCIAL_LLM=off` apply. A refused call that spent nothing gives its count back.

**Write tools** (every call is audited, success or failure):

| Tool                  | In plain words                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `edit_draft`          | Change an unpublished draft's hook/caption/hashtags (pipeline content checks, then a safety call on the changed text)      |
| `skip_draft`          | Mark a draft skipped so the crons do not post it (cancels its pending publish cards)                                       |
| `restore_draft`       | Undo a skip the **agent** made (a draft the admin skipped needs the admin)                                                 |
| `generate_drafts`     | Write extra drafts for chosen categories through the normal pipeline (max 3 per call, `SOCIAL_AGENT_EXTRA_DRAFTS_PER_DAY`) |
| `set_direction`       | Set or clear this week's direction (English text + up to 3 focus categories, max 14 days)                                  |
| `pause`               | Pause `all` / `threads` / `instagram` / `replies` / `drafts`, until a time or until resumed                                |
| `resume`              | Clear a pause the **agent** set (it can never lift a button stop)                                                          |
| `request_publish_now` | **Only creates a confirm card.** It never posts. See §2                                                                    |

**No tool exists for:** users, credits, payments, money, env vars, secrets, deploys, deleting
published posts, replying to public comments, commenting on other people's posts, sending DMs or
creating ads. The agent cannot reach them at all; the drafting helpers only return text.

Untrusted text (flagged comments, and posts the admin pastes into `draft_human_comments`) reaches
the model only as a field marked untrusted, and it is fenced in three layers:

- **Taint.** Once `list_flagged_comments` or `draft_human_comments` has run in a conversation, that conversation can no
  longer use `edit_draft`, `set_direction` (set), `generate_drafts` with a note, `resume` or
  `restore_draft` (`untrusted_context`). Read-only tools, `skip_draft`, `pause`, clearing the
  direction and publish cards still work. Start a new conversation for those writes.
- **Copy check.** Text copied from a flagged comment (5 words or 24 letters) is refused
  (`untrusted_text_copy`). If the flagged list cannot be read, these tools refuse too
  (`untrusted_check_unavailable`).
- **Content check.** Agent edits, directions and notes may not point readers off the platform
  (@handles, messaging apps, "DM us": `off_platform_contact`). Agent-set directions may not carry
  operational or assistant-directed orders ("resume…", "publish…", "assistant", "owner says":
  `meta_instruction`).

The direction text is never replayed in the per-turn `{role:'system'}` facts; the facts carry only
who set it, the focus, the end and `has_text`. The model reads the text through `get_status`, and
text the agent set comes back as `untrusted_direction_text`.

Every write is audited with what was done and the ids, never with the text of a post or with
someone else's words: `edit_draft` keeps the names of the fields it changed (or tried to change when
refused), `generate_drafts` its note and the ids of the new drafts, `skip_draft` the cards it
cancelled, and `pause`/`resume` the flag they replaced, without who set it. The drafting helpers
keep the cost and (for comments) how many options they returned and why others were dropped. E-mail
addresses, birth dates and long numbers are masked in notes, reasons and the direction text. So the
log cannot bring an old text back.

## 2. Publishing: the confirm-card rule

The agent never publishes. `request_publish_now` creates a **publish card** in the chat with
a preview. Only when the admin clicks **[지금 게시]** does the card's confirm route call the
same `publishAndRecord` the admin publish button and the crons use (same locks and markers, so
nothing is posted twice).

- A card expires after **30 minutes** (410 `expired`). A handled card is kept as long as its
  conversation (30 days), so an old thread still shows what was approved and posted.
- A second click, or a click on a handled card → 409 `already_handled`.
- If the draft changed after the card was made → 409 `draft_changed` (ask the agent again).
- The approved text is what gets posted. Each platform re-checks the draft right before it posts;
  if it changed (or was skipped) while the first platform was posting, that platform is skipped
  with `draft_changed` / `draft_skipped`. The agent's `edit_draft` and `skip_draft` refuse while a
  publish of that draft is in flight (`publish_in_progress`). `edit_draft` reads the draft again
  after its safety call: if a publish started or (for a hook change) a carousel or reel was saved
  in the meantime, nothing is saved (`published` / `hook_locked_by_visual`).
- A skipped or deleted draft is not posted.
- A post whose earlier attempt has an unknown result (`publishUncertain`: it may be up already) is
  never posted by a card or a cron run. Only **[지금 올리기]** on `/admin/social` can post it again,
  after the admin was asked about exactly that place (`again` in the request); otherwise that place
  is skipped with `maybe_posted`.
- Up to 5 pending cards per conversation.
- A pause does **not** block a human click; the response carries a `pausedWarning`.

## 3. The pause switch

Five Redis flags, `social:pause:{all|threads|instagram|replies|drafts}`. `until` is a time
between 1 minute and 14 days ahead, or `null` (until resumed). `all` (**⏹ 전체 정지**) covers
posting and replies, **not draft generation**; if a target has its own flag and `all` is also set,
the later one wins. Resuming `all` clears all five.

**The owner's stop outranks the agent.** The agent's `pause` can only make a pause longer: if a
pause already ends later (or never), it is kept and the agent is told so. The agent's `resume`
clears only pauses the agent set; a button stop needs the button. Both rows are audited with the
flag they found.

**Why drafts are not in 전체 정지.** The `social-drafts` cron runs in one window a day, five times
between 08:35 and 10:35 UTC (17:35–19:35 KST). If draft generation is paused through that window,
the ET day has no drafts and nothing is posted that day even after resume. A drafts-only pause still works; resume it, then
use **[이 날짜 초안 생성]** on `/admin/social` to fill the day. The publish cron reports
`no_drafts_today` when that happened.

| Target                 | Who checks                                                                      | When paused                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `threads`, `instagram` | `social-publish` cron, at the start of each platform batch and before each post | Nothing is posted. Slots that come due **after the pause started** are forfeited (not made up in a burst after resume); a backlog from before the pause is still caught up, at most 3 per run |
| `replies`              | `runReplies`, first gate (before budget/LLM) and again before each Meta call    | The run stops; a claimed comment is released and retried after resume                                                                                                                         |
| `drafts`               | `social-drafts` cron after its lock; the agent's `generate_drafts`              | No fill, no visuals (`skipped: 'paused'`)                                                                                                                                                     |

**When the flags cannot be read** (Redis blip): posting and replies count as **paused**
(public, can't be taken back); drafts count as **not paused** (internal, reversible). A flag that
cannot be parsed counts as active with no end. A run held only because the flags could not be read
forfeits nothing: the next healthy run catches up.

**If a pause cannot be saved**, the route reads the flags again before it answers:

- reads fail too (storage down) → 503 `write_failed` "…자동 게시·답글은 이미 멈춰 있어요." (true by
  the table above);
- reads work → 503 `write_failed_live` "정지가 저장되지 않았어요 — 자동 게시는 아직 돌아가고
  있어요. 다시 눌러 주세요." Press again; if it keeps failing, use §7 step 4.

The status panels show the pause: `/admin/social` shows the pause chip and the slots forfeited
today (the "지금까지 목표" target already excludes them), and `/admin` automation status shows
social publishing as `partial`/`off` with the reason while paused or unreadable.

Buttons: `/admin/agent` and `/admin/social` show the pause controls. They call
`GET/POST/DELETE /api/admin/social/pause` directly (no LLM, works with `SOCIAL_AGENT=off`,
`SOCIAL_LLM=off`, no Claude key, or a budget that is off).

## 4. This week's direction

`set_direction` (or the direction panel → `/api/admin/social/direction`) stores one English note
(≤ 300 chars, no links, no markup, no sky-fact claims) plus up to 3 focus categories, for up to
14 days (default 7). The note goes into the draft system prompt after the playbook as data
(`<owner_direction>`), and the focus categories sort first in the publish queue (after the
visual rank on Instagram). It never overrides the content rules.

## 5. Env vars

| Variable                            | Default    | Range  | Effect                                                                                                             |
| ----------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `SOCIAL_AGENT`                      | on         | on/off | `off` disables the chat; pause/direction routes still work                                                         |
| `SOCIAL_AGENT_DAILY_USD`            | 5          | 0–20   | Agent cap per UTC day in full mode; 0 = off                                                                        |
| `SOCIAL_AGENT_LEAN_DAILY_USD`       | 2          | 0–5    | Agent cap per UTC day in lean mode                                                                                 |
| `SOCIAL_AGENT_MONTHLY_USD`          | 50         | 0–200  | Agent cap per month (inside the $200 social budget)                                                                |
| `SOCIAL_AGENT_MAX_STEPS`            | 8          | 1–12   | Model calls per admin turn                                                                                         |
| `SOCIAL_AGENT_EXTRA_DRAFTS_PER_DAY` | 6          | 0–12   | `generate_drafts` drafts per ET day                                                                                |
| `SOCIAL_AGENT_HELPERS`              | on         | on/off | `off` turns off `draft_human_comments` and `draft_creator_outreach`                                                |
| `SOCIAL_AGENT_HELPERS_PER_DAY`      | 20         | 0–50   | Drafting-helper calls per ET day (Redis counter; 0 = off)                                                          |
| `SOCIAL_AGENT_ADMIN_TZ`             | Asia/Seoul | IANA   | The admin's time zone in the facts message (how the agent reads "내일 아침"). The admin UI always shows KST and ET |

No new secret. `ANTHROPIC_API_KEY` and the Upstash Redis variables are already required.
`SOCIAL_LLM=off` also stops the agent.

## 6. Cost

Agent spend comes out of the **same $200/month social Claude ledger** (kind `agent` on
`/admin/social`). Every model call reserves an estimate on the fail-closed ledger before it is
sent and settles the real amount afterwards. Redis unavailable means no call. The agent stops
when the month's budget mode is off, or when it reaches its daily cap ($5 full / $2 lean) or
monthly cap ($50).

Rough per-turn cost, with the tools and system prompt cached for 1 hour:

| Turn                                         | ≈ USD |
| -------------------------------------------- | ----- |
| Status question, follow-up turn (2 calls)    | 0.06  |
| First turn of the day (prefix cold)          | 0.10  |
| Three-step analysis ("지난주 제일 잘 된 글") | 0.10  |
| "궁합 글 2개 더 써줘" (agent + drafting)     | 0.41  |

Expected use (about 14 turns/day) is about $32/month for the agent plus about $11/month of extra
drafts under `draft`/`judge`. The caps bound the worst case. The estimates come from the spec;
re-measure them from the `usage` the API returns once the agent is live.

Since the 2026-12 spend-up ([GROWTH_MONTH.md §15](./GROWTH_MONTH.md#15-spend-up-2026-12-more-threads-and-instagram-reach)),
an extra draft made on a **boost day** also gets the 4th "deep" plain-words candidate and the
high-effort judge: about $0.29 per extra draft instead of ~$0.18 ("궁합 글 2개 더 써줘" ≈ $0.63).
Heavy agent use counts toward the spend governor: the agent spending more than half a day's pace
($3.2) in a UTC day turns the boosts off for the rest of that day, so the drafting crons cannot
push the day toward the lean line. `draft` and `judge` spend also has its own monthly cap ($115 /
$45). `get_spend` shows spend by kind; `/admin/social` also shows each kind's cap and the
governor line.

## 7. Stop everything (runbook)

1. **Fastest:** `/admin/agent` or `/admin/social` → **[전체 정지]**. It takes effect on the next
   cron run, with no deploy and no LLM. It stops posting and replies; drafts keep being written
   (see §3). The agent cannot shorten or lift it.
2. Stop just the chat: `SOCIAL_AGENT=off`. Posting and the pause buttons keep working.
3. Stop all social Claude spend: `SOCIAL_LLM=off`.
4. **Last resort** (Redis down and you need a guarantee): clear `SOCIAL_AUTO_PUBLISH` and
   `SOCIAL_AUTO_REPLY` in Vercel. With Redis down, posting and replies already count as paused.

## 8. Troubleshooting

| What you see                                    | Why / what to do                                                                                      |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| "다른 창에서 진행 중이에요" (409 `busy`)        | One turn per conversation at a time (lock 330 s). Wait or press stop; a dead turn frees itself.       |
| Conversation closed (409 `conversation_closed`) | The conversation hit its size cap or the system prompt/tools changed in a deploy. Start a new one.    |
| 503 `budget_off`                                | Month budget mode is off (100 % spent, `SOCIAL_LLM=off`, or the Redis ledger is unreadable).          |
| 503 `agent_daily_cap` / `agent_monthly_cap`     | The agent's own cap is reached. It resets at 00:00 UTC / next month, or raise the env cap.            |
| 409 `conversation_too_large`                    | One step of this long conversation would reserve more than today's agent cap allows. Start a new one. |
| 503 `agent_off` / `claude_unavailable`          | `SOCIAL_AGENT=off` or a cap of 0 / no `ANTHROPIC_API_KEY`.                                            |
| The turn stops with [이어서 진행]               | The 300 s function limit was near (a model step needs 75 s). Continue runs the rest in a new request. |
| "길이 제한에 걸려…"                             | `max_tokens`; no partial tool call is ever run. Split the request, then send again.                   |
| "안전 필터에 걸려 처리하지 않았어요…" (refusal) | The safety filter declined. Nothing from that exchange is kept or re-sent; say it differently.        |
| Pause shows "정지 상태 확인 불가"               | Redis is unreachable; posting and replies are treated as paused until it is back.                     |
| Comment/DM helper says `helper_cap`             | `SOCIAL_AGENT_HELPERS_PER_DAY` reached; it resets at midnight ET.                                     |
| Comment helper says `sensitive_post`            | The pasted post shows crisis or self-harm signals; no brand comment is drafted (by design).           |
| Comment helper says `no_options` / `invalid_dm` | Every draft failed the code checks. Try again, or write it in your own words.                         |
| `boost_pick` says no post qualifies             | No Instagram post this week has reach ≥ 500 and 3+ shares. Wait for more data.                        |

Tools that call Claude wait for [이어서 진행] instead of starting late: `generate_drafts` needs
200 s left, the comment/DM helpers 140 s and `edit_draft` 110 s (its safety call). An `edit_draft`
whose safety call is still refused for lack of time saves nothing and runs again on continue,
after the results of the tools before it (not `safety_unavailable`).

## 9. Where things live

- Loop, tools, prompt, store: `src/lib/social/agent/` (drafting helpers: `agent/ownerDrafts.ts`;
  boost pick: `src/lib/social/boost.ts`)
- Pause and direction: `src/lib/social/pause.ts`, `src/lib/social/direction.ts`
- Model calls: only through `src/lib/social/llm.ts` (`callSocialAgentModel`), which reserves and
  settles on `src/lib/social/spend.ts`. Enforced by `tests/lib/social/llmDoor.guard.test.ts`.
- Routes (all `withApiMiddleware` + `createAdminGuard`, CSRF on mutations):
  `GET /api/admin/social/agent`, `POST /api/admin/social/agent/conversations`,
  `GET /api/admin/social/agent/conversations/[id]`, `POST …/[id]/messages` (SSE),
  `POST …/[id]/continue` (SSE), `POST …/[id]/stop`,
  `POST /api/admin/social/agent/cards/[cardId]/confirm|cancel`,
  `GET|POST|DELETE /api/admin/social/pause`, `GET|POST|DELETE /api/admin/social/direction`.
- Conversations live in Redis for 30 days (`social:agent:conv:{id}`); the browser never sends
  history. Audit rows go to `AdminAuditLog` with `targetType = 'social_agent'`.
