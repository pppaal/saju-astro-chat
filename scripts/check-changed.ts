/**
 * npm run check:changed
 *
 * Looks at what you changed (committed on this branch, staged, unstaged and new files) compared
 * with main, runs the quick checks that belong to it, and names the bigger ones that are still
 * open. It never calls something green that it did not run. A few minutes; the result says how
 * long each step took.
 *
 *   npm run check:changed                       run the checks
 *   npm run check:changed -- --list             only show what would run
 *   npm run check:changed -- --all-tests        every test that loads a changed file
 *   npm run check:changed -- --base=<ref>       compare with something else than main
 *   npm run check:changed -- --maxWorkers=2     goes on to vitest (busy machine)
 */
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import prettier from 'prettier'
import { chooseTests, leftOut, stillOpen } from './changedChecks'
import { areaOf, loadCodeMap, type Area } from './docs/codeMap'
import { buildImportGraph } from './docs/importGraph'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** Always run (14 s): they read the source and stop mistakes no import shows. */
const GUARDS = [
  'tests/route-protection-guard',
  'tests/determinism-guard',
  'tests/paid-routes-money-guards',
  'tests/idempotency-owner-key-consistency',
  'tests/llm-cost-policy-guard',
  'tests/config',
  'tests/docs',
  'tests/scripts',
  'tests/workflows',
  'tests/sourceText',
]
const args = process.argv.slice(2)
const listOnly = args.includes('--list')
const allTests = args.includes('--all-tests')
const baseArg = args.find((arg) => arg.startsWith('--base='))?.slice('--base='.length)
const forVitest = args.filter((arg) => !/^--(list|all-tests|base=.*)$/.test(arg))

const git = (...rest: string[]) =>
  execFileSync('git', rest, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim()
const lines = (text: string) => text.split('\n').filter(Boolean)

// ── What changed ────────────────────────────────────────────────────

function findBase(): { name: string; commit: string } {
  for (const name of baseArg ? [baseArg] : ['origin/main', 'main']) {
    try {
      return { name, commit: git('merge-base', 'HEAD', name) }
    } catch {
      // not there, try the next one
    }
  }
  console.error(`Nothing was checked: cannot compare with ${baseArg ?? 'origin/main or main'}.`)
  process.exit(1)
}

function changedSince(commit: string): { changed: string[]; removed: string[] } {
  const diff = (filter: string) =>
    lines(git('diff', '--name-only', '--no-renames', `--diff-filter=${filter}`, commit))
  const added = lines(git('ls-files', '--others', '--exclude-standard'))
  return {
    changed: [...new Set([...diff('d'), ...added])].sort(),
    removed: diff('D').filter((file) => !added.includes(file)),
  }
}

// ── Run ─────────────────────────────────────────────────────────────

type State = 'passed' | 'FAILED' | 'NOT RUN' | 'nothing to do'
const results: { state: State; what: string }[] = []

function run(what: string, command: string, rest: string[]): void {
  if (listOnly) {
    results.push({ state: 'NOT RUN', what })
    return
  }
  console.log(`\n── ${what}`)
  const start = Date.now()
  const { status, error } = spawnSync(command, rest, { cwd: ROOT, stdio: 'inherit' })
  if (error || status === null) {
    results.push({ state: 'NOT RUN', what: `${what} (${error?.message ?? 'it was stopped'})` })
  } else {
    const seconds = Math.round((Date.now() - start) / 1000)
    results.push({ state: status === 0 ? 'passed' : 'FAILED', what: `${what}: ${seconds} s` })
  }
}

/** More time than in CI: on a busy machine a slow test is not a broken one. */
const PATIENCE = ['--testTimeout=120000', '--hookTimeout=120000'].filter(
  (option) => !forVitest.some((arg) => arg.startsWith(option.split('=')[0]))
)

/** vitest says nothing when it leaves out a file it was asked for, so its own list is compared. */
function runTests(chosen: string[]): void {
  const what = `tests (${files(chosen.length)} chosen by the change, and the guards)`
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'check-changed-'))
  const report = path.join(folder, 'vitest.json')
  const asked = [...GUARDS, ...chosen.filter((test) => !GUARDS.some((one) => test.startsWith(one)))]
  const output = ['--reporter=default', '--reporter=json', `--outputFile.json=${report}`]
  output.push('--silent=passed-only') // the logs of failing tests only
  run(what, 'npx', ['vitest', 'run', ...asked, ...output, ...PATIENCE, ...forVitest])
  if (!listOnly) {
    const ran = fs.existsSync(report)
      ? (JSON.parse(fs.readFileSync(report, 'utf8')) as { testResults: { name: string }[] })
          .testResults
      : []
    const names = ran.map(({ name }) => path.relative(ROOT, name).split(path.sep).join('/'))
    for (const one of leftOut(asked, names)) {
      results.push({ state: 'NOT RUN', what: `${one}: vitest left it out` })
    }
  }
  fs.rmSync(folder, { recursive: true, force: true })
}

