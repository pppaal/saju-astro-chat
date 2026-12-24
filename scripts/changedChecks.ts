/**
 * What `npm run check:changed` decides: which tests belong to a change, and which bigger checks
 * it leaves open. scripts/check-changed.ts runs them; tests/scripts/check-changed.test.ts
 * watches over the choice.
 */
import type { Area } from './docs/codeMap'
import { reversed, type ImportGraph } from './docs/importGraph'

/** Tests that import a changed file always run. Those further away only up to this many files. */
const ENOUGH_TESTS = 40
/** Results that are known to be right: all of them run after a change in the engine. */
const KNOWN_RESULTS = /^tests\/golden\//
/** The engine. A small mistake here changes dates and numbers, and nearby tests may stay green. */
const ENGINE =
  /^src\/lib\/(saju|astrology|calendar-engine|destiny|compatibility|datetime|fortune)\//

const TEST_FILE = /^tests\/.*\.(test|spec)\.tsx?$/
/** Left out of a normal run by vitest.config.ts: they need a server or a database. */
const NEEDS_A_SWITCH = /^tests\/(integration|e2e|performance)\//

// ── Which tests belong to it ────────────────────────────────────────

export interface TestChoice {
  run: string[]
  /** Tests that load a changed file from further away and are not run. */
  left: number
  /** Changed source files that no test loads. */
  untested: string[]
  /** Changed engine files that no known result loads. */
  unproven: string[]
}

export function chooseTests(
  graph: ImportGraph,
  changed: string[],
  removed: string[],
  allTests = false
): TestChoice {
  const isTest = (file: string) => TEST_FILE.test(file) && !NEEDS_A_SWITCH.test(file)
  const tests = graph.files.filter(isTest)
  const run = new Set(changed.filter(isTest))

  // Tests that name the file: guards that read the source, lists of files that must exist. A
  // removed file is also looked for the way it was imported: '@/lib/x'.
  const names = [...changed, ...removed].filter((file) => !isTest(file))
  for (const file of removed.filter((name) => name.startsWith('src/'))) {
    names.push(file.replace(/^src\//, '@/').replace(/(\/index)?\.\w+$/, ''))
  }
  for (const test of tests) {
    const text = graph.text.get(test) ?? ''
    if (names.some((file) => text.includes(file))) {
      run.add(test)
    }
  }

  // Tests that load it, nearest first.
  const usedBy = reversed(graph.runtime)
  const seen = new Set(changed)
  let ring = [...changed]
  let left = 0
  for (let distance = 1; ring.length; distance++) {
    const next = [...new Set(ring.flatMap((file) => [...(usedBy.get(file) ?? [])]))].filter(
      (file) => !seen.has(file)
    )
    next.forEach((file) => seen.add(file))
    const found = next.filter((file) => isTest(file) && !run.has(file))
    if (allTests || distance === 1 || run.size + found.length <= ENOUGH_TESTS) {
      found.forEach((file) => run.add(file))
    } else {
      left += found.length
    }
    ring = next
  }
  const engineChanged = [...changed, ...removed].some((file) => ENGINE.test(file))
  for (const test of tests.filter((file) => KNOWN_RESULTS.test(file) && !run.has(file))) {
    if (seen.has(test)) {
      left -= 1
    }
    if (engineChanged || seen.has(test)) {
      run.add(test)
    }
  }

  const testsOf = (file: string) => {
    const loaders = new Set([file])
    for (const one of loaders) {
      usedBy.get(one)?.forEach((user) => loaders.add(user))
    }
    return [...loaders].filter(isTest)
  }
  const code = changed.filter(
    (file) => /^src\/.*\.(tsx?|css)$/.test(file) && !file.endsWith('.d.ts')
  )
  return {
    run: [...run].sort(),
    left,
    untested: code.filter((file) => !testsOf(file).length),
    unproven: code.filter(
      (file) => ENGINE.test(file) && !testsOf(file).some((test) => KNOWN_RESULTS.test(test))
    ),
  }
}

// ── The bigger checks this script does not run ──────────────────────

/** `ran`: test folders or files that this run has already been through as a whole. */
export function stillOpen(
  changed: string[],
  removed: string[],
  areas: Area[],
  ran: string[] = []
): string[] {
  const all = [...changed, ...removed]
  const some = (pattern: RegExp) => all.some((file) => pattern.test(file))
  const open: string[] = []
  if (some(/^(src|public|prisma)\/|^(next\.config\.ts|package(-lock)?\.json|vercel\.json)$/)) {
    open.push('`npm run build`: the real build. It also proves that the star files are packed.')
  }
  if (some(ENGINE) || some(KNOWN_RESULTS)) {
    open.push('`npm run test:destiny:release`: known results with the real star files.')
    open.push(
      'A number in src/lib/cache/engineVersions.ts, if a stored result changes. Else people keep the old one.'
    )
  }
  if (some(/^prisma\//)) {
    open.push(
      'The migration on an empty database (`npm run db:migrate`): the tests build theirs from the schema.'
    )
  }
  if (some(/^src\/(app\/(?!api\/)|components|styles|contexts)\/?/)) {
    open.push(
      'Your own eyes: open the page at 390 and at 1280 pixels. Browser tests: `npm run test:e2e:browser -- <file in e2e>`.'
    )
  }
  if (some(/^(tests|scripts|e2e)\/.*\.tsx?$/)) {
    open.push('Types in tests, scripts and e2e: `npm run typecheck` looks at src only.')
  }
  if (some(NEEDS_A_SWITCH)) {
    open.push(
      'Tests that need a server or a database: `npm run test:integration`, `npm run test:e2e:api`.'
    )
  }
  const commands = new Map<string, string>()
  for (const area of areas) {
    for (const check of area.check) {
      commands.set(check, area.title)
    }
  }
  for (const [check, title] of commands) {
    const asked = /^`npx vitest run ([^`]+)`/.exec(check)?.[1].split(' ')
    const done = asked?.every((one) => ran.some((name) => one.startsWith(name)))
    if (!done && !check.includes('npm run check:changed')) {
      open.push(`${title}: ${check}`)
    }
  }
  open.push(
    '`npm run check:all`: everything, before a pull request (or let the pull request do it).'
  )
  return open
}

/** vitest does not say when it left out a file it was asked for: compare with what it ran. */
export const leftOut = (asked: string[], ran: string[]): string[] =>
  asked.filter((one) => !ran.some((name) => name.startsWith(one)))
