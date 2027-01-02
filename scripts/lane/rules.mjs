/**
 * The lane's rules about who, when and how often. Nothing here reads anything: every function gets
 * what was read and answers with one fixed word. `yes` is the only word that lets a change go on.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))

/** The only things the lane ever prints or hands on. Logs are public: no page, no file, no reason. */
export const WORDS = new Set([
  'yes',
  'old-state',
  'again',
  'released',
  'would-release',
  'no-pull', // no open pull request with this commit
  'not-ours', // stranger, fork, draft, other branch name, other target
  'not-newest', // main has moved on since the branch was made
  'not-small', // the rules about the change itself say no
  'checks-red',
  'checks-late',
  'not-healthy', // the newest version on main is not marked healthy
  'too-often', // one of the counters
  'owner-first', // two lane releases went wrong, the owner has to look
  'door-closed',
  'too-late', // no window left that is near enough to wait for
  'not-proven',
  'moved', // something changed between the judgement and the release
  'mixed', // released, but main is not exactly what was judged
  'unwatched', // released, but nobody could be asked to look at it
  'unreadable',
])

/** Prints one fixed word and hands it to the next job. Anything else becomes `unreadable`. */
export function say(word, { out = process.env.GITHUB_OUTPUT, extra = {} } = {}) {
  const safe = WORDS.has(word) ? word : 'unreadable'
  console.log(`lane: ${safe}`)
  if (out) {
    const lines = [`word=${safe}`]
    for (const [name, value] of Object.entries(extra))
      if (/^[a-z]{1,12}$/.test(name) && /^[0-9a-f,]{1,200}$/.test(String(value)))
        lines.push(`${name}=${value}`)
    appendFileSync(out, `${lines.join('\n')}\n`)
  }
  return safe
}

export const isCommit = (value) => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value)

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

// ── Who ─────────────────────────────────────────────────────────────────────

const BRANCH = /^claude\/repair-[a-z0-9][a-z0-9-]{0,80}$/

/** One of our own repair branches, opened by the owner of this repository. Its title is never read. */
export function isOurs(pull) {
  const [base, head, user] = [pull?.base, pull?.head, pull?.user]
  return (
    pull?.state === 'open' &&
    pull.draft === false &&
    Number.isInteger(pull.number) &&
    base?.ref === 'main' &&
    Number.isInteger(base?.repo?.id) &&
    head?.repo?.id === base.repo.id &&
    head.repo.fork === false &&
    typeof head.ref === 'string' &&
    BRANCH.test(head.ref) &&
    isCommit(head.sha) &&
    Number.isInteger(user?.id) &&
    user.id === base.repo.owner?.id &&
    user.type === 'User'
  )
}

// ── When ────────────────────────────────────────────────────────────────────

/** Minutes of the day in UTC, between our own jobs: from, to. */
const WINDOWS = [
  [6 * 60, 8 * 60 + 20],
  [10 * 60 + 45, 12 * 60],
]

const minuteOf = (now) => now.getUTCHours() * 60 + now.getUTCMinutes()

export const isOpenHour = (now) =>
  WINDOWS.some(([from, to]) => minuteOf(now) >= from && minuteOf(now) < to)

/** How long until the window is open, 0 when it is. */
export function untilOpenHour(now) {
  if (isOpenHour(now)) return 0
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const starts = [0, 1].flatMap((day) =>
    WINDOWS.map(([from]) => midnight + day * DAY + from * MINUTE)
  )
  return Math.min(...starts.filter((at) => at > now.getTime())) - now.getTime()
}

// ── The checks of the pull request ──────────────────────────────────────────

const NEEDED = ['pr-checks.yml', 'ci.yml', 'e2e-browser.yml', 'security.yml']
const IF_IT_RAN = ['accessibility.yml']

/**
 * The checks of exactly this commit, found by the path of their file.
 *
 * @param {object[]} runs   every run of this commit
 * @param {(id: number) => object[]|undefined} jobsOf   the jobs of a finished run
 * @returns {{ word: 'yes'|'wait'|'again'|'checks-red', runs: number[] }}
 */
export function checksSay(runs, sha, jobsOf) {
  const red = []
  let wait = false
  for (const name of [...NEEDED, ...IF_IT_RAN]) {
    const own = runs
      .filter(
        (run) =>
          run.path === `.github/workflows/${name}` &&
          run.event === 'pull_request' &&
          run.head_sha === sha
      )
      .sort((a, b) => b.id - a.id)
    const [newest] = own
    if (!newest) {
      if (NEEDED.includes(name)) wait = true
      continue
    }
    if (newest.status !== 'completed') {
      wait = true
      continue
    }
    const jobs = jobsOf(newest.id)
    const green =
      newest.conclusion === 'success' &&
      Array.isArray(jobs) &&
      jobs.length > 0 &&
      jobs.every((job) => job.status === 'completed' && job.conclusion === 'success')
    if (green) continue
    // Once more is only for a check that ran and failed, not for one that somebody stopped.
    const mayRunAgain = newest.conclusion === 'failure' && newest.run_attempt === 1
    if (!mayRunAgain) return { word: 'checks-red', runs: [] }
    red.push(newest.id)
  }
  // All of them first: a second failure elsewhere must not cost another round.
  if (wait) return { word: 'wait', runs: [] }
  return red.length ? { word: 'again', runs: red } : { word: 'yes', runs: [] }
}

// ── Marks ───────────────────────────────────────────────────────────────────

export const MARKS = new Set(['healthy', 'held', 'went-back', 'not-checked', 'false-alarm'])

