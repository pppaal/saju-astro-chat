#!/usr/bin/env node
/**
 * Room 1 of the lane: who, where, list, words, size, counters, checks. Reads only, through GitHub's
 * interface; the branch is never checked out here.
 *
 * From the environment: LANE, GITHUB_REPOSITORY, GITHUB_TOKEN, and SHA (after the checks of a pull
 * request) or PULL (by hand).
 */
import { pathToFileURL } from 'node:url'
import { isOldState, judgeChange, OPEN, readNeverAlone } from './check.mjs'
import { github } from './github.mjs'
import { checksSay, countersSay, HOUR, isCommit, isOurs, MINUTE, say } from './rules.mjs'

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** Room 3 waits a few hours at most, so a longer way to go is a no already here. */
export const LONGEST_WAIT = 5 * HOUR

/**
 * @returns {Promise<{ word: string, number?: number, sha?: string, base?: string, runs?: number[] }>}
 *   `yes` and `old-state` let it go on, `again` asks for a second run of the failed checks.
 */
export async function judge({
  hub,
  sha,
  number,
  neverAlone,
  since = OPEN.since,
  clock = Date.now,
  wait = pause,
  longest = 90 * MINUTE,
}) {
  const pull = await hub.pullOf({ sha, number })
  if (!pull || (sha && pull.head?.sha !== sha)) return { word: 'no-pull' }
  if (!isOurs(pull)) return { word: 'not-ours' }
  const head = pull.head.sha
  const base = await hub.mainHead()
  if (!(await hub.isOnNewest(base, head))) return { word: 'not-newest' }

  const [before, after, mark] = [await hub.files(base), await hub.files(head), await hub.mark(base)]
  let oldState = false
  if (mark === 'held' || mark === 'went-back') {
    const healthy = await hub.lastHealthy(base)
    oldState =
      healthy !== null &&
      isOldState({
        before,
        after,
        healthyTree: await hub.treeOf(healthy),
        headTree: await hub.treeOf(head),
      })
    if (!oldState) return { word: 'not-healthy' }
  }
  if (!oldState) {
    const change = await judgeChange({ before, after, read: (one) => hub.read(one), neverAlone })
    if (!change.ok) return { word: 'not-small' }
    const now = clock()
    const counters = countersSay({
      now,
      since,
      releases: await hub.releases({ main: base, since, now }),
      files: [...change.source, ...change.tests],
      pages: null,
    })
    if (counters.word !== 'yes' && !(counters.wait > 0 && counters.wait <= LONGEST_WAIT))
      return { word: counters.word }
  }

  const go = { number: pull.number, sha: head, base }
  for (const started = clock(); ; ) {
    const runs = await hub.runs(head)
    const jobs = new Map()
    for (const run of runs) if (run.status === 'completed') jobs.set(run.id, await hub.jobs(run.id))
    const checks = checksSay(runs, head, (id) => jobs.get(id))
    if (checks.word === 'yes') return { word: oldState ? 'old-state' : 'yes', ...go }
    if (checks.word === 'again') return { word: 'again', ...go, runs: checks.runs }
    if (checks.word !== 'wait') return { word: checks.word }
    if (clock() - started >= longest) return { word: 'checks-late' }
    await wait(MINUTE)
  }
}

/** `off` unless the repository says otherwise, letter by letter. */
export const modeOf = (value) => (value === 'dry' || value === 'on' ? value : 'off')

async function main() {
  const { SHA, PULL } = process.env
  const number = /^[1-9]\d{0,6}$/.test(PULL ?? '') ? Number(PULL) : undefined
  const sha = isCommit(SHA) ? SHA : undefined
  if (modeOf(process.env.LANE) === 'off' || (number === undefined) === (sha === undefined))
    return say('no-pull')
  const verdict = await judge({
    hub: github({ repo: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN }),
    sha,
    number,
    neverAlone: readNeverAlone(),
  })
  const extra = {}
  if (verdict.sha)
    Object.assign(extra, {
      pull: verdict.number,
      sha: verdict.sha,
      base: verdict.base,
      ...(verdict.runs ? { runs: verdict.runs.join(',') } : {}),
    })
  return say(verdict.word, { extra })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch(() => {
    say('unreadable')
    process.exitCode = 1
  })
