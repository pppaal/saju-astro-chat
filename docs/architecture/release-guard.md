---
title: Release guard
tags: [architecture, ops, release]
status: living
---

# Release guard

Every push to `main` becomes a new version of the live site. The release guard looks at each of them like a
visitor does. With its switch on it also keeps a dead version away from visitors, or takes it back.

Files: [`after-release.yml`](../../.github/workflows/after-release.yml),
[`scripts/release-watch/`](../../scripts/release-watch/), [`tests/release-watch/`](../../tests/release-watch/).

## The switch

One repository variable, `RELEASE_GUARD` (GitHub: Settings, Secrets and variables, Actions, Variables).

| Value                         | What happens                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------- |
| missing, `look`, or a mistype | Looks at the live site after every release, writes a mark and, if needed, a message. No key.  |
| `dry`                         | The other jobs run too, say what they would do (`would-promote`, `would-hold`, ...), and stop |
| `on`                          | They do it, if the GitHub environment `site-heal` has its key. Without a key: `no-key`, end   |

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
| `live`                               | yes    | Looks at the live site                                                                |
| `older`, `back`, `live-back`         | –      | Live site dead: may it go back, is the older version healthy, go back, look again     |
| `again`, `forward`, `live-again` ... | –      | Was the newer version really dead? If not, it comes again                             |
| `old-state`                          | –      | After a held or taken back version `main` gets the files back that visitors have      |
| `end`                                | yes    | Writes the mark and at most one sentence                                              |

Releases are looked at one at a time and in order. Nothing is cut off in the middle, and the jobs of an older
release never touch a newer one: `switch` and `back` read what is live before they ask for anything, ask for each
change once, and after an unclear answer read again instead of asking again.

**Going back** needs all of this (`BACK_RULES` in `decide.mjs`), otherwise nothing changes and the owner is called:
the live look was dead twice, the version is live for less than two hours and still the newest, nobody went back in
the last 24 hours, the older version was healthy and is not dead now, and no closed place changed between the two.

**Closed places** are in one file, [`lists.json`](../../scripts/release-watch/lists.json): `neverBack` (a machine may
not take the live version back over such a change) and `neverAlone` (such a change never goes live without a
person). A database step that only adds something, and a new job time in `vercel.json`, do not count.

**The old state on `main`** is one new commit with exactly the files of the live version. The held work stays in the
history: `git revert` that commit, repair, and release again. It is not written when `main` has moved on or when a
file below `prisma/` or `.github/` changed.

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

A message is one fixed sentence (`SENTENCES` in `say.mjs`) below the merged pull request, or below the commit when
there is none. It names the owner once, so the phone rings. From 11 in the evening to 8 in the morning (Korea) the
name is left out, except when the site is dead. A healthy release says nothing.

The run is red, with the word `other-door`, when a commit reached `main` without a pull request or when a repair
branch was merged by hand instead of through its lane.

Logs of this repository are public. Every step prints words from the list in `words.mjs` and nothing else.

## Turning it on

1. **Look.** Nothing to do. It starts with the first release that contains it.
2. **Key.** In GitHub create the environment `site-heal`, limited to the branch `main`, **before** the key exists.
   At the host create a key for this one project, with an end date, and save it there as `VERCEL_ROLLBACK_KEY`.
3. **Dry.** Actions, `after-release`, Run workflow, task `setup-way-in`: creates one pass at the host, so that the
   jobs can open a version's own address. Then set `RELEASE_GUARD` to `dry` and compare its words with reality
   for some releases.
4. **On.** Set `RELEASE_GUARD` to `on`. Then run task `setup-on`: from now on a new version waits for `switch`.
   The run refuses when the variable is not `on`, because then nobody would let versions go live.

The set-up run is the only thing that changes settings of the host, it changes only these two, and it never starts
by itself. It ends with `hold-on` or `hold-off`: that is what is true now.

## Turning it off

In this order:

1. Run task `setup-off`. New versions go live by themselves again, and the pass is gone. Word: `hold-off`.
2. Set `RELEASE_GUARD` to `look`, or delete it.
3. To stop the looking too: Actions, `after-release`, Disable workflow.
4. Delete the key at the host and the environment `site-heal`.

**A version is finished but not live, and it is urgent:** at the host open the project, Deployments, the version,
Promote. The guard does not stand in the way of that. The host's own setting "Auto-assign Custom Production Domains"
is the same switch as step 1.

**When the key has run out** the version stays finished and waits. The run is red, says `key-refused` and sends a
message. Save a new key and start the workflow by hand with that commit.

## Starting it by hand

Actions, `after-release`, Run workflow, or the dispatch of another workflow:

| Input    | Meaning                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| `commit` | A full commit on `main`. Empty: the newest                                                                     |
| `task`   | `look` (also runs the other jobs as the variable says), `setup-way-in`, `setup-on`, `setup-off`                |
| `repair` | `place:fault` in two short Korean words, for a release of the repair lane: a healthy release is then told once |

Running it twice for the same commit is safe: it reads what is live first, and a sentence is never written twice.

## Changing it

- A decision belongs in `decide.mjs`, where it can be tested without a request. A new word belongs in `words.mjs`.
- The key is read in one file, `vercel.mjs`, and is given to single steps. No such job installs a package or opens a
  page in the same step.
- `tests/release-watch/runs.test.ts` runs the real workflow file and the real scripts against a made-up host and a
  made-up GitHub, whole days at a time. Add the case there first.
