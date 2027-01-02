#!/usr/bin/env node
/**
 * Room 2 of the lane: main and the repair side by side, and the proof that the fault is gone and nothing
 * else is different. No keys, no rights, and a computer that is thrown away afterwards. This program itself
 * is main's. Whatever it starts from one of the two sides runs as a user of its own, without the
 * environment of this job. Everything this room learns leaves it as one fixed word and a few numbers.
 *
 * From the environment: GITHUB_REPOSITORY, BASE and SHA (both from room 1), LANE_ROOM (a folder that does
 * not exist yet, on the same disk as this work copy).
 */
import { execFileSync, spawn } from 'node:child_process'
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gitReader, judgeChange, readNeverAlone } from './check.mjs'
import { changedShare } from './pictures.mjs'
import { isCommit, kindNumber, MINUTE, readPages, say } from './rules.mjs'
import { judgeWalks, openBrowser, walk as walkSite } from './walk.mjs'
import { judgeWays } from './ways.mjs'

const OURS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** How a failed expectation starts. A missing file or a crash proves nothing about a fault. */
const EXPECTATION =
  /^(AssertionError\b|TestingLibraryElementError\b|Error: (expect\(|Unable to find ))/

/**
 * What a test run said: names of the failed and the passed tests, the files with a failure, and the files
 * that failed without any failed test in them.
 *
 * @param {object} report   the JSON report of Vitest
 */
export function readReport(report, folder = '') {
  const files = Array.isArray(report?.testResults) ? report.testResults : []
  const said = { red: new Map(), green: new Set(), redFiles: [], broken: [] }
  for (const file of files) {
    const name = path.relative(folder, file.name)
    const failed = file.assertionResults.filter((test) => test.status === 'failed')
    for (const test of failed)
      said.red.set(`${name} > ${test.fullName}`, test.failureMessages?.join('\n') ?? '')
    for (const test of file.assertionResults)
      if (test.status === 'passed') said.green.add(`${name} > ${test.fullName}`)
    if (failed.length) said.redFiles.push(name)
    else if (file.status !== 'passed') said.broken.push(name)
  }
  return said
}

/** Everything that ran is green, and something ran. `code` is how the program itself ended. */
const allGreen = (run) =>
  run !== null && run.code === 0 && !run.red.size && !run.broken.length && run.green.size > 0

/** The tests of the repair fail on main, twice the same, by an expectation, and pass on the repair. */
export function showsTheFault(onMain, onRepair) {
  const [first, second] = onMain
  const names = (run) => [...run.red.keys()].sort().join('\n')
  return (
    onMain.every((run) => run && run.red.size > 0 && run.broken.length === 0) &&
    names(first) === names(second) &&
    [...first.red, ...second.red].every(([, message]) => EXPECTATION.test(message)) &&
    onRepair.every((run) => [...first.red.keys()].every((name) => run.green.has(name)))
  )
}

/** More files than this that fail at first is no bad luck. */
const MOST_SECOND_TRIES = 5

/**
 * The whole proof. Any step that does not say a clear yes ends it.
 *
 * @param {object} room
 * @param {() => Promise<{ ok: boolean, tests: string[], styleOnly: boolean }>} room.change
 * @param {(side: string, tests: string, files?: string[]) => Promise<object|null>} room.test
 *   runs the code of one side with the tests of one side
 * @param {(side: string) => Promise<boolean>} room.build
 * @param {(side: string) => Promise<{ seen: object, pictures: Map<string, Buffer> }>} room.walk
 * @param {(step: string) => void} [room.at]
 * @returns {Promise<{ word: string, pages?: number[], kinds?: number[], step?: string }>}
 */
export async function prove({ change, test, build, walk, at = () => undefined }) {
  let step
  const next = (name) => at((step = name))
  const no = () => ({ word: 'not-proven', step })

  next('change')
  const { ok, tests, styleOnly } = await change()
  if (!ok || (!styleOnly && tests.length === 0)) return no()

  next('old-tests')
  let own = await test('repair', 'main')
  if (own && !own.broken.length && own.red.size && own.redFiles.length <= MOST_SECOND_TRIES)
    own = await test('repair', 'main', own.redFiles)
  if (!allGreen(own)) return no()

  if (tests.length) {
    next('new-tests')
    const onRepair = [await test('repair', 'repair', tests), await test('repair', 'repair', tests)]
    if (!onRepair.every(allGreen)) return no()
    if (!styleOnly) {
      const onMain = [await test('main', 'repair', tests), await test('main', 'repair', tests)]
      if (!showsTheFault(onMain, onRepair)) return no()
    }
  }

  next('build')
  if (!(await build('main')) || !(await build('repair'))) return no()

  next('walk')
  const walks = { main: [], repair: [] }
  for (const side of ['main', 'repair', 'main', 'repair']) walks[side].push(await walk(side))
  const [before, after] = [walks.main, walks.repair].map((both) => both.map((one) => one.seen))
  const shares = new Map()
  for (const place of walks.main[0].pictures.keys()) {
    const [old, now] = [walks.main, walks.repair].map((both) =>
      both.map((one) => one.pictures.get(place))
    )
    shares.set(place, await changedShare({ before: old, after: now }))
  }
  const shareOf = (page, width) => shares.get(placeOf(page, width)) ?? null
  const verdict = judgeWalks({ before, after, shareOf })
  if (!verdict.ok || readPages(verdict.pages.join(',')) === null) return no()

  next('ways')
  if (!judgeWays({ before, after }).ok) return no()
  return { word: 'yes', pages: verdict.pages, kinds: verdict.kinds.map(kindNumber) }
}

const placeOf = (page, width) => `${page} ${width}`

/** Made-up values, the same ones the browser checks of every pull request use. */
const PLACEHOLDERS = {
  NEXTAUTH_SECRET: 'ci-test-secret-32-characters-long-test-secret',
  NEXTAUTH_URL: 'http://localhost:3000',
  NEXT_PUBLIC_BASE_URL: 'http://localhost:3000',
  TOKEN_ENCRYPTION_KEY: 'k8Xm9Rv3Pn7Q2wL5sT0uY4bC6dF8gHjWe1',
  DATABASE_URL: 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
  DEMO_TOKEN: 'demo-test-token',
  SUPPORT_EMAIL: 'support@destinypal.com',
  NODE_ENV: 'production',
  TRUST_PROXY: 'true', // every tab of the walk counts as another visitor
}
const SITE = 'http://localhost:3000'

/**
 * The real room. Two users every Linux has and nobody else uses: what runs from one side can change neither
 * the other side nor this program.
 */
export function openRoom({
  from,
  folder,
  base,
  sha,
  users = { main: 'daemon', repair: 'nobody' },
}) {
  const store = path.join(folder, 'git')
  const commits = { main: base, repair: sha }
  const root = (...command) => execFileSync('sudo', ['-n', ...command], { stdio: 'ignore' })
  const git = (...args) => execFileSync('git', ['--git-dir', store, ...args], { stdio: 'ignore' })
  const home = (side) => path.join(folder, side)
  let change
  let runs = 0

  /** Starts a program of one side. Its words go into a file that nobody prints. */
  const start = (side, command, env = {}) => {
    const words = openSync(path.join(folder, `words-${++runs}.txt`), 'w')
    const clean = {
      PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
      HOME: path.join(home(side), 'tmp/home'),
      TMPDIR: path.join(home(side), 'tmp/box'),
      LANG: 'C.UTF-8',
      CI: 'true',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'safe.directory',
      GIT_CONFIG_VALUE_0: '*',
      ...env,
    }
    const pairs = Object.entries(clean).map(([name, value]) => `${name}=${value}`)
    const child = spawn('sudo', ['-n', '-u', users[side], 'env', '-i', ...pairs, ...command], {
      cwd: home(side),
      stdio: ['ignore', words, words],
    })
    closeSync(words)
    return new Promise((done) => {
      child.on('error', () => done(null))
      child.on('exit', (code) => done(code))
    })
  }
  /** Ends everything that still runs for one side. */
  const sweep = (side) => {
    try {
      root('pkill', '-KILL', '-u', users[side])
    } catch {
      // Nothing was running.
    }
  }
  const run = async (side, command, { env, minutes }) => {
    const late = pause(minutes * MINUTE).then(() => null)
    const code = await Promise.race([start(side, command, env), late])
    sweep(side)
    return code
  }

  const makeSide = (side) => {
    git('worktree', 'add', '--detach', home(side), commits[side])
    for (const one of ['tmp/home', 'tmp/box'])
      mkdirSync(path.join(home(side), one), { recursive: true })
    root('chown', '-R', users[side], home(side))
    // The installed packages are main's for both: the files stay ours, the folders are theirs.
    const packages = path.join(home(side), 'node_modules')
    root('cp', '-al', path.join(OURS, 'node_modules'), packages)
    root('find', packages, '-type', 'd', '-exec', 'chown', users[side], '{}', '+')
  }

  return {
    async change() {
      mkdirSync(folder)
      execFileSync('git', ['init', '--quiet', '--bare', store], { stdio: 'ignore' })
      // No key: the repository is public, and a commit is asked for by its number.
      git('fetch', '--quiet', '--depth=1', '--no-tags', from, base, sha)
      const reader = gitReader(store)
      const trees = { main: reader.tree(base), repair: reader.tree(sha) }
      const verdict = await judgeChange({
        before: trees.main,
        after: trees.repair,
        read: reader.read,
        neverAlone: readNeverAlone(),
      })
      if (!verdict.ok) return verdict
      const texts = { main: new Map(), repair: new Map() }
      for (const side of ['main', 'repair'])
        for (const file of verdict.tests) {
          const entry = trees[side].get(file)
          texts[side].set(file, entry ? await reader.read(entry.sha) : null)
        }
      change = { texts, in: { main: 'main', repair: 'repair' } }
      makeSide('main')
      makeSide('repair')
      return verdict
    },

    async test(side, tests, files = []) {
      if (change.in[side] !== tests) {
        for (const [file, text] of change.texts[tests]) {
          const target = path.join(home(side), file)
          root('rm', '-f', target)
          if (text === null) continue
          const copy = path.join(folder, 'copy.txt')
          writeFileSync(copy, text)
          root('install', '-D', '-m', '644', '-o', users[side], copy, target)
        }
        change.in[side] = tests
      }
      const report = path.join(home(side), `tmp/report-${runs}.json`)
      const code = await run(
        side,
        [
          ...[process.execPath, 'node_modules/vitest/vitest.mjs', 'run', '--reporter=json'],
          ...[`--outputFile=${report}`, ...files],
        ],
        { minutes: 45 }
      )
      try {
        return { code, ...readReport(JSON.parse(readFileSync(report, 'utf8')), home(side)) }
      } catch {
        return null
      }
    },

    async build(side) {
      // The tests are over. Whatever they wrote, what is built is what was judged.
      root('rm', '-rf', home(side))
      git('worktree', 'prune')
      makeSide(side)
      root(
        'install',
        '-o',
        users[side],
        path.join(OURS, '.env.example'),
        `${home(side)}/.env.local`
      )
      const npm = path.join(path.dirname(process.execPath), 'npm')
      const options = { env: PLACEHOLDERS, minutes: 30 }
      return (await run(side, [npm, 'run', 'build'], options)) === 0
    },

    async walk(side) {
      const next = ['node_modules/next/dist/bin/next', 'start', '-p', '3000']
      let ended = false
      start(side, [process.execPath, ...next], PLACEHOLDERS).then(() => (ended = true))
      try {
        for (let tries = 0; ; tries++) {
          const answer = await fetch(`${SITE}/about`).catch(() => null)
          if (answer?.ok) break
          if (ended || tries >= 120) throw new Error('the site does not start')
          await pause(1000)
        }
        const pictures = new Map()
        const browser = await openBrowser()
        try {
          const onPicture = (page, width, png) => pictures.set(placeOf(page, width), png)
          return { seen: await walkSite({ base: SITE, browser, onPicture }), pictures }
        } finally {
          await browser.close()
        }
      } finally {
        sweep(side)
        while (!ended) await pause(200)
      }
    },
  }
}

const STEPS = ['change', 'old-tests', 'new-tests', 'build', 'walk', 'ways']

async function main() {
  const { GITHUB_REPOSITORY: repository, BASE, SHA, LANE_ROOM } = process.env
  if (
    !/^[\w.-]+\/[\w.-]+$/.test(repository ?? '') ||
    !isCommit(BASE) ||
    !isCommit(SHA) ||
    !LANE_ROOM
  )
    return say('unreadable')
  const room = openRoom({
    from: `https://github.com/${repository}`,
    folder: path.resolve(LANE_ROOM),
    base: BASE,
    sha: SHA,
  })
  const at = (step) => console.log(`lane: step ${STEPS.indexOf(step) + 1} of ${STEPS.length}`)
  const { word, pages, kinds } = await prove({ ...room, at })
  return say(word, {
    extra: word === 'yes' ? { pages: pages.join(','), kinds: kinds.join(',') } : {},
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main()
    .catch(() => say('unreadable'))
    .finally(() => process.exit())
