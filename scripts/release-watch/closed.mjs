// The closed places of lists.json and the one question this folder asks with them: may the live site go
// back from a newer version to an older one? Reads git objects only, never the files on disk.
//
//   node scripts/release-watch/closed.mjs   asked for COMMIT, after the live look found it dead
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mayGoBack, mayPractise } from './decide.mjs'
import { github } from './github.mjs'
import { hand, isCommit, start, tell } from './words.mjs'

const LISTS = JSON.parse(readFileSync(new URL('./lists.json', import.meta.url), 'utf8'))
const NEVER_BACK = LISTS.neverBack.map((line) => new RegExp(line, 'i'))

// None of these reaches a visitor, so going back changes nothing there.
const NOT_SERVED =
  /^(docs|tests|e2e|scripts|\.github|\.claude|public|artifacts)\/|\.(md|test\.tsx?|spec\.ts)$/

export const neverBack = (file) => !NOT_SERVED.test(file) && NEVER_BACK.some((p) => p.test(file))

/** The parts of a list, cut at the commas outside brackets. */
function parts(text) {
  const out = ['']
  let depth = 0
  for (const sign of text) {
    if (sign === '(') depth += 1
    if (sign === ')') depth -= 1
    if (sign === ',' && depth === 0) out.push('')
    else out[out.length - 1] += sign
  }
  return out.map((part) => part.trim())
}

/**
 * True when a database step only adds tables or columns. The older version does not know them, so it
 * runs on. Everything this does not understand counts as a change.
 */
export function addsOnly(sql) {
  const steps = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[^]*?\*\//g, '')
    .split(';')
    .map((step) => step.trim())
    .filter(Boolean)
  return steps.every((step) => {
    if (/^CREATE\s+(TABLE|INDEX|TYPE|EXTENSION)\b/i.test(step)) return true
    const table = /^ALTER\s+TABLE\s+(IF\s+EXISTS\s+)?(ONLY\s+)?\S+\s+/i
    if (!table.test(step)) return false
    return parts(step.replace(table, '')).every(
      (part) =>
        /^ENABLE\s+ROW\s+LEVEL\s+SECURITY$/i.test(part) ||
        (/^ADD\s+COLUMN\b/i.test(part) && (!/NOT\s+NULL/i.test(part) || /\bDEFAULT\b/i.test(part)))
    )
  })
}

const gitIn =
  (folder) =>
  (...args) =>
    execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'ignore'],
    })

/** The timetable of a version as a set, and every other host setting as one text. */
function hostSettings(git, version) {
  const { crons = [], ...rest } = JSON.parse(git('show', `${version}:vercel.json`))
  return {
    jobs: new Set(crons.map((job) => `${job.path} ${job.schedule}`)),
    rest: JSON.stringify(rest),
  }
}

/**
 * Why the live site may not go back from `newer` to `older`. An empty list means it may. The reasons are
 * for tests and for a person at the keyboard; no job ever prints them.
 */
export function whyNotBack(git, older, newer) {
  const why = []
  const [before, after] = [hostSettings(git, older), hostSettings(git, newer)]
  // Jobs the newer version added simply stop. A changed or removed time blocks.
  if (before.rest !== after.rest || [...before.jobs].some((job) => !after.jobs.has(job))) {
    why.push('job times')
  }
  const changed = git('diff', '--name-status', '--no-renames', '-z', older, newer).split('\0')
  for (let i = 0; i + 1 < changed.length; i += 2) {
    const [state, file] = [changed[i], changed[i + 1]]
    if (/^prisma\/migrations\/.*\.sql$/.test(file)) {
      if (state !== 'A' || !addsOnly(git('show', `${newer}:${file}`))) why.push(file)
    } else if (!file.startsWith('prisma/') && neverBack(file)) {
      why.push(file)
    }
  }
  return why
}

const LOOK_BACK = 30

/** The version visitors had before this one, with its mark. Held and taken back ones were not it. */
async function versionBefore(gh, line) {
  for (const commit of line) {
    const mark = (await gh.mark(commit))?.word ?? null
    if (mark === 'held' || mark === 'went-back') continue
    if ((await gh.release(commit)).state === 'ready') return { commit, mark }
  }
  return null
}

/** Everything the rules of decide.mjs want to know, except how the older version is right now. */
export async function collect({ gh, git, commit, main, live, since, now = Date.now() }) {
  const line = (...range) =>
    git('rev-list', '--first-parent', `--max-count=${LOOK_BACK}`, ...range)
      .split('\n')
      .filter(Boolean)
  const before = line(`${commit}^`)
  const older = await versionBefore(gh, before)
  const later = await Promise.all(line(`${commit}..${main}`).map((one) => gh.mark(one)))
  const wentBackAt = (await Promise.all([commit, ...before].map((one) => gh.wentBack(one)))).flat()
  return {
    live,
    liveFor: now - since,
    // A later version that waits for its turn has no mark. One that was looked at has.
    newest: later.every((mark) => mark === null),
    wentBackAt,
    now,
    older: older?.commit ?? null,
    olderMark: older?.mark ?? null,
    closed: older ? whyNotBack(git, older.commit, commit) : null,
  }
}

/** For the practice: the version before this healthy one, when a machine may go back to it. Else null. */
export async function healthyBefore(gh, commit, git = gitIn(process.cwd())) {
  const facts = await collect({ gh, git, commit, main: 'refs/remotes/origin/main', since: 0 })
  const ready = (await gh.mark(commit))?.word === 'healthy' && mayPractise(facts)
  return ready ? facts.older : null
}

start(import.meta.url, async () => {
  const { COMMIT: commit, LIVE: live, SINCE: since } = process.env
  if (!isCommit(commit)) throw new Error('no commit')
  const facts = await collect({
    gh: github(),
    git: gitIn(process.cwd()),
    commit,
    main: 'refs/remotes/origin/main',
    live,
    since: Number(since) || 0,
  })
  // The older version is looked at in the next step, and the job that goes back asks for that word again.
  const word = mayGoBack({ ...facts, olderNow: 'could-not-look' })
  if (word === 'may-go-back') hand('older', facts.older)
  tell(word)
  return 0
})