/** The mark of a version, newest first as GitHub sends them. Only our own workflow may set it. */
export function markOf(statuses) {
  if (!Array.isArray(statuses)) return null
  const own = statuses
    .filter(
      (one) =>
        one?.context === 'release-watch' &&
        one.creator?.login === 'github-actions[bot]' &&
        one.creator?.type === 'Bot'
    )
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)
  const word = own[0]?.description
  return MARKS.has(word) ? word : null
}

// ── How often ───────────────────────────────────────────────────────────────

/**
 * @typedef {{ sha: string, at: number, files: string[], pages: number[], mark: string|null,
 *   lane: boolean, oldState: boolean }} Release   `lane` is false for a repair somebody else released
 *
 * One lane release in 24 hours, the same file at most twice in 14 days, one change per page in 28
 * days, and after two that went wrong within 30 days nothing more until the owner raises `since`.
 *
 * @param {{ now: number, since: string, releases: Release[], files: string[], pages: number[]|null }} input
 *   `pages` is null before the proof has named them.
 * @returns {{ word: 'yes'|'too-often'|'owner-first', wait: number }} `wait`: milliseconds until the
 *   24 hours are over, when that is the only thing in the way.
 */
export function countersSay({ now, since, releases, files, pages }) {
  const start = Date.parse(since)
  if (Number.isNaN(start)) return { word: 'owner-first', wait: 0 }
  const own = releases.filter((one) => one.lane)
  // No mark at all is as bad as a bad one: nobody has seen that version well.
  const bad = own
    .filter((one) => one.at >= start && one.mark !== 'healthy' && one.mark !== 'not-checked')
    .map((one) => one.at)
    .sort((a, b) => a - b)
  if (bad.some((at, place) => place > 0 && at - bad[place - 1] <= 30 * DAY))
    return { word: 'owner-first', wait: 0 }

  const within = (list, days) => list.filter((one) => now - one.at < days * DAY)
  if (
    files.some((file) => within(releases, 14).filter((one) => one.files.includes(file)).length >= 2)
  )
    return { word: 'too-often', wait: 0 }
  // A release whose page cannot be read counts for every page.
  if (
    pages &&
    within(own, 28).some(
      (one) =>
        !one.oldState && (one.pages.length === 0 || one.pages.some((page) => pages.includes(page)))
    )
  )
    return { word: 'too-often', wait: 0 }

  const newest = Math.max(0, ...own.map((one) => one.at))
  const wait = newest ? newest + DAY - now : 0
  return wait > 0 ? { word: 'too-often', wait } : { word: 'yes', wait: 0 }
}

// ── What the lane writes into main's history ────────────────────────────────

export const PAGES = JSON.parse(readFileSync(path.join(HERE, 'open.json'), 'utf8')).pages
/** The faults the walk knows, in plain words for the history. */
export const KINDS = {
  button: 'a button that did not react',
  cut: 'text that was cut off',
  covered: 'something that was covered',
  outside: 'something outside the screen',
  link: 'a broken link',
  script: 'a script error',
}
const KIND_NAMES = Object.keys(KINDS)
/** The same for the one sentence the owner reads. Each ends in a consonant, the sentence goes on with it. */
const KINDS_KO = {
  button: '안 눌리는 버튼',
  cut: '잘린 글',
  covered: '가려진 부분',
  outside: '화면 밖으로 나간 부분',
  link: '안 열리는 연결',
  script: '멈추는 고장',
}
/** "place:fault" for the look after the release. */
export const repairWords = ({ pages, kinds }) => `${PAGES[pages[0]].ko}:${KINDS_KO[kinds[0]]}`

/** Numbers of pages from the proof, or null. They come from a machine that ran the branch. */
export function readPages(text) {
  if (!/^\d{1,2}(,\d{1,2}){0,5}$/.test(text ?? '')) return null
  const pages = text.split(',').map(Number)
  return pages.every((page) => PAGES[page] && !PAGES[page].onlyLook) &&
    new Set(pages).size === pages.length
    ? pages
    : null
}

export function readKinds(text) {
  if (!/^\d(,\d){0,5}$/.test(text ?? '')) return null
  const kinds = text.split(',').map((at) => KIND_NAMES[Number(at)])
  return kinds.every(Boolean) && new Set(kinds).size === kinds.length ? kinds : null
}
export const kindNumber = (kind) => KIND_NAMES.indexOf(kind)

/** Title and text of the commit, put together from our own words only. */
export function commitWords({ number, sha, pages, kinds, oldState }) {
  const title = oldState
    ? `revert(lane): the last healthy version again (#${number})`
    : `fix(lane): ${kinds.map((kind) => KINDS[kind]).join(' and ')} on ${pages
        .map((page) => PAGES[page].name)
        .join(' and ')} (#${number})`
  const text = [
    `Lane-Release: ${sha}`,
    ...(oldState ? [] : pages.map((page) => `Lane-Page: ${PAGES[page].path}`)),
  ].join('\n')
  return { title, text }
}

/** Reads the same back. Null for a commit that did not come through the lane. */
export function readLaneCommit(message) {
  if (typeof message !== 'string' || !/^Lane-Release: /m.test(message)) return null
  const paths = [...message.matchAll(/^Lane-Page: (\S+)$/gm)].map((found) => found[1])
  const pages = paths.map((one) => PAGES.findIndex((page) => page.path === one))
  return { pages: pages.includes(-1) ? [] : pages, oldState: message.startsWith('revert(lane):') }
}
