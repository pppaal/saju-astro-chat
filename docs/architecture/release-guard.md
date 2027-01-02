---
title: Release guard
tags: [architecture, ops, release]
status: living
---

# Release guard

Every push to `main` becomes a new version of the live site. Two things stand around that step, each with a switch
of its own:

- **The watch** looks at every new version like a visitor does. With its switch on it also keeps a dead version away
  from visitors, or takes it back. Most of this page is about it.
- **The lane** lets a small repair of something visible go live without being asked for. It is off. See
  [Lane](#lane).

Files of the watch: [`after-release.yml`](../../.github/workflows/after-release.yml),
[`scripts/release-watch/`](../../scripts/release-watch/), [`tests/release-watch/`](../../tests/release-watch/).

## The switch

One repository variable, `RELEASE_GUARD` (GitHub: Settings, Secrets and variables, Actions, Variables).

| Value                         | What happens                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------- |
| missing, `look`, or a mistype | Looks at the live site after every release, writes a mark and, if needed, a message. No key.  |
| `dry`                         | The other jobs run too, say what they would do (`would-promote`, `would-hold`, ...), and stop |
| `on`                          | They do it, if the GitHub environment `site-heal` has its key. Without a key: `no-key`, end   |

A run reads the variable once, at its start, and keeps that answer to its end.

## What one look is

1. **Plain look** (`look.mjs`, `page.mjs`). Asks for eight pages and for the self-check of the calculation.
   A page is fine when it answers 200, is complete, and each of its scripts carries the permission the page's
   own rules ask for.
2. **Browser look** (`walk.mjs`, `chrome.mjs`). Opens four pages on a phone screen in the Chrome that is
   already on the machine and presses the menu button. It never signs in, pays, asks the AI or writes:
   everything that is not reading, everything outside our own site and the visitor counter is stopped.

Every look reads from the page which version it saw. Another version, or none, is never healthy or dead.

- `healthy` or `dead` needs the same answer twice, two minutes apart. Dead means: three of eight pages and two of
  four buttons, or the calculation. One of the two looks alone is enough to hold a version, never to take one
  back.
- Everything in between, the host's guard and a page we could not see are `could-not-look`. It is tried again for
  half an hour and then told as "not checked".

The same look runs on every pull request against the finished build, in `e2e-browser.yml`. **When you change the
site's header, its menu button or the address of one of the eight pages, that step turns red: bring `walk.mjs` or
`look.mjs` along in the same pull request.** By hand, against any build on your machine:

```bash
node scripts/release-watch/look.mjs pages http://localhost:3000
```

## What happens after a push

| Job                                  | `look` | `dry` / `on`                                                                          |
| ------------------------------------ | ------ | ------------------------------------------------------------------------------------- |
| `arrive`                             | yes    | Waits until the host has the new version. It did not come: one message                |
| `own`                                | –      | Looks at the version's own address before visitors get it                             |
| `switch`                             | –      | Healthy: goes live. Dead, and dead again ten minutes later: held. Not seen: goes live |
| `live`                               | yes    | Looks at the live site, also after a held version that changed the database           |
| `older`, `back`, `live-back`         | –      | Live site dead: may it go back, is the older version healthy, go back, look again     |
| `again`, `forward`, `live-again` ... | –      | Was the newer version really dead? If not, it comes again                             |
| `old-state`                          | –      | After a held or taken back version: may `main` get the files back that visitors have? |
| `end`                                | yes    | Writes the mark and at most one sentence                                              |

Releases are looked at one at a time and in order. Nothing is cut off in the middle, and the jobs of an older
release never touch a newer one: `switch` and `back` read what is live before they ask for anything, ask for each
change once, and after an unclear answer read again instead of asking again.

**Going back** needs all of this (`BACK_RULES` in `decide.mjs`), otherwise nothing changes and the owner is called:
the live look was dead twice, the version is live for less than two hours and still the newest, nobody went back in
the last 24 hours, the older version was healthy and is not dead now, and no closed place changed between the two.
The two hours count from the moment the run put the version live, or else from the moment the host finished it.

**Closed places** are in one file, [`lists.json`](../../scripts/release-watch/lists.json): `neverBack` (a machine may
not take the live version back over such a change) and `neverAlone` (such a change never goes live without a
person; everything in `neverBack` counts there too). A database step that only adds something, and a new job time in `vercel.json`, do not count.

**The old state on `main`** is one new commit with exactly the files of the live version. The held work stays in the
history: `git revert` that commit, repair, and release again. It is written only when the held version is the one
change between the live version and `main`, and never when a file below `prisma/` or `.github/` changed. When it is
not written, the message says that a repair comes before the next release.

**A version that changed the database** is special, because the build changes the database before anybody looks. When
it is held or did not arrive, the version visitors have is looked at, and "all is well" is said only after that.

**The same commit built again** (Redeploy at the host, for example after a changed setting) starts no run. While new
versions wait for `switch`, such a build waits too: start the workflow by hand, or promote the build at the host.

## Marks and messages

Each release carries one commit status `release-watch` with one word:

| Mark          | Meaning                                                             |
| ------------- | ------------------------------------------------------------------- |
| `healthy`     | Seen twice, all well                                                |
| `held`        | Visitors never got it                                               |
| `went-back`   | It was live and was taken back. It does not go live again by itself |
| `not-checked` | Could not be seen, did not arrive, or a newer version came first    |
| `false-alarm` | Looked dead once, was healthy after all, is live                    |
| no mark       | Nobody has said that it is healthy; the run is red                  |

`not-checked` never replaces `healthy` or `false-alarm`, so an old run that is started again spoils nothing.

A message is one fixed sentence (`SENTENCES` in `say.mjs`) below the merged pull request, or below the commit when
there is none. It names the owner once, so the phone rings. From 11 in the evening to 8 in the morning (Korea) the
name is left out, except when the site is dead. A healthy release says nothing.

When a commit reached `main` without a pull request, or a repair branch in another way than through its lane, the run
is red with the word `other-door`, and the message asks to look who released it.

Logs of this repository are public. Every step prints words from the list in `words.mjs` and nothing else.

## Turning it on

1. **Look.** Nothing to do. It starts with the first release that contains it.
2. **Key.** In GitHub create the environment `site-heal`, limited to the branch `main`, **before** the key exists.
   At the host create a key for this one project, with an end date, and save it there as `VERCEL_ROLLBACK_KEY`.
3. **Dry.** Actions, `after-release`, Run workflow, task `setup-way-in`: creates one pass at the host, so that the
   jobs can open a version's own address. Then set `RELEASE_GUARD` to `dry` and compare its words with reality
   for some releases.
4. **Practice.** At a quiet hour, while the newest two versions are healthy, run task `setup-practice`. The older one
   goes live and, a moment later, the newer one again. Right words: `went-back`, `promoted`, `done`. It writes no mark
   and leaves `main` alone. `closed-place` means that these two do not fit: wait for the next release. The run ended
   after `went-back`: start it once more, then it only goes forward.
5. **On.** Set `RELEASE_GUARD` to `on`. Then run task `setup-on`: from now on a new version waits for `switch`.
   The run refuses when the variable is not `on`, because then nobody would let versions go live. Release something
   small next and watch it: `own`, `switch` and `live` say `healthy`, `promoted`, `healthy`.

The set-up run is the only thing that changes settings of the host, it changes only these two, and it never starts
by itself. It ends with `hold-on` or `hold-off`: that is what is true now.

## Turning it off

In this order:

1. Run task `setup-off`. New versions go live by themselves again, and the pass is gone. Word: `hold-off`.
2. Set `RELEASE_GUARD` to `look`, or delete it. Done before step 1, new versions wait and nobody lets them go: every
   run is then red and its message names `setup-off`.
3. To stop the looking too: Actions, `after-release`, Disable workflow.
4. Delete the key at the host and the environment `site-heal`.

**A version is finished but not live, and it is urgent:** at the host open the project, Deployments, the version,
Promote. The guard does not stand in the way of that. The host's own setting "Auto-assign Custom Production Domains"
is the same switch as step 1.

**When the key has run out** the version stays finished and waits. The run is red, says `key-refused` and sends a
message. Save a new key and start the workflow by hand with that commit.

## Starting it by hand

Actions, `after-release`, Run workflow, or the dispatch of another workflow:

| Input    | Meaning                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| `commit` | A full commit on `main`. Empty: the newest                                                                        |
| `task`   | `look` (also runs the other jobs as the variable says), `setup-way-in`, `setup-practice`, `setup-on`, `setup-off` |
| `repair` | `place:fault` in two short Korean words, for a release of the repair lane: a healthy release is then told once    |

Running it twice for the same commit is safe: it reads what is live first, and a sentence is never written twice.
Use "Run workflow", not "Re-run failed jobs": that one keeps the answers of the first time, so the jobs that move the
live site or `main` leave everything as it is.

## Changing it

- A decision belongs in `decide.mjs`, where it can be tested without a request. A new word belongs in `words.mjs`.
- The key is read in one file, `vercel.mjs`, and is given to single steps. No such job installs a package or opens a
  page in the same step.
- `tests/release-watch/runs.test.ts` runs the real workflow file and the real scripts against a made-up host and a
  made-up GitHub, whole days at a time. Add the case there first.

## Lane

A small repair of something visible can go live without being asked for: a button that does not react, text that is
cut off or covered, something outside the screen, a broken link between our own pages, a script error of our own.
Everything else waits for a person. Every doubt is a no, and a no changes nothing: the pull request stays open.

Files: [`lane.yml`](../../.github/workflows/lane.yml), [`scripts/lane/`](../../scripts/lane/),
[`tests/lane/`](../../tests/lane/). It starts by itself after the checks of a pull request whose branch is called
`claude/repair-...`, or by hand with the number of the pull request.

### The switch

One repository variable, `LANE`.

| Value                        | What happens                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------- |
| missing, `off`, or a mistype | Nothing starts                                                                |
| `dry`                        | Judges, proves, waits for the hour, and says `would-release`. Changes nothing |
| `on`                         | The same, and then it releases. At most one release in 24 hours               |

To stop a run that is already waiting: close the door (the stop button on the sales page of the admin area), or
cancel the run. `LANE` is read when a room starts.

### Three rooms

| Room | Job             | May                                         | Does                                                           |
| ---- | --------------- | ------------------------------------------- | -------------------------------------------------------------- |
| 1    | `judge`         | read                                        | Who, which files, which words, how much, how often, checks     |
| 2    | `prove`         | nothing, and has no key                     | Builds `main` and the repair and compares them                 |
| 3    | `release`       | write, but never touches code of the branch | Waits for the hour, asks everything again, releases one commit |
| 3    | `would-release` | read                                        | The same in `dry`, and stops before the release                |

`again` gives a check that failed once a second run and starts the lane again.

**Room 1** (`judge.mjs`, `check.mjs`) reads the files through GitHub and never checks the branch out. The places that
are open, and how big a repair may be, are in [`open.json`](../../scripts/lane/open.json). Everything in
[`lists.json`](../../scripts/release-watch/lists.json) is closed in any case; a test fails when an open place is on it.
Closed inside an open folder are all hooks, every file that knows who is signed in, who has credits or who is under
age, and every file with a way to ask, sign in or pay that is there only sometimes. The branch must stand on the newest
`main`. After a version that was held or taken back nothing goes through: the watch puts that right, or a person.

**Room 2** (`prove.mjs`) runs each side as a user of its own with an empty environment, so neither can change the
other one or the program that compares them. It ends at the first step that is not clear:

1. All tests of `main` are green with the repaired code.
2. The new test fails on `main` with a failed expectation, twice, and passes on the repair, twice. A repair of styles
   only needs no new test.
3. Both sides are made anew, so nothing a test wrote is left, and built. Each is walked twice on a small phone, a
   phone and a computer (`walk.mjs`): every page of `open.json`, every button pressed once in a fresh tab. The fault
   is there on `main` and gone on the repair, no other fault came, nothing is missing, and no other page looks
   different by a single point.
4. Every way to asking, signing in or paying (`ways.mjs`) has the same words, target, place, size, contrast and next
   step as before.

**Room 3** (`merge.mjs`) waits for 06:00 to 08:20 or 10:45 to 12:00 UTC, asks the door (`/api/release-door`), the
mark of the newest release (it must be `healthy`) and the counters again, and merges exactly the commit that was judged, or nothing. Then it starts
`after-release` for it, because a merge by a job starts no other workflow.

**Counters**, all read from the history of `main` and its marks: one release of the lane in 24 hours, the same file
at most twice in 14 days, one visible change per page in 28 days. After two releases of the lane that were held or taken back
within 30 days it says `owner-first`, until the date `since` in `open.json` is moved.

### The words

Each room prints one word from the list `WORDS` in `rules.mjs`, where each is explained. The reasons are not in the
public log. On your own computer the same programs say them in full:

```bash
node scripts/lane/check.mjs origin/main HEAD           # is this change small enough, and why not
node scripts/lane/walk.mjs http://localhost:3000       # what is broken on a build of yours
node scripts/lane/walk.mjs --live --only=/calendar     # the same on the live site; reads and presses only
node scripts/lane/ways.mjs before.json after.json      # two walks saved with --out=
```

The walk never signs in, pays, asks the AI or writes. It reads a page only when nothing is on its way and nothing
changes any more, and chance gives the same numbers every time, so two walks over the same build see the same.
`--only=` takes pages from `open.json`, `--shots=` a folder for pictures. It ends with 0 (nothing broken), 1 (something broken) or 2 (could not look).

### Changing it

- A new page goes to the end of `pages` in `open.json`, because the rooms hand pages on as numbers. Pages with
  `onlyLook` are compared but never repaired here.
- A new kind of change is first a case in `tests/lane/check.test.ts` that says no. The made-up day in
  `tests/lane/rooms.test.ts` must still end with one release.
- The lane cannot change itself: its own files are closed to it.
