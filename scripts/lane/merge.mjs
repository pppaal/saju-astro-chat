#!/usr/bin/env node
/**
 * Room 3 of the lane: waits for a good hour, asks everything again and releases exactly the commit
 * that was judged and proven. No line of the branch runs here, and no package is installed.
 *
 * From the environment: LANE, GITHUB_REPOSITORY, GITHUB_TOKEN, PULL, SHA, BASE, JUDGED (`yes` or
 * `old-state`), and from the proof PAGES and KINDS as numbers.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { doorIsOpen, github } from './github.mjs'
import {
  checksSay,
  commitWords,
  countersSay,
  HOUR,
  isCommit,
  isOpenHour,
  isOurs,
  MINUTE,
  PAGES,
  readKinds,
  readPages,
  repairWords,
  say,
  untilOpenHour,
} from './rules.mjs'

const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const AFTER_RELEASE = '/actions/workflows/after-release.yml/dispatches'

/**
 * @param {object} input
 * @param {boolean} input.dry   asks and waits like the real one, and stops before the release
 * @param {number[]} input.pages   where the repaired fault was, [] for an old state
 * @returns {Promise<{ word: string, commit?: string }>}
 */
export async function release({
  hub,
  door,
  dry,
  number,
  sha,
  base,
  pages,
  kinds,
  oldState = false,
  since,
  clock = Date.now,
  wait = pause,
  longest = 5 * HOUR,
}) {
  const started = clock()
  const left = () => longest - (clock() - started)
  const tree = await hub.treeOf(sha)
  const files = oldState ? [] : await hub.changedFiles(base, sha)

  /** Everything that can have changed since the judgement. `wait` is set when only time is missing. */
  const ask = async () => {
    const pull = await hub.pullOf({ number })
    if (!pull || !isOurs(pull) || pull.head.sha !== sha) return { word: 'moved' }
    if ((await hub.mainHead()) !== base) return { word: 'moved' }
    const runs = await hub.runs(sha)
    const jobs = new Map()
    for (const run of runs) if (run.status === 'completed') jobs.set(run.id, await hub.jobs(run.id))
    if (checksSay(runs, sha, (id) => jobs.get(id)).word !== 'yes') return { word: 'checks-red' }

    const mark = await hub.mark(base)
    if (oldState) {
      if (mark !== 'held' && mark !== 'went-back') return { word: 'moved' }
    } else {
      // Somebody is still looking at the newest version: a few minutes more.
      if (mark === null) return { word: 'not-healthy', wait: 5 * MINUTE }
      if (mark !== 'healthy') return { word: 'not-healthy' }
      const now = clock()
      const releases = await hub.releases({ main: base, since, now })
      const counters = countersSay({ now, since, releases, files, pages })
      if (counters.word !== 'yes') return counters
      if (!isOpenHour(new Date(now)))
        return { word: 'too-late', wait: untilOpenHour(new Date(now)) }
    }
    if (!(await door(oldState ? ['/'] : pages.map((page) => PAGES[page].path))))
      return { word: 'door-closed' }
    return { word: 'yes' }
  }

  for (;;) {
    const answer = await ask()
    if (answer.word === 'yes') break
    if (!(answer.wait > 0)) return { word: answer.word }
    // Not only the wait itself: the hour after it has to be a good one too.
    const then = new Date(clock() + answer.wait)
    const whole = answer.wait + (oldState ? 0 : untilOpenHour(then))
    if (whole > left()) return { word: answer.word === 'not-healthy' ? 'not-healthy' : 'too-late' }
    await wait(whole)
  }
  if (dry) return { word: 'would-release' }

  const { title, text } = commitWords({ number, sha, pages, kinds, oldState })
  const merged = await hub.ask('PUT', `/pulls/${number}/merge`, {
    sha,
    merge_method: 'squash',
    commit_title: title,
    commit_message: text,
  })
  let commit = merged.body?.merged === true ? merged.body.sha : undefined
  if (!commit) {
    // No answer is not the same as a refusal: look, and never ask a second time.
    const pull = merged.status === 0 ? await hub.pullOf({ number }) : null
    if (pull?.merged !== true) return { word: 'moved' }
    commit = pull.merge_commit_sha
  }
  if (!isCommit(commit)) return { word: 'unwatched' }

  const inputs = { commit, ...(oldState ? {} : { repair: repairWords({ pages, kinds }) }) }
  let watched = false
  for (let at = 1; at <= 3 && !watched; at++) {
    watched = !(await hub.ask('POST', AFTER_RELEASE, { ref: 'main', inputs })).failed
    if (!watched && at < 3) await wait(10_000)
  }
  if (!watched) return { word: 'unwatched', commit }
  const now = await hub.get(`/git/commits/${commit}`)
  const exact = now.tree?.sha === tree && now.parents?.length === 1 && now.parents[0].sha === base
  return { word: exact ? 'released' : 'mixed', commit }
}

async function main() {
  const { LANE, PULL = '', SHA, BASE, JUDGED } = process.env
  const pages = JUDGED === 'old-state' ? [] : readPages(process.env.PAGES)
  const kinds = JUDGED === 'old-state' ? [] : readKinds(process.env.KINDS)
  if (
    !['dry', 'on'].includes(LANE) ||
    !['yes', 'old-state'].includes(JUDGED) ||
    !/^[1-9]\d{0,6}$/.test(PULL) ||
    !isCommit(SHA) ||
    !isCommit(BASE) ||
    !pages ||
    !kinds
  )
    return say('unreadable')
  const { word } = await release({
    hub: github({ repo: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN }),
    door: (list) => doorIsOpen(list),
    dry: LANE !== 'on',
    number: Number(PULL),
    sha: SHA,
    base: BASE,
    pages,
    kinds,
    oldState: JUDGED === 'old-state',
    since: JSON.parse(readFileSync(new URL('./open.json', import.meta.url), 'utf8')).since,
  })
  // Released and something about it is not as it should be: the run is red, so that somebody looks.
  if (word === 'mixed' || word === 'unwatched') process.exitCode = 1
  return say(word)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch(() => {
    say('unreadable')
    process.exitCode = 1
  })
