# Guide: social posts

Threads and Instagram run by themselves, for a public audience, with real money and a real account. Read `docs/social/GROWTH_MONTH.md` first: settings and times.

## One day (times in UTC, the day is New York's)

08:35 to 10:35 five runs write and judge drafts; 12:05 to 03:05 nine runs post the best one each; eight runs read comments; 22:30 numbers; Monday and Thursday a short playbook.

## Rules

- A post goes out only through `publishAndRecord` in `src/lib/social/publish/index.ts`: lock, look for the mark, post, write the mark. Stories (`src/lib/social/stories.ts`) and answers (`src/lib/social/replies/runReplies.ts`, `src/lib/social/selfLinkReply.ts`) have their own lock and ask for the pause themselves.
- When Meta answers with an error at the last step, nobody knows whether the post is out. Never try again by itself.
- Facts come from the engine, the subject from the date. Claude invents nothing and chooses nothing.
- An answer of a judge or a safety check that cannot be read means "no".
- A comment about self-harm is never answered by the bot. It alerts the owner, without the text of the comment.
- Every call to Claude goes through `src/lib/social/llm.ts`: it books the money first. No Redis means no call.
- Never delete or move an entry in `CALENDAR_ANGLES`: its position is its id. Mark it `retired: true`.

## Changing words

1. Add sentences that must pass and sentences that must be stopped to `tests/lib/social/copySafety.golden.test.ts`.
2. Then change the rule in `src/lib/social/publicTextRules.ts`. Rules that were too wide left whole days without a post.

## Empty is not always broken

A subject comes back after 3 days at the earliest, a similar text after 7. "No post" can be right: look at the state panel in /admin/social before you repair anything.

## Dates that end

- `src/lib/social/holidays.ts` knows the Lunar New Year for 2027 and 2028 only.
- The 2027 series in `src/lib/social/series.ts` ends on 6 February 2027.
- The logins for Threads and Instagram die after 60 days without renewal (Monday jobs).

## Check

- The part you changed, see docs/CODE_MAP.md. All together: `npx vitest run tests/lib/social tests/app/api/social tests/app/api/cron` (5 minutes).
- Pictures: start the server and open /api/social/card. A test cannot see an ugly line break.
- Times: `src/lib/social/schedule.ts` and `vercel.json` must say the same (tests/config/vercelCrons.test.ts).