const skip = (what: string) => results.push({ state: 'nothing to do', what })
const files = (count: number) => `${count} file${count === 1 ? '' : 's'}`
const print = (title: string, items: string[]) => {
  if (items.length) {
    console.log(`\n${title}`)
    items.forEach((item) => console.log(`  - ${item}`))
  }
}

async function main(): Promise<void> {
  const base = findBase()
  const { changed, removed } = changedSince(base.commit)
  if (!changed.length && !removed.length) {
    console.error(`Nothing was checked: no file differs from ${base.name}.`)
    process.exit(1)
  }
  console.log(
    `Compared with ${base.name}: ${files(changed.length)} changed or new, ${files(removed.length)} removed.`
  )

  const code = changed.filter((file) => /\.(tsx?|m?js|mts)$/.test(file))
  const eslint = new ESLint({ cwd: ROOT })
  const ignored = await Promise.all(code.map((file) => eslint.isPathIgnored(file)))
  const linted = code.filter((_, i) => !ignored[i])
  if (linted.length) {
    run(`eslint (${files(linted.length)})`, 'npx', ['eslint', ...linted])
  } else {
    skip('eslint: no file it looks at')
  }

  const pretty: string[] = []
  for (const file of changed.filter((name) => /\.(tsx?|json|md|css)$/.test(name))) {
    const ignorePath = path.join(ROOT, '.prettierignore')
    if (!(await prettier.getFileInfo(path.join(ROOT, file), { ignorePath })).ignored) {
      pretty.push(file)
    }
  }
  if (pretty.length) {
    run(`prettier (${files(pretty.length)})`, 'npx', ['prettier', '--check', ...pretty])
  } else {
    skip('prettier: no file it looks at')
  }

  run('broken letters (lint:mojibake)', 'npm', ['run', '-s', 'lint:mojibake'])

  if ([...changed, ...removed].some((file) => /^(src\/|tsconfig|package)/.test(file))) {
    run('types in src (tsc)', 'npm', ['run', '-s', 'typecheck'])
  } else {
    skip('types: nothing in src changed')
  }

  const graph = buildImportGraph(ROOT)
  const tests = chooseTests(graph, changed, removed, allTests)
  runTests(tests.run)

  // ── Report ──
  const data = loadCodeMap(ROOT)
  const areas = [...new Set([...changed, ...removed].map((file) => areaOf(data, file)))].filter(
    (area): area is Area => Boolean(area)
  )
  if (listOnly) {
    print('Tests it would run, besides the guards:', tests.run)
  }
  print(
    'Must not break in the parts you touched (docs/CODE_MAP.md):',
    areas.flatMap((area) => (area.mustNotBreak ?? []).map((rule) => `${area.title}: ${rule}`))
  )
  print('No test loads these files. Look at the result yourself:', tests.untested)
  print(
    'No known result (tests/golden) loads these engine files. Compare the output before and after:',
    tests.unproven
  )
  const seen = new Set([...linted, ...pretty, ...tests.run])
  print(
    'No check of this command looks into these files:',
    changed.filter((file) => !seen.has(file))
  )

  console.log('\nResult')
  for (const { state, what } of results) {
    console.log(`  ${state.padEnd(14)}${what}`)
  }
  if (tests.left) {
    console.log(
      `  ${'still open'.padEnd(14)}${files(tests.left)} with tests that load the change from further away (add --all-tests)`
    )
  }
  print(
    'Not run by this command, still open before a pull request:',
    stillOpen(changed, removed, areas, listOnly ? [] : GUARDS)
  )

  const failed = results.filter(({ state }) => state === 'FAILED').length
  const missing = results.filter(({ state }) => state === 'NOT RUN').length
  const passed = results.filter(({ state }) => state === 'passed').length
  if (listOnly) {
    console.log('\nThis was only the list. Nothing was checked.')
    return
  }
  if (failed || missing) {
    console.log(`\nNot good yet: ${failed} failed, ${missing} did not run, ${passed} passed.`)
    process.exit(1)
  }
  console.log(`\nThe ${passed} checks above passed. The list of open checks still counts.`)
}

main().catch((error) => {
  console.error(error)
  console.error('\nStopped by an error: treat this as "nothing was checked".')
  process.exit(1)
})
