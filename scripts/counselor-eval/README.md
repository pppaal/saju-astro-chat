# counselor-eval

Compares versions of the long counselor (`COUNSELOR_VARIANT`: `a`, `a-plus`, `e0`, `e1`, `e2`) on made-up situations.
Every question goes through the real `POST` handlers of both counselors. Only sign-in, database, account name, rate
limit, cache and clock are played. It never reads real records and never runs on a build machine when it costs money.

## Situations

One JSON file per situation, in any folder outside the repository: `id`, `lang`, `mode`, `now`, `route`
(`destiny` with `person` and `destinyPersons`, or `compat` with `pair` and `compatPersons`) and `turns` (`n`, `say`).
A turn with an `answer` is not asked: every version gets that same earlier answer. Made-up people only. A folder named `holdout` is refused.

## Free run

```bash
npx tsx scripts/counselor-eval/cli.ts run --scenarios <folder> --out <folder> --versions a,a-plus,e1
```

Nothing leaves the computer; a short made-up answer comes back. `free.md` holds the size of every block, the time to
prepare the chart and what the same run would cost. `--only '^D0[1-9]$'` takes some of the situations.

What the money lines mean, per version:

- expected: 5,500 output tokens an answer (3,000 to read, 2,500 to think)
- long answers: 8,000 output tokens an answer
- worst: every answer runs to its limit, is refused once, answered again at the dearest price, and continued once

## Paid run from a browser

For a small first comparison, when every situation asks one question. Needs the owner's yes, but no installation and no
key on this computer.

```bash
npx tsx scripts/counselor-eval/cli.ts page --scenarios <folder> --out <folder> --versions a,e0,e1 --seed <word> --max-usd <dollars>
npx tsx scripts/counselor-eval/cli.ts take --out <folder> --versions a,e0,e1 --answers <answers.json>
npx tsx scripts/counselor-eval/cli.ts sheets --scenarios <folder> --out <folder> --versions a,e0,e1 --seed <word>
```

- `page` puts the requests of a free run of the committed code into one file, `send.html`. The owner opens it and types
  the key. Its first button is free: it asks whether the account has the model and counts the real input tokens. The
  second one asks the questions. The key is neither stored nor saved, and the page can reach the AI service only.
- The first question goes alone. The page stops at an answer that does not arrive whole, and before the limit: every
  call is booked at its worst case until its real cost is known. It never continues a cut-off answer by itself.
- `take` turns the saved file into the same records a paid run leaves.
- `sheets` writes two Markdown files per talk: `blind/` with the full answers under letters, `technical/` with the
  versions, models, tokens, times and costs. Use the same seed as for the page, so that the letters agree.

## Paid run on a computer

Needs the owner's yes. The same command with `--paid --max-usd <dollars>` and `ANTHROPIC_API_KEY` in the environment.

- It starts only when the expected cost and the worst case of one more call fit under the limit, and the code is
  committed.
- Before every call the worst it can cost is set aside, afterwards its real cost is booked (`paid/book.jsonl`). So the
  limit cannot be passed. A call whose cost is not known counts at its worst.
- One call per question, one after the other, and a later question carries the version's own earlier answers.
- After a stop the same command goes on where it was. Answered questions are not asked again.

## Blind reading

```bash
npx tsx scripts/counselor-eval/cli.ts pairs --scenarios <folder> --out <folder> --versions a,e1 --compare a:e1 --seed <word>
npx tsx scripts/counselor-eval/cli.ts join --out <folder> --versions a,e1 --choices <choices.json>
```

`pairs` writes `reading/page.html`, which works without a network and names no version. Give the reader only that
folder. `key.json` says which side is which and stays outside. The reader saves `choices.json`; `join` puts it together
with the key and the numbers of the paid run in `reading.md`. Only the better side is asked for; whether both, one or
none of the two is good enough, the single criteria and the faults are open to the reader.

The count "dates not in request" shows where to look. A date inside a range of the tables is right although it is not
written there.
