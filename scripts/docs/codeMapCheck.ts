/**
 * What can be wrong with the code map, each as one sentence that says what to do.
 * tests/docs/code-map.test.ts fails when one of these lists is not empty.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  AREAS_FILE,
  areaOf,
  cronTimes,
  parseStart,
  present,
  unreachedSources,
  type CodeMapData,
} from './codeMap'
import { isTestFile, reversed, type ImportGraph } from './importGraph'

/** Too wide for an area: a new folder in them would never be missed. */
const TOO_WIDE = ['src', 'src/lib', 'src/app', 'src/app/api', 'src/components']

/** Guides are read before every change in their area, so they stay short. */
const GUIDES = 'docs/code-map/guides'
const GUIDE_LINES = 40

const TEST_FILE = /^tests\/.*\.(test|spec)\.tsx?$/
const REPO_PATH =
  /^(?:src|tests|e2e|scripts|docs|prisma|public|eslint-rules|\.github|\.husky)\/[^\s`*…]+$/

/** `src/lib/foo/bar/x.ts` -> `src/lib/foo`: the place that needs an entry. */
function placeOf(file: string): string {
  const parts = file.split('/')
  const depth = file.startsWith('src/app/api/') ? 4 : 3
  return parts.slice(0, Math.min(depth, parts.length)).join('/')
}

/**
 * `src/app/(main)/foo/page.tsx` -> `src/app/(main)/foo`. The group belongs to the home page, so a
 * page inside it would be counted there without a word: it needs an entry of its own.
 */
function pageInGroup(file: string): string | undefined {
  return /^(src\/app\/\([^/]+\)\/[^/]+)\/(?:.*\/)?page\.tsx$/.exec(file)?.[1]
}

export function foldersWithoutArea(data: CodeMapData, graph: ImportGraph): string[] {
  const described = data.areas.flatMap((area) => area.paths)
  const missing = new Set([
    ...graph.files
      .filter((file) => file.startsWith('src/') && !isTestFile(file) && !areaOf(data, file))
      .map(placeOf),
    ...graph.files.flatMap((file) => pageInGroup(file) ?? []).filter((x) => !described.includes(x)),
  ])
  return [...missing].map(
    (place) =>
      `${place} has no entry in ${AREAS_FILE}. Add it to "paths" of the area it belongs to, or write a new area, then run npm run docs:sync.`
  )
}

export function guideProblems(data: CodeMapData, guide: string, text: string): string[] {
  const lines = text.trimEnd().split('\n').length
  const problems: string[] = []
  if (lines > GUIDE_LINES) {
    problems.push(`${guide} has ${lines} lines, at most ${GUIDE_LINES} are allowed.`)
  }
  if (!data.areas.some((area) => area.guide === guide)) {
    problems.push(`No area leads to ${guide}: set it as "guide" of its area in ${AREAS_FILE}.`)
  }
  if (!/npm run |npx vitest /.test(text)) {
    problems.push(`${guide} does not name the command that checks a change.`)
  }
  return problems
}

export function unusedSources(data: CodeMapData, graph: ImportGraph): string[] {
  const unreached = unreachedSources(graph)
  const covers = (entry: { path: string }, file: string) =>
    file === entry.path || file.startsWith(`${entry.path}/`)
  const unused = unreached
    .filter((file) => !data.unreached.some((entry) => covers(entry, file)))
    .map(
      (file) =>
        `${file} is used by no page, route, script or settings file. Use it, or delete it together with its test, or add it to "unreached" in ${AREAS_FILE} with the reason.`
    )
  const outdated = data.unreached
    .filter((entry) => !entry.goesWith && !unreached.some((file) => covers(entry, file)))
    .map(
      (entry) =>
        `"unreached" in ${AREAS_FILE} still names ${entry.path}, but it is gone or in use again. Take the line out.`
    )
  return [...unused, ...outdated]
}

/**
 * Scripts that nobody can find: no command, workflow, hook, document or other file names them by
 * path, and none loads them.
 */
export function unknownScripts(root: string, graph: ImportGraph): string[] {
  const inside = (folder: string) =>
    fs
      .readdirSync(path.join(root, folder), { recursive: true, encoding: 'utf8' })
      .map((name) => `${folder}/${name.split(path.sep).join('/')}`)
  const known = new Set(reversed(graph.imports).keys())
  const listen = (file: string, text: string) => {
    for (const [name] of text.matchAll(/\bscripts\/[\w./-]*\w/g)) {
      if (name !== file) {
        known.add(name)
      }
    }
  }
  graph.text.forEach((text, file) => listen(file, text))
  const documents = [
    ...fs.readdirSync(root),
    ...['docs', 'scripts', 'src', 'tests'].flatMap(inside),
  ].filter((file) => file.endsWith('.md') && !file.startsWith('docs/archive/'))
  const commands = ['package.json', 'vercel.json', '.husky/pre-commit']
  for (const file of [...commands, ...inside('.github/workflows'), ...documents]) {
    listen(file, fs.readFileSync(path.join(root, file), 'utf8'))
  }
  return inside('scripts')
    .filter((file) => /\.(m?[jt]s|sh|ps1|py)$/.test(file) && !known.has(file))
    .map(
      (file) =>
        `${file}: no command, document or other file names it. Say in scripts/README.md what it does and what it needs, or delete it.`
    )
}

// ── Environment ─────────────────────────────────────────────────────

/**
 * Names of the environment that the app reads, with the file.
 * Seen: process.env.X, process.env['X'], `const { X } = process.env`, `env.X` where env is
 * process.env by default, and in files that read process.env[name] or env[NAME] every quoted
 * NAME_IN_CAPITALS.
 */
export function environmentNames(graph: ImportGraph): Map<string, string> {
  const names = new Map<string, string>()
  for (const [file, source] of graph.text) {
    const counts = file.startsWith('src/') || /^(next|prisma|capacitor)\.config\./.test(file)
    if (!counts || isTestFile(file)) {
      continue
    }
    const add = (name: string) => names.has(name) || names.set(name, file)
    for (const [, a, b] of source.matchAll(
      /process\.env(?:\.([A-Z]\w*)|\[['"]([A-Z]\w*)['"]\])/g
    )) {
      add(a ?? b)
    }
    for (const [, list] of source.matchAll(/\{([^{}]*)\}\s*=\s*process\.env\b(?!\.|\[)/g)) {
      list.match(/(?<=^|,)\s*[A-Z][A-Z0-9_]*/g)?.forEach((name) => add(name.trim()))
    }
    if (/= process\.env\b(?!\.|\[)/.test(source)) {
      for (const [, name] of source.matchAll(/\benv\.([A-Z][A-Z0-9_]*)/g)) {
        add(name)
      }
    }
    if (/process\.env\[(?!['"])|\benv\[[A-Z]/.test(source)) {
      for (const [, name] of source.matchAll(/['"]([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)['"]/g)) {
        add(name)
      }
    }
  }
  return names
}

export function environmentProblems(root: string, data: CodeMapData, graph: ImportGraph): string[] {
  const example = fs.readFileSync(path.join(root, '.env.example'), 'utf8')
  const known = new Set([...example.matchAll(/^#?\s?([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]))
  const excused = new Set(data.envNotInExample.map(({ name }) => name))
  const missing = [...environmentNames(graph)]
    .filter(([name]) => !known.has(name) && !excused.has(name))
    .map(
      ([name, file]) =>
        `${name} is read in ${file}, but .env.example does not know it. Add a line that says what it does (a comment is enough). If a platform sets it, add it to "envNotInExample" in ${AREAS_FILE}.`
    )
  const words = new Set<string>()
  for (const [file, source] of graph.text) {
    if (!isTestFile(file)) {
      source.match(/\b[A-Z][A-Z0-9_]+\b/g)?.forEach((word) => words.add(word))
    }
  }
  const unread = [...known]
    .filter((name) => !words.has(name))
    .map(
      (name) => `${name} stands in .env.example, but nothing in src or scripts reads it. Delete it.`
    )
  return [...missing, ...unread]
}

// ── Do the written parts still fit the code? ────────────────────────

/** Every text in the data file with the place where it stands. */
function* texts(value: unknown, where: string): Generator<{ where: string; text: string }> {
  if (typeof value === 'string') {
    yield { where, text: value }
  } else if (value && typeof value === 'object') {
    const name = (value as { title?: string }).title
    for (const [key, inner] of Object.entries(value)) {
      yield* texts(inner, name ? `"${name}"` : where || key)
    }
  }
}

export function brokenEntries(root: string, data: CodeMapData, graph: ImportGraph): string[] {
  const problems: string[] = []
  const report = (problem: string, file = AREAS_FILE) =>
    problems.push(`${problem} Correct ${file}, then run npm run docs:sync.`)
  const exists = (file: string) => fs.existsSync(path.join(root, file))
  const read = (file: string) =>
    graph.text.get(file) ?? fs.readFileSync(path.join(root, file), 'utf8')
  const scripts = Object.keys(JSON.parse(read('package.json')).scripts as object)
  const tests = graph.files.filter((file) => TEST_FILE.test(file)).map((f) => f.toLowerCase())

  /** `path#name,name`: the file is there, and the names stand in it. */
  const checkRef = (where: string, ref: string) => {
    const { file, names } = parseStart(ref)
    if (!exists(file)) {
      report(`${where} points to ${file}, which does not exist.`)
      return
    }
    for (const name of names) {
      if (!new RegExp(`\\b${name}\\b`).test(read(file))) {
        report(`${where} says that ${file} holds ${name}, but it does not.`)
      }
    }
  }

  /** Paths and commands between backticks. */
  const checkText = (where: string, text: string, file?: string) => {
    for (const [, code] of text.matchAll(/`([^`]+)`/g)) {
      if (REPO_PATH.test(code) && !exists(code)) {
        report(`${where} names \`${code}\`, which does not exist.`, file)
      }
      const npm = /^npm run ([\w:.-]+)/.exec(code)?.[1]
      if (npm && !scripts.includes(npm)) {
        report(`${where} says "npm run ${npm}", but package.json has no such script.`, file)
      }
      if (code.startsWith('npx vitest run ')) {
        for (const wanted of code.split(' ').slice(3)) {
          if (!tests.some((test) => test.includes(wanted.toLowerCase()))) {
            report(`${where}: no test file fits "${wanted}".`, file)
          }
        }
      }
    }
  }

  const seen = new Map<string, string>()
  const areas = data.areas.filter((area) => present(root, area))
  for (const area of areas) {
    const where = `The area "${area.title}"`
    for (const folder of area.paths) {
      if (!exists(folder)) {
        report(`${where} covers ${folder}, which does not exist.`)
      }
      if (TOO_WIDE.includes(folder)) {
        report(`${where} covers ${folder}: too wide, name the folders in it one by one.`)
      }
      if (seen.has(folder)) {
        report(`${folder} stands in two areas: "${seen.get(folder)}" and "${area.title}".`)
      }
      seen.set(folder, area.title)
    }
    area.start.forEach((item) => checkRef(where, item))
    if (area.guide) {
      checkRef(where, area.guide)
    }
  }
  data.switches.forEach((item) => checkRef(`The switch ${item.name}`, item.readIn))
  for (const { where, text } of texts({ ...data, areas }, '')) {
    checkText(where, text)
  }

  for (const name of fs.readdirSync(path.join(root, GUIDES)).sort()) {
    const guide = `${GUIDES}/${name}`
    const text = read(guide)
    guideProblems(data, guide, text).forEach((problem) => report(problem, guide))
    checkText(guide, text, guide)
  }

  const planned = [...cronTimes(root).keys()]
  const described = data.jobs.map(({ route }) => route)
  for (const route of planned.filter((name) => !described.includes(name))) {
    report(`${route} runs by itself (vercel.json) but "jobs" does not say what it does.`)
  }
  for (const route of described.filter((name) => !planned.includes(name))) {
    report(`"jobs" describes ${route}, but vercel.json does not run it.`)
  }
  return problems
}
