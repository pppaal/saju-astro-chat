# Guide: counselors and prompts

The paid chats, their facts, and every text that Claude writes for a visitor.

## Who decides what

- The code decides which signals count, whether saju and sky agree, and when. Claude only puts it into words. A rule about facts belongs into the data (`src/lib/destiny/counselorContext.ts`, `src/lib/compatibility/compatCounselorContext.ts`), not into the prompt.
- One question is built from: prompt (`src/lib/prompts`) + stable facts (kept 30 days) + facts of today + earlier messages + the question.
- Nothing that changes with the day, the age or the visitor may enter the prompt or the stable block. It would be wrong tomorrow, and the prompt cache of Anthropic would stop working.

## Rules

- Raise `COUNSELOR_CTX_FORMAT_VERSION` when the text of the facts changes, or people get the old text for 30 days. For the couple chat: `COMPAT_TIMING_FORMAT_VERSION`.
- Change Korean and English together. The answer follows the language of the question (`chatReplyLang`).
- Dates for the model are written YYYY-MM-DD. A period runs from its "from" to the next "from".
- In the couple facts nothing important may stand in parentheses: `stripAux` deletes them.
- The first message to Claude is always one of the visitor, or the API refuses.
- Mail addresses, telephone and card numbers in a question are masked before Claude sees them (`src/lib/llm/redactPersonalData.ts`).
- Which model answers is decided only in `src/lib/config/llm-policy.ts`. A new model also needs its name in `src/lib/llm/claude.ts` (`ClaudeModel` and the lists below it).

## How to judge a change

1. `npx vitest run tests/lib/prompts tests/lib/destiny/counselor tests/lib/compatibility tests/counselor-session-regression` (1 minute). The last one looks for exact lines in the source: when it is red, read the reason above the line before you change the test.
2. `npx vitest run tests/accuracy` (1 minute): our dated facts against an independent astronomy library.
3. Read the text that the model gets, for a birth with and without time. `tests/accuracy/lib/contexts.ts` builds both chats' texts on a fixed day.
4. Read real answers. No test sees a wrong tone, a missing "why", or a sentence that sounds like a machine. Compare ten answers before and after, without knowing which is which.

## What already went wrong

- A model was retired: every answer failed and was paid back, for days. Look at the provider's list before you change a model.
- An empty answer stayed in the history and broke every later question.
- "Only astrology" lost its facts, because a filter was tested in one mode. Test saju, astrology and both.
- With an unknown city the counselor counted in the wrong time zone, and "today" was the day of the server.
